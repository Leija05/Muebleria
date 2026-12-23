import { Router } from 'express';
import { col, find, out } from '../db.js';
import { allow, fail, h, num } from '../util.js';

const r = Router();

const SHAPES = [
  'sofa', 'sectional', 'loveseat', 'chaise', 'butaca', 'reclinable', 'ottomano',
  'mesa-centro', 'mesa-lateral', 'tv-mueble',
  'mesa-comedor', 'mesa', 'silla-comedor', 'banco', 'aparador', 'consola',
  'cama', 'cama-matrimonial', 'cama-individual', 'cama-litera', 'cama-nido',
  'comoda', 'tocador', 'ropero', 'ropero-corredizo', 'vestidor', 'zapatero',
  'escritorio', 'escritorio-esquina', 'escritorio-altura', 'silla-oficina',
  'estante', 'librero', 'repisa', 'cubiera', 'caja',
];
const CATEGORIES = ['sala', 'comedor', 'recamara', 'oficina', 'almacen', 'otro'];
const UPHOLSTERY = ['plain', 'tufted', 'channel', 'diamond'];
const LEGS = ['tapered', 'turned', 'block', 'metal', 'acrylic', 'sled'];
const ARMS = ['rolled', 'track', 'slope', 'english', 'none'];
const BACKS = ['tight', 'pillow', 'channel', 'camelback'];
const MATERIALS = ['madera', 'tela', 'piel', 'metal', 'vidrio', 'ceramica', 'mixto'];

const PROVIDER_DEFAULTS = {
  groq: {
    envKey: 'GROQ_API_KEY',
    textModel: 'llama-3.3-70b-versatile',
    visionModel: 'llama-3.2-90b-vision-preview',
    label: 'Groq',
  },
  cohere: {
    envKey: 'COHERE_API_KEY',
    textModel: 'command-a-03-2025',
    visionModel: 'command-a-vision-07-2025',
    label: 'Cohere',
  },
  gemini: {
    envKey: 'GOOGLE_API_KEY',
    textModel: 'gemini-2.5-flash',
    visionModel: 'gemini-2.5-flash',
    label: 'Google Gemini',
  },
  openai: {
    envKey: 'OPENAI_API_KEY',
    textModel: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    label: 'OpenAI',
  },
};
const PROVIDER_ORDER = ['groq', 'cohere', 'gemini', 'openai'];

async function providerCandidates() {
  const stored = out(await col('settings').findOne({ _id: 1 })) || {};
  const pref = stored.ai_provider || 'auto';
  const customProvider = ['groq', 'cohere', 'gemini', 'openai'].includes(pref)
    ? pref
    : (stored.ai_api_key ? 'gemini' : null);
  const customKey = stored.ai_api_key || process.env.AI_API_KEY || '';

  const build = (needsVision) => {
    const list = [];
    const tryAdd = (key, apiKey, useCustomModel = false) => {
      if (!apiKey || list.some((c) => c.provider === key)) return;
      const def = PROVIDER_DEFAULTS[key];
      const model = (useCustomModel && stored.ai_model)
        || (needsVision ? def.visionModel : def.textModel);
      list.push({ provider: key, apiKey, model, label: def.label });
    };
    const order = pref !== 'auto' && customProvider
      ? [customProvider, ...PROVIDER_ORDER.filter((k) => k !== customProvider)]
      : PROVIDER_ORDER;
    if (customKey) tryAdd(customProvider || 'gemini', customKey, true);
    for (const key of order) {
      tryAdd(key, process.env[PROVIDER_DEFAULTS[key].envKey]);
    }
    return list;
  };

  return { build, stored, pref };
}

