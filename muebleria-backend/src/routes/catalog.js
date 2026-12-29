import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { col, tx, insert, find, byId, out, lookup } from '../db.js';
import { h, allow, fail, num, text, opt, oneOf, method, date, like, today, cents, money } from '../util.js';
import { assertActiveTutorialSession } from '../tutorialSessions.js';

const r = Router();
const update = async (name, id, set) => {
  const doc = await col(name).findOneAndUpdate({ _id: Number(id) }, { $set: set }, { returnDocument: 'after' });
  if (!doc) fail('Registro no encontrado', 404);
  return out(doc);
};

// ---------- Usuarios ----------
export const ROLES = ['admin', 'vendedor', 'cobrador', 'repartidor', 'bodega'];
const NEW_USER_ROLES = ['admin', 'vendedor', 'repartidor'];
r.get('/users', allow('vendedor', 'bodega'), h(async () =>
  (await find('users', {}, { sort: { name: 1 } })).map(({ password_hash, ...u }) => u)));
r.post('/users', allow(), h(async (req) => {
  const b = req.body;
  if (String(b.password || '').length < 8) fail('La contraseña debe tener al menos 8 caracteres');
  const pct = num(b.commission_pct || 0, 'comisión');
  if (pct > 100) fail('Comisión no válida');
  const u = await insert('users', { username: text(b.username, 'usuario'), name: text(b.name, 'nombre'),
    password_hash: await bcrypt.hash(String(b.password), 10), role: oneOf(b.role, NEW_USER_ROLES, 'puesto'),
    commission_pct: pct, active: true, tutorial_pending: true });
  return { id: u.id };
}));
r.put('/users/:id/active', allow(), h(async (req) => {
  if (Number(req.params.id) === req.user.id) fail('No puedes desactivar tu propio usuario');
  await update('users', req.params.id, { active: !!req.body.active });
}));

// ---------- Clientes ----------
r.get('/customers', allow('vendedor', 'cobrador'), h(async (req) => {
  const customers = await find('customers',
    { $or: [{ name: like(req.query.q) }, { phone: like(req.query.q) }] },
    { sort: { name: 1 }, limit: 300 });
  return customers.map(({ rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email, ...customer }) => customer);
}));
const customerFields = (b) => ({
  name: text(b.name, 'nombre'),
  phone: text(b.phone, 'teléfono'),
  address: opt(b.address),
  neighborhood: opt(b.neighborhood),
  city: opt(b.city),
  lat: b.lat === undefined || b.lat === null || b.lat === '' ? undefined : num(b.lat, 'latitud', { min: -90 }),
  lng: b.lng === undefined || b.lng === null || b.lng === '' ? undefined : num(b.lng, 'longitud', { min: -180 }),
  references_text: opt(b.references_text),
});
r.post('/customers', allow('vendedor'), h((req) => insert('customers',
  { ...customerFields(req.body), id_checked: false, credit_approved: false, credit_limit: 0, created_at: new Date() })));
r.put('/customers/:id', allow('vendedor'), h((req) => update('customers', req.params.id, customerFields(req.body))));
r.put('/customers/:id/credit', allow(), h(async (req) => {
  const b = req.body;
  if (b.credit_approved && !b.id_checked) fail('Revisa la identificación antes de aprobar crédito');
  await update('customers', req.params.id,
    { id_checked: !!b.id_checked, credit_approved: !!b.credit_approved, credit_limit: num(b.credit_limit || 0, 'límite') });
}));

// ---------- Productos e inventario ----------
r.get('/products', h(async (req) => {
  const rows = await find('products', { active: true, $or: [{ name: like(req.query.q) }, { sku: like(req.query.q) }] },
    { sort: { name: 1 }, limit: 500 });
  const reserved = new Map((await col('sales').aggregate([
    { $match: { status: { $ne: 'cancelada' } } }, { $unwind: '$items' },
    { $group: { _id: '$items.product_id', n: { $sum: { $subtract: ['$items.qty', '$items.delivered_qty'] } } } },
  ]).toArray()).map((x) => [x._id, x.n]));
  return rows.map((p) => {
    if (req.user.role !== 'admin') delete p.cost;
    return { ...p, reserved: reserved.get(p.id) || 0, available: p.stock - (reserved.get(p.id) || 0) };
  });
}));
const optNum = (value, name, opts) =>
  value === undefined || value === null || value === '' ? null : num(value, name, opts);

