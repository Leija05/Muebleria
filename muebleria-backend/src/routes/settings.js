import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { col, find, insert, out } from '../db.js';
import { allow, fail, h, num, opt } from '../util.js';
import { cleanupTutorialSession, startTutorialSession } from '../tutorialSessions.js';
import { geocodeAddress, parseCoords } from './geo.js';
import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '../demoData.js';

const r = Router();

r.post('/tutorial/session/start', allow('admin', 'vendedor'), h(async (req) =>
  startTutorialSession(req.user.id)));

r.post('/tutorial/session/cleanup', allow(), h(async (req) =>
  cleanupTutorialSession(req.body?.session_id, req.user.id)));

r.post('/tutorial/complete', allow('repartidor', 'vendedor', 'cobrador', 'bodega'), h(async (req) => {
  await col('users').updateOne(
    { _id: req.user.id },
    { $set: { tutorial_pending: false, tutorial_completed_at: new Date() } },
  );
  return { ok: true };
}));

const DEFAULT_SETTINGS = {
  name: 'Nova Furniture',
  legalName: 'Nova Furniture S.A. de C.V.',
  address: 'Av. Niños Héroes #2021',
  city: 'Nuevo Laredo, Tamps.',
  branch_lat: null,
  branch_lng: null,
  phone: '867-104-81-42',
  lateInterest: '3% mensual sobre saldo vencido',
  creditTerms: 'El cliente puede liquidar anticipadamente sin penalización.',
  warranty: '12 meses contra defectos de fabricación en estructura y herrajes.',
  privacy: 'Sus datos se usan para la operacion, credito, entrega y garantia.',
  seller_max_discount_pct: 10,
  quote_valid_days: 15,
  brand_color: 'terracota',
  whatsapp_prefix: '52',
  ai_provider: 'auto',
  ai_model: '',
  ai_api_key: '',
};

const maskKey = (key) => (key ? '••••••••' + String(key).slice(-4) : '');

export const envProviders = () => ({
  groq: Boolean(process.env.GROQ_API_KEY),
  cohere: Boolean(process.env.COHERE_API_KEY),
  gemini: Boolean(process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY),
  openai: Boolean(process.env.OPENAI_API_KEY),
});

export const availableProviders = (stored = {}) => {
  const env = envProviders();
  if (stored.ai_api_key) env[stored.ai_provider || 'gemini'] = true;
  return Object.keys(env).filter((k) => env[k]);
};

export async function branchLocation() {
  const stored = out(await col('settings').findOne({ _id: 1 })) || {};
  const settings = { ...DEFAULT_SETTINGS, ...stored };
  const address = [settings.address, settings.city].filter(Boolean).join(', ');
  let coords = parseCoords({ lat: settings.branch_lat, lng: settings.branch_lng });
  if (!coords) {
    const found = await geocodeAddress(address);
    if (found) coords = { lat: found.lat, lng: found.lng };
  }
  return { lat: coords?.lat ?? null, lng: coords?.lng ?? null, address };
}

r.get('/settings', h(async () => {
  const stored = out(await col('settings').findOne({ _id: 1 })) || {};
  const branch = await branchLocation();
  const { rfc, regimen_fiscal, cp_expedicion, iva_pct, pac_provider, ...safeStored } = stored;
  return {
    ...DEFAULT_SETTINGS,
    ...safeStored,
    branch_lat: branch.lat,
    branch_lng: branch.lng,
    id: 1,
    ai_api_key: maskKey(stored?.ai_api_key),
    has_ai_api_key: Boolean(stored?.ai_api_key),
    ai_providers_available: availableProviders(stored),
  };
}));

r.put('/settings', allow(), h(async (req) => {
  const b = req.body || {};
  const stored = out(await col('settings').findOne({ _id: 1 })) || {};
  const next = {
    name: opt(b.name) || DEFAULT_SETTINGS.name,
    legalName: opt(b.legalName) || DEFAULT_SETTINGS.legalName,
    address: opt(b.address) || DEFAULT_SETTINGS.address,
    city: opt(b.city) || DEFAULT_SETTINGS.city,
    branch_lat: parseCoords({ lat: b.branch_lat, lng: b.branch_lng })?.lat ?? stored.branch_lat ?? null,
    branch_lng: parseCoords({ lat: b.branch_lat, lng: b.branch_lng })?.lng ?? stored.branch_lng ?? null,
    phone: opt(b.phone) || DEFAULT_SETTINGS.phone,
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
    ai_provider: ['auto', 'groq', 'cohere', 'gemini', 'openai'].includes(b.ai_provider)
      ? b.ai_provider
      : (stored.ai_provider || DEFAULT_SETTINGS.ai_provider),
    ai_model: opt(b.ai_model) || stored.ai_model || DEFAULT_SETTINGS.ai_model,
    ai_api_key: b.ai_api_key_clear
      ? ''
      : (b.ai_api_key && !b.ai_api_key.startsWith('••••')
          ? String(b.ai_api_key).trim()
          : stored.ai_api_key || ''),
    updated_at: new Date(),
  };
  await col('settings').updateOne({ _id: 1 }, {
    $set: next,
    $unset: { rfc: '', regimen_fiscal: '', cp_expedicion: '', iva_pct: '', pac_provider: '' },
  }, { upsert: true });
  return {
    id: 1,
    ...next,
    ai_api_key: maskKey(next.ai_api_key),
    has_ai_api_key: Boolean(next.ai_api_key),
    ai_providers_available: availableProviders(next),
  };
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