function extractJson(raw) {
  if (typeof raw === 'object' && raw !== null) return raw;
  const s = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = s.search(/[\[{]/);
  if (start < 0) fail('La IA no devolvió un resultado válido');
  const open = s[start];
  const close = open === '{' ? '}' : ']';
  const end = s.lastIndexOf(close);
  if (end < start) fail('La IA no devolvió un resultado válido');
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    fail('No se pudo interpretar la respuesta de la IA');
  }
}

async function callSingleProvider(cfg, { prompt, imageDataUrl, json }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    let text;
    if (cfg.provider === 'gemini') {
      const parts = [{ text: prompt }];
      if (imageDataUrl) {
        const m = /^data:([^;]+);base64,(.+)$/s.exec(imageDataUrl);
        if (!m) fail('La imagen debe estar en formato base64 (data URL)');
        parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
      }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: json
            ? { temperature: 0.25, responseMimeType: 'application/json' }
            : { temperature: 0.6 },
        }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) fail(data?.error?.message || `Gemini (${res.status})`);
      text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    } else if (cfg.provider === 'cohere') {
      const content = [{ type: 'text', text: prompt }];
      if (imageDataUrl) {
        content.push({ type: 'image_url', image_url: imageDataUrl });
      }
      const res = await fetch('https://api.cohere.com/v2/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          messages: [{ role: 'user', content }],
          temperature: json ? 0.25 : 0.6,
        }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) fail(data?.message || `Cohere (${res.status})`);
      text = data?.message?.content?.map((c) => c.text || '').join('') || '';
    } else {
      const url = cfg.provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
      const content = [{ type: 'text', text: prompt }];
      if (imageDataUrl) {
        content.push({ type: 'image_url', image_url: { url: imageDataUrl } });
      }
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          messages: [{ role: 'user', content }],
          temperature: json ? 0.25 : 0.6,
          ...(json && cfg.provider === 'openai'
            ? { response_format: { type: 'json_object' } }
            : {}),
        }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) fail(data?.error?.message || `${cfg.label} (${res.status})`);
      text = data?.choices?.[0]?.message?.content || '';
    }
    if (!text) fail(`${cfg.label} no devolvió contenido`);
    return json ? extractJson(text) : text.trim();
  } finally {
    clearTimeout(timer);
  }
}

async function callAI({ prompt, imageDataUrl, json = false }) {
  const { build } = await providerCandidates();
  const candidates = build(Boolean(imageDataUrl));
  if (!candidates.length) {
    fail('Configura una llave de IA (.env o Configuración) antes de usar esta función');
  }
  const errors = [];
  for (const cfg of candidates) {
    try {
      const result = await callSingleProvider(cfg, { prompt, imageDataUrl, json });
      return { result, provider: cfg.provider, model: cfg.model };
    } catch (e) {
      errors.push(`${cfg.label}: ${e?.message || e}`);
      console.warn(`[IA] ${cfg.label} falló, probando siguiente:`, e?.message || e);
    }
  }
  fail(`Todas las IAs fallaron -> ${errors.join(' | ')}`);
}

const clamp = (v, lo, hi, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};
const hex = (v, fallback = '#c8b8a2') =>
  /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : fallback;

