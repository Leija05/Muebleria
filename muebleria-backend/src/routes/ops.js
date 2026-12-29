import { Router } from 'express';
import { col, tx, insert, find, byId, lookup, out } from '../db.js';
import { h, allow, fail, num, text, opt, oneOf, method, date, cents, money, total, today, addDays } from '../util.js';
import { moveStock } from './catalog.js';
import { summarize, addPayment } from './sales.js';
import { parseCoords } from './geo.js';
import { branchLocation } from './settings.js';
import { notifyAdmins } from '../notifications.js';

const r = Router();
const OPEN = ['programada', 'en_ruta'];

// ---------- Entregas y rutas ----------
r.get('/deliveries', allow('repartidor', 'bodega', 'vendedor'), h(async (req) => {
  const filter = req.query.date
    ? { scheduled_date: String(req.query.date) }
    : { status: { $in: [...OPEN, 'fallida', 'entregada'] } };
  if (req.user.role === 'repartidor') filter.driver_id = req.user.id;
  const [rows, branch] = await Promise.all([
    find('deliveries', filter, { sort: { scheduled_date: 1, route: 1, stop_order: 1 } }),
    branchLocation(),
  ]);
  const sales = await lookup('sales', rows.map((d) => d.sale_id));
  const customers = await lookup('customers', [...sales.values()].map((s) => s.customer_id));
  const users = await lookup('users', rows.map((d) => d.driver_id));
  return rows.map(({ signature, items, ...d }) => {
    const c = customers.get(sales.get(d.sale_id)?.customer_id) || {};
    const coords = parseCoords({ lat: d.lat, lng: d.lng }) || parseCoords({ lat: c.lat, lng: c.lng });
    return { ...d, has_signature: typeof signature === 'string' && signature.startsWith('data:image/png;base64,'),
      driver: users.get(d.driver_id)?.name, customer: c.name, phone: c.phone,
      address: [c.address, c.neighborhood, c.city].filter(Boolean).join(', '),
      lat: coords?.lat ?? null, lng: coords?.lng ?? null,
      branch,
      detail: items.map((i) => `${i.qty} x ${i.name}`).join(', ') };
  });
}));

r.get('/deliveries/:id/evidence', allow('repartidor', 'bodega', 'vendedor'), h(async (req) => {
  const delivery = await byId('deliveries', req.params.id);
  if (!delivery) fail('Entrega no encontrada', 404);
  if (req.user.role === 'repartidor' && delivery.driver_id !== req.user.id) fail('Esta entrega no es tuya', 403);
  if (delivery.status !== 'entregada') fail('La entrega todavía no está confirmada', 409);
  const deliveredBy = delivery.delivered_by ? await byId('users', delivery.delivered_by) : null;
  return {
    id: delivery.id,
    received_by: delivery.received_by,
    signature: delivery.signature,
    delivery_photo: delivery.delivery_photo,
    delivered_at: delivery.delivered_at,
    delivered_by: delivery.delivered_by,
    delivered_by_name: deliveredBy?.name ?? null,
    gps_coords: delivery.gps_coords,
    notes: delivery.notes,
  };
}));

r.post('/deliveries', allow('bodega', 'vendedor'), h((req) => tx(async (session) => {
  const b = req.body;
  const sale = out(await col('sales').findOneAndUpdate({ _id: Number(b.sale_id), status: { $ne: 'cancelada' } },
    { $inc: { rev: 1 } }, { session }));
  if (!sale) fail('Venta no válida');
  if (!Array.isArray(b.items) || !b.items.length) fail('Elige qué se va a entregar');
  const open = await find('deliveries', { sale_id: sale.id, status: { $in: OPEN } }, { session });
  const scheduled = new Map(); // cantidad ya programada por renglón
  for (const i of open.flatMap((d) => d.items)) scheduled.set(i.sale_item_id, (scheduled.get(i.sale_item_id) || 0) + i.qty);
  const items = b.items.map((x) => {
    const qty = num(x.qty, 'cantidad', { min: 1, int: true });
    const i = sale.items.find((s) => s.id === Number(x.sale_item_id));
    const already = scheduled.get(i?.id) || 0;
    if (!i || qty > i.qty - i.delivered_qty - already) fail('Se programa más de lo que falta por entregar');
    scheduled.set(i.id, already + qty);
    return { sale_item_id: i.id, product_id: i.product_id, name: i.name, qty };
  });
  const coords = parseCoords({ lat: b.lat, lng: b.lng });
  const d = await insert('deliveries', { sale_id: sale.id, items, scheduled_date: date(b.scheduled_date, 'fecha'),
    driver_id: b.driver_id ? num(b.driver_id, 'repartidor') : null, route: opt(b.route),
    stop_order: num(b.stop_order || 1, 'parada'), notes: opt(b.notes), status: 'programada',
    ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
    paid_reported: false, payment_id: null, dismiss_reason: null }, session);
  return { id: d.id };
})));