const optSpec3D = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const parts = Array.isArray(value.parts) ? value.parts.slice(0, 80) : [];
  const st = value.style && typeof value.style === 'object' ? value.style : undefined;
  return {
    shape_3d: opt(value.shape_3d) || 'sofa',
    category: opt(value.category) || 'sala',
    name: opt(value.name) || 'Mueble 3D',
    width_cm: Number(value.width_cm) || 180,
    height_cm: Number(value.height_cm) || 85,
    depth_cm: Number(value.depth_cm) || 90,
    color_hex: opt(value.color_hex) || '#b4532a',
    material: opt(value.material) || 'madera',
    ...(st ? {
      style: {
        upholsteryStyle: opt(st.upholsteryStyle) || 'plain',
        legStyle: opt(st.legStyle) || 'tapered',
        armStyle: opt(st.armStyle) || 'track',
        backStyle: opt(st.backStyle) || 'tight',
        ...(st.tuftCols ? { tuftCols: Number(st.tuftCols) } : {}),
        ...(st.tuftRows ? { tuftRows: Number(st.tuftRows) } : {}),
      },
    } : {}),
    confidence: Number(value.confidence) || 0.9,
    description: opt(value.description) || '',
    notes: Array.isArray(value.notes) ? value.notes.slice(0, 6).map(String) : [],
    parts,
  };
};

const productFields = (b) => ({
  sku: text(b.sku, 'clave'),
  name: text(b.name, 'nombre'),
  model: opt(b.model),
  color: opt(b.color),
  size: opt(b.size),
  category: opt(b.category),
  shape_3d: opt(b.shape_3d),
  width_cm: optNum(b.width_cm, 'ancho (cm)', { min: 1 }),
  height_cm: optNum(b.height_cm, 'alto (cm)', { min: 1 }),
  depth_cm: optNum(b.depth_cm, 'fondo (cm)', { min: 1 }),
  material: opt(b.material),
  color_hex: opt(b.color_hex),
  image_url: opt(b.image_url),
  spec_3d: optSpec3D(b.spec_3d),
  zone: opt(b.zone),
  cost: num(b.cost || 0, 'costo'),
  price_cash: num(b.price_cash, 'precio contado'),
  price_credit: num(b.price_credit, 'precio crédito'),
  min_stock: num(b.min_stock || 0, 'mínimo', { int: true }),
});
r.post('/products', allow(), h((req) => insert('products', { ...productFields(req.body), stock: 0, active: true })));
r.put('/products/:id', allow(), h((req) => update('products', req.params.id, productFields(req.body))));

/** Cambia la existencia (nunca queda negativa) y deja registro del movimiento. */
export async function moveStock(productId, qty, reason, ref, userId, session, set = {}, metadata = {}) {
  const filter = { _id: Number(productId), ...(qty < 0 ? { stock: { $gte: -qty } } : {}) };
  const change = { $inc: { stock: qty }, ...(Object.keys(set).length ? { $set: set } : {}) };
  const p = await col('products').findOneAndUpdate(filter, change, { returnDocument: 'after', session });
  if (!p) fail('No hay existencia suficiente. Revisa el inventario.');
  await insert('movements', { product_id: p._id, qty, reason, ref, user_id: userId,
    ...(metadata.tutorial_session_id ? { tutorial_session_id: metadata.tutorial_session_id } : {}), created_at: new Date() }, session);
  return { stock: p.stock };
}
r.post('/products/:id/adjust', allow('bodega'), h((req) => tx((s) => moveStock(req.params.id,
  num(req.body.qty, 'cantidad', { min: -100000, int: true }), text(req.body.reason, 'motivo'), null, req.user.id, s))));
r.get('/movements', allow('bodega'), h(async () => {
  const rows = await find('movements', {}, { sort: { _id: -1 }, limit: 200 });
  const products = await lookup('products', rows.map((x) => x.product_id));
  const users = await lookup('users', rows.map((x) => x.user_id));
  return rows.map((x) => ({ ...x, sku: products.get(x.product_id)?.sku, product: products.get(x.product_id)?.name,
    user_name: users.get(x.user_id)?.name }));
}));