function normalizeSpec(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const shape = SHAPES.includes(d.shape_3d) ? d.shape_3d : 'sofa';
  const category = CATEGORIES.includes(d.category)
    ? d.category
    : (shape.includes('cama') || ['comoda', 'tocador', 'ropero', 'vestidor', 'zapatero'].includes(shape)
        ? 'recamara'
        : shape.includes('mesa') || ['silla-comedor', 'banco', 'aparador', 'consola'].includes(shape)
          ? 'comedor'
          : shape.includes('escritorio') || ['silla-oficina', 'estante', 'librero', 'repisa', 'cubiera'].includes(shape)
            ? 'oficina'
            : 'sala');
  const st = d.style && typeof d.style === 'object' ? d.style : {};
  const width_cm = Math.round(clamp(d.width_cm, 25, 400, 200));
  const height_cm = Math.round(clamp(d.height_cm, 20, 260, 85));
  const depth_cm = Math.round(clamp(d.depth_cm, 20, 250, 90));

  const rawParts = Array.isArray(d.parts) ? d.parts.slice(0, 48) : [];
  const parts = rawParts.map((p) => {
    const item = p && typeof p === 'object' ? p : {};
    const pos = Array.isArray(item.position) ? item.position : [0, 0, 0];
    const size = Array.isArray(item.size) ? item.size : [0.5, 0.4, 0.5];
    return {
      kind: ['box', 'cylinder', 'sphere'].includes(item.kind) ? item.kind : 'box',
      position: [
        clamp(pos[0], -2.2, 2.2, 0),
        clamp(pos[1], 0, 2.6, 0.2),
        clamp(pos[2], -1.5, 1.5, 0),
      ],
      size: [
        clamp(size[0], 0.01, 2.4, 0.4),
        clamp(size[1], 0.01, 2.6, 0.4),
        clamp(size[2], 0.01, 2.4, 0.4),
      ],
      rotation: Array.isArray(item.rotation)
        ? item.rotation.slice(0, 3).map((v) => clamp(v, -3.15, 3.15, 0))
        : [0, 0, 0],
      color_hex: hex(item.color_hex, hex(d.color_hex)),
      material: ['wood', 'fabric', 'leather', 'metal', 'glass', 'ceramic', 'plastic'].includes(item.material)
        ? item.material
        : 'fabric',
      label: typeof item.label === 'string' ? item.label.slice(0, 48) : '',
    };
  });

  return {
    shape_3d: shape,
    category,
    name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 90) : 'Mueble analizado',
    width_cm,
    height_cm,
    depth_cm,
    color_hex: hex(d.color_hex),
    material: MATERIALS.includes(d.material) ? d.material : 'tela',
    style: {
      upholsteryStyle: UPHOLSTERY.includes(st.upholsteryStyle) ? st.upholsteryStyle : 'plain',
      legStyle: LEGS.includes(st.legStyle) ? st.legStyle : 'tapered',
      armStyle: ARMS.includes(st.armStyle) ? st.armStyle : 'rolled',
      backStyle: BACKS.includes(st.backStyle) ? st.backStyle : 'tight',
    },
    confidence: clamp(d.confidence, 0, 1, 0.8),
    description: typeof d.description === 'string' ? d.description.slice(0, 600) : '',
    parts,
    notes: Array.isArray(d.notes) ? d.notes.filter((n) => typeof n === 'string').slice(0, 6) : [],
  };
}

const PHOTO_PROMPT = `Eres un diseñador industrial y experto en modelado 3D de muebles.
Analiza la fotografía del mueble y devuelve UNICAMENTE un objeto JSON válido (sin texto adicional) con esta estructura exacta:
{
  "shape_3d": "uno de: ${SHAPES.join(', ')}",
  "category": "uno de: ${CATEGORIES.join(', ')}",
  "name": "nombre comercial corto del mueble en español",
  "width_cm": número entero 25-400,
  "height_cm": número entero 20-260,
  "depth_cm": número entero 20-250,
  "color_hex": "#RRGGBB dominante",
  "material": "uno de: ${MATERIALS.join(', ')}",
  "style": {
    "upholsteryStyle": "uno de: ${UPHOLSTERY.join(', ')}",
    "legStyle": "uno de: ${LEGS.join(', ')}",
    "armStyle": "uno de: ${ARMS.join(', ')}",
    "backStyle": "uno de: ${BACKS.join(', ')}"
  },
  "confidence": número 0-1,
  "description": "descripción breve de 1-2 frases",
  "notes": ["detalles observables: patas, cojines, tapizado, acabados"],
  "parts": [
    { "kind": "box|cylinder|sphere", "label": "nombre de la pieza",
      "position": [x, y, z], "size": [ancho, alto, profundo],
      "rotation": [rx, ry, rz], "color_hex": "#RRGGBB", "material": "wood|fabric|leather|metal|glass|ceramic|plastic" }
  ]
}
REGLAS CRÍTICAS PARA "parts":
- Describe la geometría REAL y DETALLADA del mueble de la foto como ensamblaje de piezas primitives (base, respaldo, brazos, cojines individuales, patas, cajones, frentes, tiradores, reposapiés, etc.). Genera entre 8 y 32 piezas.
- Todas las medidas en METROS. El piso es y=0; el objeto debe quedar centrado en x=0, z=0.
- "position" es el CENTRO de cada pieza [x, y, z]; "size" es [ancho, alto, profundo] en metros.
- Usa el ancho/alto/fondo estimados para que el conjunto coincida con width_cm/height_cm/depth_cm.
- Las patas van desde y=0 hasta la altura de la base (por ejemplo size:[0.05,0.18,0.05], position:[x,0.09,z]).
- Los cojines y respaldos son "box" con color del tapizado; las patas/structure son "wood" o "metal".
- "rotation" en radianes, normalmente [0,0,0].
- No inventes piezas que no se ven en la foto; prioriza fidelidad visual.
Responde solo el JSON.`;