// Punto confirmado manualmente por el repartidor; queda reutilizable en futuras entregas.
r.put('/deliveries/:id/location', allow('repartidor', 'bodega', 'vendedor'), h((req) => tx(async (session) => {
  const point = parseCoords(req.body);
  if (!point) fail('El punto del mapa no contiene coordenadas válidas');
  const delivery = await byId('deliveries', req.params.id, session);
  if (!delivery || !OPEN.includes(delivery.status)) fail('La entrega no está abierta');
  if (req.user.role === 'repartidor' && delivery.driver_id !== req.user.id) fail('Esta entrega no es tuya', 403);
  await col('deliveries').updateOne({ _id: delivery.id }, {
    $set: { lat: point.lat, lng: point.lng, location_source: 'mapa_confirmado', location_updated_at: new Date() },
  }, { session });
  const sale = await byId('sales', delivery.sale_id, session);
  if (sale?.customer_id) {
    await col('customers').updateOne({ _id: sale.customer_id }, {
      $set: { lat: point.lat, lng: point.lng },
    }, { session });
  }
  return { id: delivery.id, ...point, saved: true };
})));

r.post('/deliveries/:id/status', allow('repartidor', 'bodega'), h((req) => tx(async (session) => {
  const b = req.body;
  const status = oneOf(b.status, ['en_ruta', 'entregada', 'fallida'], 'estado');
  const d = await byId('deliveries', req.params.id, session);
  if (!d || ![...OPEN].includes(d.status)) fail('La entrega ya está cerrada');
  const sale = await byId('sales', d.sale_id, session);
  if (req.user.role === 'repartidor' && d.driver_id !== req.user.id) fail('Esta entrega no es tuya', 403);
  if (status === 'fallida' && !opt(b.notes)) fail('Escribe por qué no se entregó');
  const set = { status };
  if (opt(b.notes)) set.notes = opt(b.notes);
  const gps = parseCoords(b.gps_coords);
  if (gps) set.gps_coords = gps;
  else if (opt(b.gps_coords)) set.gps_coords = opt(b.gps_coords);
  if (status === 'en_ruta' && gps) set.start_gps_coords = gps;
  if (status === 'entregada') {
    set.received_by = text(b.received_by, 'quién recibe');
    const signature = text(b.signature, 'firma de quien recibe');
    const encodedSignature = signature.startsWith('data:image/png;base64,')
      ? signature.slice('data:image/png;base64,'.length)
      : '';
    const pngSignature = encodedSignature ? Buffer.from(encodedSignature, 'base64') : null;
    const validBase64 = /^[A-Za-z0-9+/]+={0,2}$/.test(encodedSignature);
    const validPng = validBase64 && pngSignature?.length >= 8 &&
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).equals(pngSignature.subarray(0, 8));
    if (!validPng || encodedSignature.length > 500000) {
      fail('La firma no es válida');
    }
    set.signature = signature;
    set.delivered_by = req.user.id;
    set.delivery_photo = opt(b.delivery_photo);
    set.delivered_at = new Date();
    set.paid_reported = b.paid === true;
    set.reported_method = b.paid === true ? method(b.paid_method || 'efectivo') : null;
    set.reported_amount = b.paid === true && b.paid_amount ? num(b.paid_amount, 'monto', { min: 0.01 }) : null;
    for (const x of d.items) {
      await moveStock(x.product_id, -x.qty, 'entrega', `Folio ${d.sale_id}`, req.user.id, session, {},
        sale?.tutorial_session_id ? { tutorial_session_id: sale.tutorial_session_id } : {});
      await col('sales').updateOne({ _id: d.sale_id, 'items.id': x.sale_item_id },
        { $inc: { 'items.$.delivered_qty': x.qty } }, { session });
    }
  }
  await col('deliveries').updateOne({ _id: d.id }, { $set: set }, { session });
  if (status === 'entregada') {
    const customer = sale ? await byId('customers', sale.customer_id, session) : null;
    const customerName = customer?.name ?? 'Cliente';
    const saleType = sale?.type ?? 'venta';
    const href = sale ? `/ventas/${sale.id}` : '/entregas';
    await notifyAdmins(session, {
      type: 'delivery_completed',
      title: 'Pedido entregado',
      message: `${customerName} · Venta #${d.sale_id} a ${saleType} · Recibió ${set.received_by} · ${req.user.name}`,
      href,
      data: { sale_id: d.sale_id, sale_type: saleType, delivery_id: d.id, received_by: set.received_by, delivered_by: req.user.name,
        ...(sale?.tutorial_session_id ? { tutorial_session_id: sale.tutorial_session_id } : {}) },
    });
    if (b.paid === true) {
      await notifyAdmins(session, {
        type: 'payment_reported',
        title: 'Pago recibido en domicilio',
        message: `${customerName} · Venta #${d.sale_id} a ${saleType} · ${set.reported_amount ? `${set.reported_amount} ` : ''}por ${set.reported_method} · Reportó ${req.user.name}`,
        href,
        data: { sale_id: d.sale_id, sale_type: saleType, delivery_id: d.id, amount: set.reported_amount, method: set.reported_method, status: 'pendiente_de_captura',
          ...(sale?.tutorial_session_id ? { tutorial_session_id: sale.tutorial_session_id } : {}) },
      });
    }
  }
})));