// ---------- Proveedores y compras (CPP) ----------
r.get('/suppliers', allow('bodega'), h(() => find('suppliers', {}, { sort: { name: 1 } })));
r.post('/suppliers', allow(), h(async (req) => {
  const training = req.body.tutorial_session_id
    ? await assertActiveTutorialSession(req.body.tutorial_session_id, req.user.id)
    : null;
  return insert('suppliers', {
    name: text(req.body.name, 'nombre'),
    phone: opt(req.body.phone),
    contact: opt(req.body.contact),
    rfc: opt(req.body.rfc) ? opt(req.body.rfc).toUpperCase() : null,
    credit_days: req.body.credit_days !== undefined && req.body.credit_days !== '' ? num(req.body.credit_days, 'días de crédito', { min: 0, int: true }) : 0,
    category: opt(req.body.category),
    bank_info: opt(req.body.bank_info),
    ...(training ? { tutorial_session_id: training.id } : {}),
  });
}));
r.get('/purchases', allow('bodega'), h(async () => {
  const rows = await find('purchases', {}, { sort: { _id: -1 }, limit: 200 });
  const suppliers = await lookup('suppliers', rows.map((x) => x.supplier_id));
  return rows.map((raw) => {
    const { invoice_ref, ...purchase } = raw;
    return { ...purchase, supplier: suppliers.get(purchase.supplier_id)?.name,
      detail: purchase.items.map((i) => `${i.qty} x ${i.name}`).join(', ') };
  });
}));
r.post('/purchases', allow(), h(async (req) => {
  const training = req.body.tutorial_session_id
    ? await assertActiveTutorialSession(req.body.tutorial_session_id, req.user.id)
    : null;
  const supplier = await byId('suppliers', req.body.supplier_id);
  if (!supplier) fail('Elige un proveedor');
  if (training && supplier.tutorial_session_id !== training.id) fail('Usa el proveedor temporal de esta guía');
  if (!Array.isArray(req.body.items) || !req.body.items.length) fail('Agrega al menos un producto');
  const items = [];
  for (const i of req.body.items) {
    const p = await byId('products', i.product_id);
    if (!p) fail('Producto no encontrado');
    items.push({ product_id: p.id, name: p.name, qty: num(i.qty, 'cantidad', { min: 1, int: true }), cost: num(i.cost, 'costo') });
  }
  const creditDays = Number(supplier.credit_days || 0);
  const due = req.body.due_date
    ? date(req.body.due_date, 'vencimiento')
    : creditDays > 0
      ? new Date(Date.now() + creditDays * 86400000).toISOString().slice(0, 10)
      : null;
  return insert('purchases', {
    supplier_id: supplier.id,
    items,
    status: 'pedida',
    paid: 0,
    notes: opt(req.body.notes),
    due_date: due,
    payment_history: [],
    ...(training ? { tutorial_session_id: training.id } : {}),
    expected_date: req.body.expected_date ? date(req.body.expected_date, 'llegada') : null,
    total: money(items.reduce((t, i) => t + cents(i.cost) * i.qty, 0)),
    created_at: new Date(),
  });
}));
r.post('/purchases/:id/receive', allow('bodega'), h((req) => tx(async (session) => {
  const c = await col('purchases').findOneAndUpdate({ _id: Number(req.params.id), status: 'pedida' },
    { $set: { status: 'recibida' } }, { session });
  if (!c) fail('La compra no está pendiente de recibir');
  for (const i of c.items) await moveStock(i.product_id, i.qty, 'compra', `Compra ${c._id}`, req.user.id, session,
    { cost: i.cost }, c.tutorial_session_id ? { tutorial_session_id: c.tutorial_session_id } : {});
})));
r.post('/purchases/:id/pay', allow(), h((req) => tx(async (session) => {
  const amount = num(req.body.amount, 'monto', { min: 0.01 });
  const how = method(req.body.method || 'transferencia');
  const reference = opt(req.body.reference);
  const c = await byId('purchases', req.params.id, session);
  if (!c || cents(c.paid) + cents(amount) > cents(c.total)) fail('El pago excede lo que se debe');
  if (c.tutorial_session_id) await assertActiveTutorialSession(c.tutorial_session_id, req.user.id, session);
  await col('purchases').updateOne(
    { _id: c.id },
    {
      $set: { paid: money(cents(c.paid) + cents(amount)) },
      $push: { payment_history: { amount, method: how, reference, day: today(), user_id: req.user.id,
        ...(c.tutorial_session_id ? { tutorial_session_id: c.tutorial_session_id } : {}), created_at: new Date() } },
    },
    { session }
  );
  await insert('expenses', {
    concept: `Pago a proveedor, compra ${c.id}${reference ? ` (${reference})` : ''}`,
    category: 'Proveedores',
    amount,
    method: how,
    user_id: req.user.id,
    day: today(),
    ...(c.tutorial_session_id ? { tutorial_session_id: c.tutorial_session_id } : {}),
    created_at: new Date(),
  }, session);
})));
export default r;
