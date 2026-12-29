// Usa una base de datos VACÍA de pruebas: borra todo su contenido.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { app } from '../src/app.js';
import { client, db, col, insert, createIndexes } from '../src/db.js';
import { dueDate } from '../src/routes/sales.js';

let server, base, admin, seller, driver;
async function api(method, path, body, token = admin) {
  const res = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const ok = async (...args) => {
  const r = await api(...args);
  assert.equal(r.status, 200, `${args[1]}: ${JSON.stringify(r.body)}`);
  return r.body;
};
const login = async (username) => (await ok('POST', '/login', { username, password: 'secreto123' })).token;

before(async () => {
  if (!/test/.test(process.env.MONGO_DB || '')) throw new Error('MONGO_DB debe contener "test": las pruebas borran la base');
  await db.dropDatabase();
  await createIndexes();
  await insert('users', { username: 'admin', name: 'Admin', password_hash: await bcrypt.hash('secreto123', 10),
    role: 'admin', commission_pct: 0, active: true });
  server = app.listen(0);
  base = `http://localhost:${server.address().port}/api`;
  admin = await login('admin');
});
after(async () => { server.close(); await client.close(); });

test('fechas mensuales no se brincan meses', () => {
  assert.equal(dueDate('2026-01-31', 'mensual', 1), '2026-02-28');
  assert.equal(dueDate('2026-12-21', 'quincenal', 1), '2027-01-05');
});

test('flujo completo: compra, crédito, abonos, entrega, caja y cancelación', async () => {
  await ok('POST', '/users', { username: 'vende', name: 'Vendedor', password: 'secreto123', role: 'vendedor', commission_pct: 2 });
  await ok('POST', '/users', { username: 'reparte', name: 'Repartidor', password: 'secreto123', role: 'repartidor' });
  seller = await login('vende');
  driver = await login('reparte');

  const product = await ok('POST', '/products', { sku: 'SOF-1', name: 'Sofá Aurora', cost: 5000, price_cash: 9000, price_credit: 9300 });
  const supplier = await ok('POST', '/suppliers', { name: 'Proveedor' });
  const purchase = await ok('POST', '/purchases', { supplier_id: supplier.id, items: [{ product_id: product.id, qty: 2, cost: 5000 }] });
  await ok('POST', `/purchases/${purchase.id}/receive`);
  assert.equal((await api('POST', `/purchases/${purchase.id}/receive`)).status, 400);

  const customer = await ok('POST', '/customers', { name: 'Cliente', phone: '8670000000' }, seller);
  const order = { customer_id: customer.id, type: 'credito', items: [{ product_id: product.id, qty: 1 }],
    down_payment: 3000, num_payments: 3, frequency: 'mensual' };
  assert.equal((await api('POST', '/sales', order, seller)).status, 400, 'sin crédito aprobado');
  await ok('PUT', `/customers/${customer.id}/credit`, { id_checked: true, credit_approved: true, credit_limit: 10000 });
  assert.equal((await api('POST', '/sales', { ...order, discount: 2000 }, seller)).status, 400, 'descuento alto');
  const { id } = await ok('POST', '/sales', order, seller);

  let sale = await ok('GET', `/sales/${id}`);
  assert.equal(sale.balance, 6300);
  assert.equal(sale.commission, 186);
  assert.deepEqual(sale.installments.map((i) => i.amount), [2100, 2100, 2100]);
  assert.equal((await api('POST', `/sales/${id}/payments`, { amount: 7000 }, seller)).status, 400);
  await ok('POST', `/sales/${id}/payments`, { amount: 2500 }, seller);
  sale = await ok('GET', `/sales/${id}`);
  assert.deepEqual(sale.installments.map((i) => i.paid), [2100, 400, 0]);

  let [p] = await ok('GET', '/products');
  assert.deepEqual([p.stock, p.reserved, p.available], [2, 1, 1]);

  const [{ id: driverId }] = (await ok('GET', '/users')).filter((u) => u.role === 'repartidor');
  const plan = { sale_id: id, scheduled_date: '2026-12-22', driver_id: driverId, items: [{ sale_item_id: sale.items[0].id, qty: 1 }] };
  const delivery = await ok('POST', '/deliveries', plan, seller);
  assert.equal((await api('POST', '/deliveries', plan, seller)).status, 400, 'no se programa dos veces');
  assert.equal((await ok('GET', '/deliveries', null, driver)).length, 1);
  await ok('POST', `/deliveries/${delivery.id}/status`, { status: 'entregada', received_by: 'Cliente', signature: 'data:image/png;base64,ZmFrZQ==', paid: true, paid_amount: 500 }, driver);
  assert.equal((await ok('GET', `/sales/${id}`)).balance, 3800, 'marcar no mueve el saldo');
  assert.equal((await api('POST', `/sales/${id}/payments`, { amount: 1 }, driver)).status, 403);
  const [notice] = await ok('GET', '/pending-payments');
  assert.equal(notice.reported_amount, 500);
  await ok('POST', `/pending-payments/${notice.id}/capture`, { amount: 500, method: 'efectivo' });
  assert.equal((await api('POST', `/pending-payments/${notice.id}/capture`, { amount: 500 })).status, 400, 'no se captura dos veces');
  assert.equal((await ok('GET', `/sales/${id}`)).balance, 3300);
  [p] = await ok('GET', '/products');
  assert.deepEqual([p.stock, p.reserved], [1, 0]);
  await ok('POST', '/warranties', { sale_item_id: sale.items[0].id, issue: 'Pata floja' }, seller);
  assert.equal((await ok('GET', '/warranties')).length, 1);

  const cash = await ok('GET', '/cash');
  assert.equal(cash.expected, 6000);
  assert.equal((await ok('POST', '/cash/close', { counted: 5900 })).difference, -100);
  assert.equal((await ok('GET', '/dashboard')).receivable, 3300);
  await ok('GET', '/collections');
  await ok('GET', '/movements');

  await ok('POST', `/payments/${sale.payments[1].id}/void`, { reason: 'error de captura' });
  await ok('POST', `/sales/${id}/cancel`, { reason: 'devolución', refund: 3000 });
  [p] = await ok('GET', '/products');
  assert.equal(p.stock, 2);
  assert.equal((await ok('GET', `/sales/${id}`)).balance, 0);
});

test('permisos y cotizaciones', async () => {
  assert.equal((await api('GET', '/dashboard', null, seller)).status, 403);
  assert.equal((await api('GET', '/sales', null, driver)).status, 403);
  assert.equal((await api('GET', '/sales', null, 'basura')).status, 401);
  const [c] = await ok('GET', '/customers');
  const [p] = await ok('GET', '/products', null, seller);
  assert.equal(p.cost, undefined);
  const quote = await ok('POST', '/quotes', { customer_id: c.id, items: [{ product_id: p.id, qty: 2 }] }, seller);
  assert.equal(quote.total_credit, 18600);
});

test('operaciones simultáneas no duplican dinero ni inventario', async () => {
  const [c] = await ok('GET', '/customers');
  const [p] = await ok('GET', '/products');
  const { id } = await ok('POST', '/sales', { customer_id: c.id, type: 'credito', items: [{ product_id: p.id, qty: 1 }],
    num_payments: 2, frequency: 'semanal' });
  const results = await Promise.all([1, 2, 3].map(() => api('POST', `/sales/${id}/payments`, { amount: 9000 })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400, 400]);
  const before = (await col('payments').countDocuments());
  assert.equal((await api('POST', `/sales/${id}/payments`, { amount: 500 })).status, 400);
  assert.equal(await col('payments').countDocuments(), before);
  assert.equal((await api('POST', '/login', { username: { $ne: null }, password: 'secreto123' })).status, 401);
});