// ---------- Pagos marcados por el repartidor, pendientes de capturar ----------
const PENDING = { paid_reported: true, payment_id: null, captured_at: null, dismiss_reason: null };
r.get('/pending-payments', allow('cobrador'), h(async () => {
  const rows = await find('deliveries', PENDING, { sort: { delivered_at: 1 } });
  const sales = await lookup('sales', rows.map((d) => d.sale_id));
  const customers = await lookup('customers', [...sales.values()].map((s) => s.customer_id));
  const users = await lookup('users', rows.map((d) => d.driver_id));
  return rows.map((d) => ({ id: d.id, sale_id: d.sale_id, delivered_at: d.delivered_at, reported_amount: d.reported_amount,
    reported_method: d.reported_method || 'efectivo',
    driver: users.get(d.driver_id)?.name, customer: customers.get(sales.get(d.sale_id)?.customer_id)?.name }));
}));
const attend = async (id, set, session) => {
  const d = await col('deliveries').findOneAndUpdate({ _id: Number(id), ...PENDING }, { $set: set }, { session });
  if (!d) fail('Ese aviso de pago ya fue atendido');
  return d;
};
r.post('/pending-payments/:id/capture', allow('cobrador'), h((req) => tx(async (session) => {
  const d = await attend(req.params.id, { capture_started_at: new Date() }, session);
  const sale = await byId('sales', d.sale_id, session);
  if (!sale || sale.status === 'cancelada') fail('No se puede conciliar el pago de una venta cancelada');
  const capturedAt = new Date();
  if (sale.status === 'liquidada') {
    const amount = money(cents(num(req.body.amount, 'monto', { min: 0.01 })));
    const paymentMethod = method(req.body.method);
    await col('deliveries').updateOne({ _id: d._id }, { $set: {
      captured_at: capturedAt,
      captured_amount: amount,
      captured_method: paymentMethod,
      captured_by: req.user.id,
      capture_status: 'conciliado_sin_cargo',
    } }, { session });
    await notifyAdmins(session, {
      type: 'payment_reported',
      title: 'Pago de entrega conciliado',
      message: `Venta #${sale.id} ya estaba liquidada · ${amount} por ${paymentMethod} · Confirmó ${req.user.name}; no se agregó otro cargo.`,
      href: `/ventas/${sale.id}`,
      data: { sale_id: sale.id, delivery_id: d.id, amount, method: paymentMethod, status: 'conciliado_sin_cargo' },
    });
    return { id: null, balance: 0, reconciled: true };
  }
  const payment = await addPayment(session, d.sale_id, req.body.amount, req.body.method, req.user.id);
  await col('deliveries').updateOne({ _id: d._id }, { $set: {
    captured_at: capturedAt,
    captured_amount: payment.amount,
    captured_method: payment.method,
    captured_by: req.user.id,
    capture_status: 'aplicado',
    payment_id: payment.id,
  } }, { session });
  return { ...payment, reconciled: false };
})));
r.post('/pending-payments/:id/dismiss', allow(), h((req) => tx(async (session) => {
  await attend(req.params.id, { dismiss_reason: text(req.body.reason, 'motivo') }, session);
})));