r.post('/ai/test', allow(), h(async () => {
  const { result, provider, model } = await callAI({ prompt: 'Responde únicamente: OK' });
  return { ok: true, provider, model, response: String(result).slice(0, 40) };
}));

r.post('/ai/analyze-photo', allow('vendedor', 'bodega', 'cobrador', 'repartidor'), h(async (req) => {
  const image = typeof req.body?.image_url === 'string' ? req.body.image_url.trim() : '';
  if (!image) fail('Envía la foto del mueble');
  if (!image.startsWith('data:image/')) {
    fail('La imagen debe enviarse como data URL (base64)');
  }
  if (image.length > 4_200_000) fail('La imagen es demasiado grande');
  const hint = typeof req.body?.name === 'string' && req.body.name.trim()
    ? `\nContexto adicional del usuario: "${req.body.name.trim().slice(0, 80)}".`
    : '';
  const { result, provider, model } = await callAI({ prompt: PHOTO_PROMPT + hint, imageDataUrl: image, json: true });
  return { ...normalizeSpec(result), provider, model };
}));

async function businessContext() {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.TZ_NEGOCIO || 'America/Matamoros',
  }).format(new Date());
  const [sales, products, deliveries] = await Promise.all([
    find('sales', {}, { sort: { created_at: -1 }, limit: 100 }),
    find('products', { active: true }, { limit: 200 }),
    find('deliveries', {}, { sort: { scheduled_date: -1 }, limit: 100 }),
  ]);
  const activeSales = sales.filter((s) => s.status === 'activa');
  const paidBySale = new Map();
  const payments = await find('payments', { voided: { $ne: true } }, { limit: 500 });
  for (const p of payments) {
    paidBySale.set(p.sale_id, (paidBySale.get(p.sale_id) || 0) + p.amount);
  }
  const receivable = activeSales.reduce((a, s) => a + Math.max(0, s.total - (paidBySale.get(s.id) || 0)), 0);
  const todaySales = sales.filter((s) => s.day === day);
  const lowStock = products.filter((p) => (p.stock || 0) - (p.min_stock || 0) <= p.min_stock);
  const openDeliveries = deliveries.filter((d) => ['programada', 'en_ruta'].includes(d.status));
  return {
    day,
    ventas_hoy: todaySales.length,
    total_ventas_hoy: todaySales.reduce((a, s) => a + s.total, 0),
    ventas_activas: activeSales.length,
    por_cobrar: Math.round(receivable * 100) / 100,
    productos: products.length,
    stock_bajo: lowStock.map((p) => ({ sku: p.sku, name: p.name, stock: p.stock, minimo: p.min_stock })).slice(0, 15),
    entregas_pendientes: openDeliveries.length,
  };
}

r.post('/ai/assistant', h(async (req) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 800) : '';
  if (!question) fail('Escribe una pregunta');
  const ctx = await businessContext();
  const prompt = `Eres el asistente inteligente de Nova Furniture, una mueblería.
Responde en español, de forma clara, breve y accionable (máximo 180 palabras), usando ÚNICAMENTE los datos reales siguientes. Si no hay datos para algo, dilo con honestidad y sugiere qué revisar.
Datos actuales (JSON):
${JSON.stringify(ctx)}
Pregunta del usuario: ${question}`;
  const { result, provider } = await callAI({ prompt });
  return { answer: result, provider, context: ctx };
}));

