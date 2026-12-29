import { Router } from 'express';
import { col, tx, insert, nextId, find, byId, lookup, out } from '../db.js';
import { h, allow, fail, num, opt, oneOf, method, date, cents, money, total, like, today, addDays } from '../util.js';
import { moveStock } from './catalog.js';
import { notifyAdmins } from '../notifications.js';
import { assertActiveTutorialSession } from '../tutorialSessions.js';

const r = Router();
const MAX_DISCOUNT_SELLER = 0.10;
const DAYS = { semanal: 7, quincenal: 15 };

export function dueDate(start, frequency, n) {
  if (frequency !== 'mensual') return addDays(start, DAYS[frequency] * n);
  const [y, m, d] = start.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

async function priceItems(items, session) {
  if (!Array.isArray(items) || !items.length) fail('Agrega al menos un producto');
  const result = [];
  for (const i of items) {
    const p = await byId('products', i.product_id, session);
    if (!p?.active) fail('Producto no encontrado');
    result.push({ product_id: p.id, sku: p.sku, name: p.name, qty: num(i.qty, 'cantidad', { min: 1, int: true }),
      price_cash: p.price_cash, price_credit: p.price_credit });
  }
  return result;
}
const sum = (items, field) => items.reduce((t, i) => t + cents(i[field]) * i.qty, 0);

/** Agrega cliente, vendedor, pagado, saldo y atraso a cada venta. */
export async function summarize(sales, session) {
  const customers = await lookup('customers', sales.map((s) => s.customer_id), session);
  const users = await lookup('users', sales.map((s) => s.seller_id), session);
  const payments = await find('payments', { sale_id: { $in: sales.map((s) => s.id) }, voided: false }, { session });
  const now = today();
  return sales.map((raw) => {
    const { invoice_id, invoice_status, ...s } = raw;
    const paid = total(payments.filter((p) => p.sale_id === s.id), 'amount');
    const due = total(s.installments.filter((i) => i.due_date < now), 'amount');
    return { ...s, customer: customers.get(s.customer_id)?.name, phone: customers.get(s.customer_id)?.phone,
      seller: users.get(s.seller_id)?.name, paid,
      balance: s.status === 'cancelada' ? 0 : money(cents(s.total) - cents(paid)),
      overdue: s.status === 'activa' ? Math.max(0, money(cents(s.down_payment) + cents(due) - cents(paid))) : 0 };
  });
}

r.get('/quotes', allow('vendedor'), h(async () => {
  const rows = await find('quotes', {}, { sort: { _id: -1 }, limit: 200 });
  const customers = await lookup('customers', rows.map((x) => x.customer_id));
  const users = await lookup('users', rows.map((x) => x.seller_id));
  return rows.map((q) => ({ ...q, customer: customers.get(q.customer_id)?.name, seller: users.get(q.seller_id)?.name }));
}));
r.post('/quotes', allow('vendedor'), h(async (req) => {
  const customer = await byId('customers', req.body.customer_id);
  if (!customer) fail('Cliente no encontrado');
  const training = customer.tutorial_session_id
    ? await assertActiveTutorialSession(customer.tutorial_session_id, req.user.id)
    : null;
  const items = await priceItems(req.body.items);
  return insert('quotes', { customer_id: customer.id, seller_id: req.user.id, items,
    total_cash: money(sum(items, 'price_cash')), total_credit: money(sum(items, 'price_credit')),
    valid_until: addDays(today(), 15), ...(training ? { tutorial_session_id: training.id } : {}), created_at: new Date() });
}));

r.get('/sales', allow('vendedor', 'cobrador', 'bodega'), h(async (req) => {
  const q = String(req.query.q || '');
  let filter = {};
  if (q) {
    const ids = (await find('customers', { $or: [{ name: like(q) }, { phone: like(q) }] })).map((c) => c.id);
    filter = { $or: [{ customer_id: { $in: ids } }, { _id: Number(q) || 0 }] };
  }
  return summarize(await find('sales', filter, { sort: { _id: -1 }, limit: 300 }));
}));

r.get('/sales/:id', allow('vendedor', 'cobrador', 'bodega'), h(async (req) => {
  const found = await byId('sales', req.params.id);
  if (!found) fail('Venta no encontrada', 404);
  const [sale] = await summarize([found]);
  const storedCustomer = await byId('customers', sale.customer_id);
  const { rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email, ...customerData } = storedCustomer || {};
  const payments = await find('payments', { sale_id: sale.id });
  const users = await lookup('users', payments.map((p) => p.user_id));
  // Lo pagado después del enganche cubre los pagos en orden.
  let left = Math.max(0, cents(sale.paid) - cents(sale.down_payment));
  const installments = sale.installments.map((i) => {
    const covered = Math.min(left, cents(i.amount));
    left -= covered;
    return { ...i, paid: money(covered) };
  });
  const deliveries = (await find('deliveries', { sale_id: sale.id }))
    .map(({ id, scheduled_date, status, route, received_by }) => ({ id, scheduled_date, status, route, received_by }));
  return { ...sale, customerData, installments, deliveries,
    payments: payments.map((p) => ({ ...p, user_name: users.get(p.user_id)?.name })) };
}));

r.post('/sales', allow('vendedor'), h((req) => tx(async (session) => {
  const b = req.body;
  const type = oneOf(b.type, ['contado', 'credito'], 'tipo de venta');
  // Escribir en el cliente hace que dos ventas simultáneas no rebasen su límite.
  const customer = out(await col('customers').findOneAndUpdate({ _id: Number(b.customer_id) },
    { $set: { last_sale_at: new Date() } }, { session }));
  if (!customer) fail('Cliente no encontrado');
  const training = customer.tutorial_session_id
    ? await assertActiveTutorialSession(customer.tutorial_session_id, req.user.id, session)
    : null;
  const items = await priceItems(b.items, session);
  const priceField = type === 'contado' ? 'price_cash' : 'price_credit';
  const subtotal = sum(items, priceField);
  const discount = cents(num(b.discount || 0, 'descuento'));
  if (discount > subtotal) fail('El descuento es mayor que el subtotal');
  if (req.user.role !== 'admin' && discount > subtotal * MAX_DISCOUNT_SELLER)
    fail('Ese descuento necesita a un administrador');
  const saleTotal = subtotal - discount;
  const down = type === 'contado' ? saleTotal : cents(num(b.down_payment || 0, 'enganche'));
  if (down > saleTotal) fail('El enganche es mayor que el total');

  let numPayments = null;
  let frequency = null;
  if (type === 'credito') {
    numPayments = num(b.num_payments, 'número de pagos', { min: 1, int: true });
    if (numPayments > 104) fail('Demasiados pagos');
    frequency = oneOf(b.frequency, ['semanal', 'quincenal', 'mensual'], 'frecuencia');
    if (!customer.credit_approved) fail('El cliente no tiene crédito aprobado');
    const active = await summarize(await find('sales', { customer_id: customer.id, status: 'activa' }, { session }), session);
    if (cents(total(active, 'balance')) + saleTotal - down > cents(customer.credit_limit))
      fail('La venta rebasa el límite de crédito del cliente');
  }

  const day = today();
  const rest = saleTotal - down;
  const installments = [];
  if (type === 'credito' && rest > 0) {
    const base = Math.floor(rest / numPayments);
    for (let n = 1; n <= numPayments; n++)
      installments.push({ number: n, due_date: dueDate(day, frequency, n),
        amount: money(n === numPayments ? rest - base * (numPayments - 1) : base) });
  }
  const saleItems = [];
  for (const i of items)
    saleItems.push({ id: await nextId('sale_items', session), product_id: i.product_id, sku: i.sku, name: i.name,
      qty: i.qty, unit_price: i[priceField], delivered_qty: 0 });

  const sale = await insert('sales', { customer_id: customer.id, seller_id: req.user.id, type,
    status: down === saleTotal ? 'liquidada' : 'activa', items: saleItems, installments,
    cash_price: money(sum(items, 'price_cash')), subtotal: money(subtotal), discount: money(discount), total: money(saleTotal),
    down_payment: money(down), frequency, num_payments: numPayments,
    commission: money(Math.round(saleTotal * (req.user.commission_pct || 0) / 100)),
    notes: opt(b.notes), ...(training ? { tutorial_session_id: training.id } : {}), day, created_at: new Date() }, session);
  if (down > 0) {
    const paymentMethod = method(b.method);
    await insert('payments', { sale_id: sale.id, amount: money(down), method: paymentMethod,
      concept: type === 'contado' ? 'pago de contado' : 'enganche', user_id: req.user.id, voided: false,
      day, created_at: new Date() }, session);
    await notifyAdmins(session, {
      type: 'payment_received',
      title: type === 'contado' ? 'Pago de contado registrado' : 'Enganche de crédito recibido',
      message: `${customer.name} · Venta #${sale.id} a ${type} · ${money(down)} por ${paymentMethod} · ${req.user.name}`,
      href: `/ventas/${sale.id}`,
      data: { sale_id: sale.id, sale_type: type, amount: money(down), method: paymentMethod, concept: type === 'contado' ? 'pago de contado' : 'enganche', ...(training ? { tutorial_session_id: training.id } : {}) },
    });
  }
  return { id: sale.id };
})));

// Anota un pago que la oficina ya recibió. El sistema no cobra ni mueve dinero.
export async function addPayment(session, saleId, value, how, userId) {
  const amount = cents(num(value, 'monto', { min: 0.01 }));
  // La escritura "aparta" la venta mientras dura la transacción.
  const sale = out(await col('sales').findOneAndUpdate({ _id: Number(saleId), status: 'activa' },
    { $inc: { rev: 1 } }, { session }));
  if (!sale) fail('La venta no admite abonos');
  const paid = total(await find('payments', { sale_id: sale.id, voided: false }, { session }), 'amount');
  const balance = cents(sale.total) - cents(paid);
  if (amount > balance) fail(`El abono es mayor que el saldo (${money(balance)})`);
  const paymentMethod = method(how);
  const p = await insert('payments', { sale_id: sale.id, amount: money(amount), method: paymentMethod, concept: 'abono',
    user_id: userId, voided: false, day: today(), created_at: new Date() }, session);
  if (amount === balance) await col('sales').updateOne({ _id: sale.id }, { $set: { status: 'liquidada' } }, { session });
  const customer = await byId('customers', sale.customer_id, session);
  const actor = await byId('users', userId, session);
  await notifyAdmins(session, {
    type: 'payment_received',
    title: sale.type === 'credito' ? 'Abono a crédito recibido' : 'Pago de contado registrado',
    message: `${customer?.name ?? 'Cliente'} · Venta #${sale.id} a ${sale.type} · ${money(amount)} por ${paymentMethod} · ${actor?.name ?? 'Usuario'}`,
    href: `/ventas/${sale.id}`,
    data: { sale_id: sale.id, sale_type: sale.type, amount: money(amount), method: paymentMethod, concept: 'abono', ...(sale.tutorial_session_id ? { tutorial_session_id: sale.tutorial_session_id } : {}) },
  });
  return { id: p.id, balance: money(balance - amount) };
}
r.post('/sales/:id/payments', allow('vendedor', 'cobrador'), h((req) =>
  tx((s) => addPayment(s, req.params.id, req.body.amount, req.body.method, req.user.id))));

r.post('/payments/:id/void', allow(), h((req) => tx(async (session) => {
  const reason = opt(req.body.reason) || fail('Escribe el motivo');
  const p = await col('payments').findOneAndUpdate({ _id: Number(req.params.id), voided: false },
    { $set: { voided: true, void_reason: reason } }, { session });
  if (!p) fail('El pago no existe o ya estaba anulado');
  await col('sales').updateOne({ _id: p.sale_id, status: 'liquidada' }, { $set: { status: 'activa' } }, { session });
})));

// Cancelar regresa al inventario lo entregado y registra la devolución de dinero.
r.post('/sales/:id/cancel', allow(), h((req) => tx(async (session) => {
  const reason = opt(req.body.reason) || fail('Escribe el motivo');
  const refund = cents(num(req.body.refund || 0, 'reembolso'));
  const sale = out(await col('sales').findOneAndUpdate({ _id: Number(req.params.id), status: { $ne: 'cancelada' } },
    { $set: { status: 'cancelada', cancel_reason: reason, commission: 0 } }, { session }));
  if (!sale) fail('La venta no existe o ya está cancelada');
  const paid = total(await find('payments', { sale_id: sale.id, voided: false }, { session }), 'amount');
  if (refund > cents(paid)) fail('El reembolso es mayor que lo pagado');
  for (const i of sale.items.filter((x) => x.delivered_qty > 0))
    await moveStock(i.product_id, i.delivered_qty, 'devolución', `Folio ${sale.id}`, req.user.id, session);
  await col('deliveries').updateMany({ sale_id: sale.id, status: { $in: ['programada', 'en_ruta', 'fallida'] } },
    { $set: { status: 'cancelada' } }, { session });
  if (refund > 0)
    await insert('expenses', { concept: `Reembolso folio ${sale.id}`, category: 'Devoluciones', amount: money(refund), method: method(req.body.method),
      user_id: req.user.id, day: today(), created_at: new Date() }, session);
})));

// ---------- Gestión de cobranza (promesas de pago / notas) ----------
r.post('/sales/:id/collection-note', allow('vendedor', 'cobrador'), h(async (req) => {
  const sale = await byId('sales', req.params.id);
  if (!sale) fail('Venta no encontrada', 404);
  const note = opt(req.body.note) || fail('Escribe el detalle de la gestión');
  const entry = {
    note,
    promised_date: req.body.promised_date ? date(req.body.promised_date, 'fecha promesa') : null,
    promised_amount: req.body.promised_amount ? num(req.body.promised_amount, 'monto promesa', { min: 0.01 }) : null,
    user_id: req.user.id,
    user_name: req.user.name,
    day: today(),
    created_at: new Date(),
  };
  await col('sales').updateOne({ _id: sale.id }, { $push: { collection_notes: entry } });
  return entry;
}));

export default r;