// ---------- Notificaciones para administradores ----------
r.get('/notifications', allow('admin'), h(async (req) => {
  const [items, unread_count] = await Promise.all([
    find('notifications', { user_id: req.user.id }, { sort: { created_at: -1, _id: -1 }, limit: 40 }),
    col('notifications').countDocuments({ user_id: req.user.id, read_at: null }),
  ]);
  return { items, unread_count };
}));
r.put('/notifications/:id/read', allow('admin'), h(async (req) => {
  const result = await col('notifications').updateOne(
    { _id: Number(req.params.id), user_id: req.user.id, read_at: null },
    { $set: { read_at: new Date() } },
  );
  if (!result.matchedCount) {
    const existing = await col('notifications').findOne({ _id: Number(req.params.id), user_id: req.user.id }, { projection: { _id: 1 } });
    if (!existing) fail('Notificación no encontrada', 404);
  }
  return { ok: true };
}));
r.put('/notifications/read-all', allow('admin'), h(async (req) => {
  await col('notifications').updateMany(
    { user_id: req.user.id, read_at: null },
    { $set: { read_at: new Date() } },
  );
  return { ok: true };
}));

// ---------- Caja ----------
async function cashDay(day = today()) {
  const payments = await find('payments', { day, voided: false });
  const users = await lookup('users', payments.map((p) => p.user_id));
  const income = payments.map((p) => ({ id: p.id, folio: p.sale_id, concept: p.concept, method: p.method, amount: p.amount,
    user_name: users.get(p.user_id)?.name }));
  const expenses = await find('expenses', { day });
  const cash = (list) => cents(total(list.filter((x) => x.method === 'efectivo'), 'amount'));
  const sumByMethod = (list, m) => cents(total(list.filter((x) => x.method === m), 'amount'));
  const totals_by_method = {
    efectivo: {
      income: money(sumByMethod(income, 'efectivo')),
      expense: money(sumByMethod(expenses, 'efectivo')),
      net: money(sumByMethod(income, 'efectivo') - sumByMethod(expenses, 'efectivo')),
    },
    tarjeta: {
      income: money(sumByMethod(income, 'tarjeta')),
      expense: money(sumByMethod(expenses, 'tarjeta')),
      net: money(sumByMethod(income, 'tarjeta') - sumByMethod(expenses, 'tarjeta')),
    },
    transferencia: {
      income: money(sumByMethod(income, 'transferencia')),
      expense: money(sumByMethod(expenses, 'transferencia')),
      net: money(sumByMethod(income, 'transferencia') - sumByMethod(expenses, 'transferencia')),
    },
  };
  const [closing] = await find('closings', { day });
  return { day, income, expenses, totals_by_method, expected: money(cash(income) - cash(expenses)), closing: closing || null };
}
r.get('/cash', allow(), h((req) => cashDay(req.query.date ? String(req.query.date) : undefined)));
r.post('/expenses', allow(), h(async (req) => {
  await insert('expenses', {
    concept: text(req.body.concept, 'concepto'),
    category: opt(req.body.category) || 'General',
    amount: num(req.body.amount, 'monto', { min: 0.01 }),
    method: method(req.body.method),
    user_id: req.user.id,
    day: today(),
    created_at: new Date(),
  });
}));
r.post('/cash/close', allow(), h(async (req) => {
  const counted = num(req.body.counted, 'efectivo contado');
  const current = await cashDay();
  if (current.closing) fail('El corte de hoy ya se hizo');
  await insert('closings', { day: current.day, expected: current.expected, counted, user_id: req.user.id, created_at: new Date() });
  return { expected: current.expected, difference: money(cents(counted) - cents(current.expected)) };
}));