r.post('/ai/describe-product', allow('vendedor', 'bodega'), h(async (req) => {
  const b = req.body || {};
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 100) : '';
  if (!name) fail('Indica el nombre del producto');
  const prompt = `Eres copywriter de una mueblería premium en México.
Producto: ${name}
Categoría: ${b.category || 'muebles'} | Material: ${b.material || 'no especificado'} | Color: ${b.color || 'no especificado'}
Medidas (cm): ${b.width_cm || '?'} x ${b.height_cm || '?'} x ${b.depth_cm || '?'}
Precio contado: ${b.price_cash || '?'} | Precio crédito: ${b.price_credit || '?'}
Devuelve ÚNICAMENTE un JSON válido con:
{"title":"nombre comercial atractivo (máx 70 caracteres)","description":"descripción de venta de 2-3 frases resaltando beneficios","whatsapp":"mensaje listo para enviar por WhatsApp con emojis discretos, medidas y precios","features":["3 a 5 características cortas"],"tips":"1 consejo de colocación o cuidado"}
Todo en español de México, sin inventar características técnicas que no se mencionan.`;
  const { result: raw, provider } = await callAI({ prompt, json: true });
  const d = raw && typeof raw === 'object' ? raw : {};
  return {
    provider,
    title: String(d.title || name).slice(0, 90),
    description: String(d.description || '').slice(0, 500),
    whatsapp: String(d.whatsapp || '').slice(0, 1000),
    features: Array.isArray(d.features) ? d.features.filter((x) => typeof x === 'string').slice(0, 6) : [],
    tips: String(d.tips || '').slice(0, 300),
  };
}));

r.post('/ai/room-layout', allow('vendedor', 'bodega'), h(async (req) => {
  const width = num(req.body?.width_m ?? 4, 'ancho', { min: 2 });
  const depth = num(req.body?.depth_m ?? 4, 'fondo', { min: 2 });
  const products = await find('products', { active: true }, { limit: 80 });
  const catalog = products
    .filter((p) => (p.stock || 0) > 0)
    .map((p) => ({
      product_id: p.id,
      name: p.name,
      category: p.category,
      shape_3d: p.shape_3d,
      w: (p.width_cm || 100) / 100,
      d: (p.depth_cm || 80) / 100,
    }));
  if (!catalog.length) fail('No hay productos con stock para sugerir una distribución');
  const prompt = `Eres un interiorista. Propón una distribución armónica de muebles para una sala de ${width}m de ancho (eje X) por ${depth}m de fondo (eje Z).
Catálogo disponible (JSON): ${JSON.stringify(catalog.slice(0, 40))}
Elige entre 2 y 6 productos sin repetir y devuelve ÚNICAMENTE un JSON válido:
{"explanation":"breve explicación del diseño en español",
 "items":[{"product_id":número,"x":número,"z":número,"rotationDeg":0|90|180|270}]}
Coordenadas: el centro de la sala es (0,0); x va de ${(-width / 2).toFixed(2)} a ${(width / 2).toFixed(2)} y z de ${(-depth / 2).toFixed(2)} a ${(depth / 2).toFixed(2)}.
Evita que los muebles se salgan de la sala o se traslapen. Deja un pasillo libre.`;
  const { result: raw, provider } = await callAI({ prompt, json: true });
  const items = Array.isArray(raw?.items)
    ? raw.items
        .filter((i) => catalog.some((c) => c.product_id === Number(i?.product_id)))
        .slice(0, 6)
        .map((i) => ({
          product_id: Number(i.product_id),
          x: clamp(i.x, -width / 2, width / 2, 0),
          z: clamp(i.z, -depth / 2, depth / 2, 0),
          rotationDeg: [0, 90, 180, 270].includes(Number(i.rotationDeg)) ? Number(i.rotationDeg) : 0,
        }))
    : [];
  return {
    provider,
    explanation: String(raw?.explanation || '').slice(0, 400),
    items,
  };
}));

export default r;
