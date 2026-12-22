import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { col, find, insert, out } from '../db.js';
import { allow, fail, h, num, opt } from '../util.js';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '../demoData.js';

const r = Router();

const DEFAULT_SETTINGS = {
  name: 'Nova Furniture',
  legalName: 'Nova Furniture S.A. de C.V.',
  address: 'Av. Niños Héroes #2021',
  city: 'Nuevo Laredo, Tamps.',
  phone: '867-104-81-42',
  rfc: '',
  lateInterest: '3% mensual sobre saldo vencido',
  creditTerms: 'El cliente puede liquidar anticipadamente sin penalización.',
  warranty: '12 meses contra defectos de fabricación en estructura y herrajes.',
  privacy: 'Sus datos personales se utilizan únicamente para facturación, crédito, entrega y garantía.',
  seller_max_discount_pct: 10,
  quote_valid_days: 15,
  brand_color: 'terracota',
  whatsapp_prefix: '52',
};

r.get('/settings', h(async () => {
  const stored = out(await col('settings').findOne({ _id: 1 }));
  return { ...DEFAULT_SETTINGS, ...(stored || {}), id: 1 };
}));

r.put('/settings', allow(), h(async (req) => {
  const b = req.body || {};
  const next = {
    name: opt(b.name) || DEFAULT_SETTINGS.name,
    legalName: opt(b.legalName) || DEFAULT_SETTINGS.legalName,
    address: opt(b.address) || DEFAULT_SETTINGS.address,
    city: opt(b.city) || DEFAULT_SETTINGS.city,
    phone: opt(b.phone) || DEFAULT_SETTINGS.phone,
    rfc: opt(b.rfc) || '',
    lateInterest: opt(b.lateInterest) || DEFAULT_SETTINGS.lateInterest,
    creditTerms: opt(b.creditTerms) || DEFAULT_SETTINGS.creditTerms,
    warranty: opt(b.warranty) || DEFAULT_SETTINGS.warranty,
    privacy: opt(b.privacy) || DEFAULT_SETTINGS.privacy,
    seller_max_discount_pct: b.seller_max_discount_pct !== undefined
      ? num(b.seller_max_discount_pct, 'descuento máximo', { min: 0 })
      : DEFAULT_SETTINGS.seller_max_discount_pct,
    quote_valid_days: b.quote_valid_days !== undefined
      ? num(b.quote_valid_days, 'días vigencia', { min: 1, int: true })
      : DEFAULT_SETTINGS.quote_valid_days,
    brand_color: opt(b.brand_color) || DEFAULT_SETTINGS.brand_color,
    whatsapp_prefix: opt(b.whatsapp_prefix) || DEFAULT_SETTINGS.whatsapp_prefix,
    updated_at: new Date(),
  };
  await col('settings').updateOne({ _id: 1 }, { $set: next }, { upsert: true });
  return { id: 1, ...next };
}));

r.put('/auth/password', h(async (req) => {
  const current = String(req.body.current_password || '');
  const next = String(req.body.new_password || '');
  if (next.length < 8) fail('La nueva contraseña debe tener al menos 8 caracteres');
  const user = await col('users').findOne({ _id: req.user.id });
  if (!user || !(await bcrypt.compare(current, user.password_hash))) {
    fail('La contraseña actual es incorrecta');
  }
  await col('users').updateOne(
    { _id: req.user.id },
    { $set: { password_hash: await bcrypt.hash(next, 10) } }
  );
  return { ok: true };
}));

r.post('/settings/seed-demo', allow(), h(async (req) => {
  let productsCreated = 0;
  let customersCreated = 0;

  for (const p of DEMO_PRODUCTS) {
    const existing = await col('products').findOne({ sku: p.sku });
    if (!existing) {
      const created = await insert('products', { ...p, active: true });
      await insert('movements', {
        product_id: created.id,
        qty: p.stock,
        reason: 'Carga inicial demo',
        ref: 'DEMO',
        user_id: req.user.id,
        created_at: new Date(),
      });
      productsCreated++;
    }
  }

  for (const c of DEMO_CUSTOMERS) {
    const existing = await col('customers').findOne({ phone: c.phone });
    if (!existing) {
      await insert('customers', { ...c, created_at: new Date() });
      customersCreated++;
    }
  }

  const suppliers = await find('suppliers');
  if (!suppliers.length) {
    await insert('suppliers', { name: 'Maderas y Diseños del Norte', phone: '8180001122', contact: 'Ing. Héctor Salinas' });
  }

  return { products_created: productsCreated, customers_created: customersCreated };
}));

export default r;