// ---------- Garantías ----------
r.get('/warranties', allow('vendedor', 'bodega'), h(async () => {
  const rows = await find('warranties', {}, { sort: { _id: -1 } });
  const sales = await lookup('sales', rows.map((w) => w.folio));
  const customers = await lookup('customers', [...sales.values()].map((s) => s.customer_id));
  return rows.map((w) => {
    const c = customers.get(sales.get(w.folio)?.customer_id);
    return { ...w, customer: c?.name, phone: c?.phone };
  });
}));
r.post('/warranties', allow('vendedor', 'bodega'), h(async (req) => {
  const itemId = Number(req.body.sale_item_id);
  const [sale] = await find('sales', { items: { $elemMatch: { id: itemId, delivered_qty: { $gt: 0 } } } });
  if (!sale) fail('Solo se registra garantía de algo ya entregado');
  await insert('warranties', { sale_item_id: itemId, folio: sale.id, product: sale.items.find((i) => i.id === itemId).name,
    issue: text(req.body.issue, 'problema'), status: 'abierta', resolution: null, created_at: new Date() });
}));
r.put('/warranties/:id', allow('bodega'), h(async (req) => {
  await col('warranties').updateOne({ _id: Number(req.params.id) }, { $set: {
    status: oneOf(req.body.status, ['abierta', 'en_proveedor', 'resuelta', 'rechazada'], 'estado'),
    resolution: opt(req.body.resolution) } });
}));

// ---------- Cobranza y reportes ----------
const activeSales = async () => summarize(await find('sales', { status: 'activa' }));
r.get('/collections', allow('cobrador'), h(async () =>
  (await activeSales()).filter((s) => s.overdue > 0).sort((a, b) => b.overdue - a.overdue)));
r.get('/dashboard', allow(), h(async () => {
  const day = today();
  const month = await find('sales', { day: { $gte: `${day.slice(0, 7)}-01` }, status: { $ne: 'cancelada' } });
  const active = await activeSales();
  const products = await find('products', {}, { sort: { name: 1 } });
  const purchases = await find('purchases', { status: { $ne: 'cancelada' } });
  const users = await lookup('users', month.map((s) => s.seller_id));
  const bySeller = [...users.values()].map((u) => {
    const mine = month.filter((s) => s.seller_id === u.id);
    return { seller: u.name, sales: mine.length, total: total(mine, 'total'), commission: total(mine, 'commission') };
  }).sort((a, b) => b.total - a.total);
  const payable = money(purchases.reduce((t, c) => t + cents(c.total) - cents(c.paid), 0));
  const receivable = total(active, 'balance');
  return {
    sales_today: total(month.filter((s) => s.day === day), 'total'),
    collected_today: total(await find('payments', { day, voided: false }), 'amount'),
    pending_deliveries: await col('deliveries').countDocuments({ status: { $in: [...OPEN, 'fallida'] } }),
    receivable,
    overdue: total(active, 'overdue'),
    payable,
    net_flow_cpp_cps: money(cents(receivable) - cents(payable)),
    inventory_value: money(products.reduce((t, p) => t + cents(p.cost) * p.stock, 0)),
    low_stock: products.filter((p) => p.active && p.stock < p.min_stock),
    by_seller: bySeller,
  };
}));

r.get('/alerts', h(async (req) => {
  const role = req.user.role;
  const isAdmin = role === 'admin';
  const lowStock = isAdmin || role === 'bodega' || role === 'vendedor'
    ? await col('products').countDocuments({ active: true, $expr: { $lt: ['$stock', '$min_stock'] } })
    : 0;
  const pendingPayments = isAdmin || role === 'cobrador'
    ? await col('deliveries').countDocuments(PENDING)
    : 0;
  const overdueSales = isAdmin || role === 'cobrador'
    ? (await activeSales()).filter((s) => s.overdue > 0).length
    : 0;
  const pendingDeliveries = isAdmin || role === 'bodega' || role === 'repartidor' || role === 'vendedor'
    ? await col('deliveries').countDocuments(
      role === 'repartidor'
        ? { status: { $in: OPEN }, driver_id: req.user.id }
        : { status: { $in: [...OPEN, 'fallida'] } }
    )
    : 0;
  return {
    low_stock_count: lowStock,
    pending_payments_count: pendingPayments,
    overdue_count: overdueSales,
    pending_deliveries_count: pendingDeliveries,
  };
}));

