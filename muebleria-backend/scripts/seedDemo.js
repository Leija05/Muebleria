import bcrypt from 'bcryptjs';
import { client, col, createIndexes, insert, nextId } from '../src/db.js';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '../src/demoData.js';
import { addDays, today } from '../src/util.js';

await createIndexes();

const adminUser = await col('users').findOne({ role: 'admin' });
const adminId = adminUser ? adminUser._id : 1;

// 1. Ensure role-based demo staff exist
const demoUsers = [
  { username: 'vendedor1', name: 'Carlos López (Vendedor)', role: 'vendedor', commission_pct: 5 },
  { username: 'cobrador1', name: 'Ana Martínez (Cobranza)', role: 'cobrador', commission_pct: 3 },
  { username: 'repartidor1', name: 'Pedro Martín (Reparto)', role: 'repartidor', commission_pct: 0 },
  { username: 'bodega1', name: 'Luis García (Bodega)', role: 'bodega', commission_pct: 0 },
];

const staffIds = {};
for (const u of demoUsers) {
  let existing = await col('users').findOne({ username: u.username });
  if (!existing) {
    const created = await insert('users', {
      username: u.username,
      name: u.name,
      password_hash: await bcrypt.hash('Muebleria2026', 10),
      role: u.role,
      commission_pct: u.commission_pct,
      active: true,
    });
    staffIds[u.role] = created.id;
  } else {
    staffIds[u.role] = existing._id;
  }
}

// 2. Ensure 3D furniture catalog products exist (updating 3D specs if already seeded)
const seededProducts = [];
for (const p of DEMO_PRODUCTS) {
  const existing = await col('products').findOne({ sku: p.sku });
  if (!existing) {
    const created = await insert('products', { ...p, active: true });
    await insert('movements', {
      product_id: created.id,
      qty: p.stock,
      reason: 'Carga inicial de pruebas',
      ref: 'SEED',
      user_id: adminId,
      created_at: new Date(),
    });
    seededProducts.push(created);
  } else {
    await col('products').updateOne(
      { _id: existing._id },
      {
        $set: {
          category: p.category,
          shape_3d: p.shape_3d,
          width_cm: p.width_cm,
          height_cm: p.height_cm,
          depth_cm: p.depth_cm,
          material: p.material,
          color_hex: p.color_hex,
          image_url: p.image_url,
          zone: p.zone,
        },
      }
    );
    seededProducts.push({ id: existing._id, ...existing, ...p });
  }
}

// 3. Suppliers & Purchases
const suppliers = await col('suppliers').find().toArray();
let supplierId = suppliers[0]?._id;
if (!supplierId) {
  const s1 = await insert('suppliers', {
    name: 'Maderas y Diseños del Norte S.A.',
    phone: '8180001122',
    contact: 'Ing. Héctor Salinas',
  });
  await insert('suppliers', {
    name: 'Tapicería Industrial Regia',
    phone: '8180003344',
    contact: 'Lic. Mariana Ríos',
  });
  supplierId = s1.id;
}

if ((await col('purchases').countDocuments()) === 0 && seededProducts.length >= 2) {
  const p0 = seededProducts[0];
  const p1 = seededProducts[1];
  await insert('purchases', {
    supplier_id: supplierId,
    items: [
      { product_id: p0.id, name: p0.name, qty: 3, cost: p0.cost },
      { product_id: p1.id, name: p1.name, qty: 2, cost: p1.cost },
    ],
    status: 'recibida',
    paid: p0.cost * 3 + p1.cost * 2,
    expected_date: addDays(today(), -5),
    total: p0.cost * 3 + p1.cost * 2,
    created_at: new Date(),
  });
  await insert('purchases', {
    supplier_id: supplierId,
    items: [{ product_id: seededProducts[2].id, name: seededProducts[2].name, qty: 4, cost: seededProducts[2].cost }],
    status: 'pedida',
    paid: 0,
    expected_date: addDays(today(), 4),
    total: seededProducts[2].cost * 4,
    created_at: new Date(),
  });
}