r.get('/customers/:id/summary', allow('vendedor', 'cobrador'), h(async (req) => {
  const customer = await byId('customers', req.params.id);
  if (!customer) fail('Cliente no encontrado', 404);
  const sales = await summarize(await find('sales', { customer_id: customer.id }, { sort: { _id: -1 } }));
  const active = sales.filter((s) => s.status === 'activa');
  const usedCredit = total(active, 'balance');
  const overdueTotal = total(active, 'overdue');
  const totalSpent = total(sales.filter((s) => s.status !== 'cancelada'), 'total');
  const limit = Number(customer.credit_limit || 0);
  const utilizationPct = limit > 0 ? Math.min(100, Math.round((usedCredit / limit) * 100)) : 0;
  let score = customer.credit_approved ? 85 : 55;
  if (overdueTotal > 0) score -= Math.min(45, Math.round((overdueTotal / Math.max(1, usedCredit || overdueTotal)) * 45));
  if (utilizationPct > 85) score -= 10;
  if (sales.some((s) => s.status === 'liquidada')) score += 10;
  const creditScore = Math.max(10, Math.min(100, score));
  return {
    customer,
    used_credit: usedCredit,
    available_credit: Math.max(0, money(cents(limit) - cents(usedCredit))),
    overdue_total: overdueTotal,
    total_spent: totalSpent,
    credit_score: creditScore,
    utilization_pct: utilizationPct,
    sales,
  };
}));

r.get('/reports', allow(), h(async () => {
  const nowDay = today();
  const start14 = addDays(nowDay, -13);
  const sales = await find('sales', { status: { $ne: 'cancelada' } }, { sort: { _id: -1 } });
  const payments = await find('payments', { day: { $gte: start14 }, voided: false });
  const products = await find('products', { active: true });
  const productMap = new Map(products.map((p) => [p.id, p]));

  const dailySales = [];
  for (let i = 0; i < 14; i++) {
    const d = addDays(start14, i);
    const daySales = sales.filter((s) => s.day === d);
    const dayPayments = payments.filter((p) => p.day === d);
    dailySales.push({
      day: d,
      sales_count: daySales.length,
      sales_total: total(daySales, 'total'),
      collected_total: total(dayPayments, 'amount'),
    });
  }

  const productStats = new Map();
  let totalRevenue = 0;
  let totalEstimatedCost = 0;
  for (const s of sales) {
    totalRevenue = money(cents(totalRevenue) + cents(s.total));
    for (const item of s.items || []) {
      const prod = productMap.get(item.product_id);
      const itemCost = (prod?.cost || 0) * item.qty;
      totalEstimatedCost = money(cents(totalEstimatedCost) + cents(itemCost));
      const cur = productStats.get(item.product_id) || {
        product_id: item.product_id,
        sku: item.sku,
        name: item.name,
        qty: 0,
        revenue: 0,
      };
      cur.qty += item.qty;
      cur.revenue = money(cents(cur.revenue) + cents(item.unit_price) * item.qty);
      productStats.set(item.product_id, cur);
    }
  }
  const topProducts = [...productStats.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8);

  const active = await activeSales();
  const aging = { bucket_1_15: 0, bucket_16_30: 0, bucket_31_plus: 0 };
  for (const s of active) {
    if (s.overdue <= 0) continue;
    const oldestUnpaid = (s.installments || []).find((inst) => inst.due_date < nowDay);
    const daysLate = oldestUnpaid
      ? Math.max(1, Math.round((Date.parse(nowDay) - Date.parse(oldestUnpaid.due_date)) / 86400000))
      : 1;
    if (daysLate <= 15) aging.bucket_1_15 = money(cents(aging.bucket_1_15) + cents(s.overdue));
    else if (daysLate <= 30) aging.bucket_16_30 = money(cents(aging.bucket_16_30) + cents(s.overdue));
    else aging.bucket_31_plus = money(cents(aging.bucket_31_plus) + cents(s.overdue));
  }

  const grossProfit = money(cents(totalRevenue) - cents(totalEstimatedCost));
  const marginPct = totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(1)) : 0;

  return {
    daily_sales: dailySales,
    top_products: topProducts,
    aging,
    margin: {
      revenue: totalRevenue,
      estimated_cost: totalEstimatedCost,
      gross_profit: grossProfit,
      margin_pct: marginPct,
    },
    stock_summary: {
      total_skus: products.length,
      total_units: products.reduce((t, p) => t + (p.stock || 0), 0),
      low_stock_count: products.filter((p) => p.stock < p.min_stock).length,
      out_of_stock_count: products.filter((p) => p.stock <= 0).length,
    },
  };
}));
export default r;