// 4. Customers
const seededCustomers = [];
for (const c of DEMO_CUSTOMERS) {
  const existing = await col('customers').findOne({ phone: c.phone });
  if (!existing) {
    seededCustomers.push(await insert('customers', { ...c, created_at: new Date() }));
  } else {
    seededCustomers.push({ id: existing._id, ...existing });
  }
}

// 5. Quotes, Sales, Payments, Deliveries & Warranties (only if sales collection is empty)
if ((await col('sales').countDocuments()) === 0 && seededProducts.length >= 4 && seededCustomers.length >= 2) {
  const nowDay = today();
  const sellerId = staffIds.vendedor || adminId;
  const driverId = staffIds.repartidor || adminId;

  const sofa = seededProducts[0];
  const comedor = seededProducts[1];
  const cama = seededProducts[2];
  const escritorio = seededProducts[3];

  const c1 = seededCustomers[0];
  const c2 = seededCustomers[1];

  // Quotes
  await insert('quotes', {
    customer_id: c1.id,
    seller_id: sellerId,
    items: [{ product_id: sofa.id, sku: sofa.sku, name: sofa.name, qty: 1, price_cash: sofa.price_cash, price_credit: sofa.price_credit }],
    total_cash: sofa.price_cash,
    total_credit: sofa.price_credit,
    valid_until: addDays(nowDay, 15),
    created_at: new Date(),
  });
  await insert('quotes', {
    customer_id: c2.id,
    seller_id: sellerId,
    items: [
      { product_id: comedor.id, sku: comedor.sku, name: comedor.name, qty: 1, price_cash: comedor.price_cash, price_credit: comedor.price_credit },
      { product_id: escritorio.id, sku: escritorio.sku, name: escritorio.name, qty: 1, price_cash: escritorio.price_cash, price_credit: escritorio.price_credit },
    ],
    total_cash: comedor.price_cash + escritorio.price_cash,
    total_credit: comedor.price_credit + escritorio.price_credit,
    valid_until: addDays(nowDay, 12),
    created_at: new Date(),
  });

  // Sale 1: Cash sale (today, delivered)
  const s1ItemId = await nextId('sale_items');
  const sale1 = await insert('sales', {
    customer_id: c1.id,
    seller_id: sellerId,
    type: 'contado',
    status: 'liquidada',
    items: [{ id: s1ItemId, product_id: escritorio.id, sku: escritorio.sku, name: escritorio.name, qty: 1, unit_price: escritorio.price_cash, delivered_qty: 1 }],
    installments: [],
    cash_price: escritorio.price_cash,
    subtotal: escritorio.price_cash,
    discount: 0,
    total: escritorio.price_cash,
    down_payment: escritorio.price_cash,
    frequency: null,
    num_payments: null,
    commission: Math.round(escritorio.price_cash * 0.05),
    notes: 'Entrega inmediata en tienda',
    day: nowDay,
    created_at: new Date(),
  });
  await insert('payments', {
    sale_id: sale1.id,
    amount: escritorio.price_cash,
    method: 'tarjeta',
    concept: 'pago de contado',
    user_id: sellerId,
    voided: false,
    day: nowDay,
    created_at: new Date(),
  });

  // Sale 2: Active credit sale with 1 delivered item + warranty + pending delivery
  const s2Item1 = await nextId('sale_items');
  const s2Item2 = await nextId('sale_items');
  const s2Total = sofa.price_credit + comedor.price_credit;
  const s2Down = 4800;
  const s2Rest = s2Total - s2Down;
  const s2Quota = Math.floor(s2Rest / 6);
  const s2Inst = Array.from({ length: 6 }, (_, i) => ({
    number: i + 1,
    due_date: addDays(nowDay, (i + 1) * 15),
    amount: i === 5 ? s2Rest - s2Quota * 5 : s2Quota,
  }));
  const sale2 = await insert('sales', {
    customer_id: c1.id,
    seller_id: sellerId,
    type: 'credito',
    status: 'activa',
    items: [
      { id: s2Item1, product_id: sofa.id, sku: sofa.sku, name: sofa.name, qty: 1, unit_price: sofa.price_credit, delivered_qty: 1 },
      { id: s2Item2, product_id: comedor.id, sku: comedor.sku, name: comedor.name, qty: 1, unit_price: comedor.price_credit, delivered_qty: 0 },
    ],
    installments: s2Inst,
    cash_price: sofa.price_cash + comedor.price_cash,
    subtotal: s2Total,
    discount: 0,
    total: s2Total,
    down_payment: s2Down,
    frequency: 'quincenal',
    num_payments: 6,
    commission: Math.round(s2Total * 0.05),
    notes: 'Entregar comedor por la tarde',
    day: nowDay,
    created_at: new Date(),
  });
  await insert('payments', {
    sale_id: sale2.id,
    amount: s2Down,
    method: 'efectivo',
    concept: 'enganche',
    user_id: sellerId,
    voided: false,
    day: nowDay,
    created_at: new Date(),
  });
  await insert('deliveries', {
    sale_id: sale2.id,
    items: [{ sale_item_id: s2Item2, product_id: comedor.id, name: comedor.name, qty: 1 }],
    scheduled_date: nowDay,
    driver_id: driverId,
    route: 'Norte',
    stop_order: 1,
    notes: 'Llamar 15 min antes',
    status: 'en_ruta',
    paid_reported: false,
    payment_id: null,
    dismiss_reason: null,
  });
  await insert('warranties', {
    sale_item_id: s2Item1,
    folio: sale2.id,
    product: sofa.name,
    issue: 'Costura suelta en cojín lateral',
    status: 'abierta',
    resolution: null,
    created_at: new Date(),
  });

  // Sale 3: Overdue credit sale + delivered with pending driver payment notice to test Cobranza
  const s3Item = await nextId('sale_items');
  const s3Total = cama.price_credit;
  const s3Down = 2900;
  const s3Rest = s3Total - s3Down;
  const s3Inst = [
    { number: 1, due_date: addDays(nowDay, -10), amount: 3500 },
    { number: 2, due_date: addDays(nowDay, 5), amount: 3500 },
    { number: 3, due_date: addDays(nowDay, 20), amount: 3500 },
    { number: 4, due_date: addDays(nowDay, 35), amount: s3Rest - 10500 },
  ];
  const sale3 = await insert('sales', {
    customer_id: c2.id,
    seller_id: sellerId,
    type: 'credito',
    status: 'activa',
    items: [{ id: s3Item, product_id: cama.id, sku: cama.sku, name: cama.name, qty: 1, unit_price: cama.price_credit, delivered_qty: 1 }],
    installments: s3Inst,
    cash_price: cama.price_cash,
    subtotal: s3Total,
    discount: 0,
    total: s3Total,
    down_payment: s3Down,
    frequency: 'quincenal',
    num_payments: 4,
    commission: Math.round(s3Total * 0.05),
    notes: 'Cuenta de prueba con atraso y aviso de cobro',
    day: addDays(nowDay, -25),
    created_at: new Date(Date.now() - 25 * 86400000),
  });
  await insert('payments', {
    sale_id: sale3.id,
    amount: s3Down,
    method: 'efectivo',
    concept: 'enganche',
    user_id: sellerId,
    voided: false,
    day: addDays(nowDay, -25),
    created_at: new Date(Date.now() - 25 * 86400000),
  });
  await insert('deliveries', {
    sale_id: sale3.id,
    items: [{ sale_item_id: s3Item, product_id: cama.id, name: cama.name, qty: 1 }],
    scheduled_date: addDays(nowDay, -20),
    driver_id: driverId,
    route: 'Centro',
    stop_order: 1,
    notes: null,
    status: 'entregada',
    received_by: c2.name,
    delivered_at: new Date(Date.now() - 20 * 86400000),
    paid_reported: true,
    reported_amount: 1500,
    payment_id: null,
    dismiss_reason: null,
  });
}

console.log(`Demo completada: ${seededProducts.length} productos 3D, ${seededCustomers.length} clientes y datos operativos listos en ${process.env.MONGO_DB || 'MuebleriaDB'}`);
await client.close();
