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

async function callSingleProvider(cfg, { prompt, imageDataUrl, imageDataUrls = [], json }) {
  const images = imageDataUrls.length ? imageDataUrls : (imageDataUrl ? [imageDataUrl] : []);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    let text;
    if (cfg.provider === 'gemini') {
      const parts = [{ text: prompt }];
      for (const image of images) {
        const m = /^data:([^;]+);base64,(.+)$/s.exec(image);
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
            ? { temperature: 0.1, responseMimeType: 'application/json' }
            : { temperature: 0.6 },
        }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) fail(data?.error?.message || `Gemini (${res.status})`);
      text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    } else if (cfg.provider === 'cohere') {
      const content = [{ type: 'text', text: prompt }];
      for (const image of images) {
        content.push({ type: 'image_url', image_url: image });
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
          temperature: json ? 0.1 : 0.6,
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
      for (const image of images) {
        content.push({ type: 'image_url', image_url: { url: image } });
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
          temperature: json ? 0.1 : 0.6,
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

async function callAI({ prompt, imageDataUrl, imageDataUrls = [], json = false }) {
  const { build } = await providerCandidates();
  const candidates = build(Boolean(imageDataUrl || imageDataUrls.length));
  if (!candidates.length) {
    fail('Configura una llave de IA (.env o Configuración) antes de usar esta función');
  }
  const errors = [];
  for (const cfg of candidates) {
    try {
      const result = await callSingleProvider(cfg, { prompt, imageDataUrl, imageDataUrls, json });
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

function inferBool(val, txt, positiveKeys, negativeKeys) {
  if (typeof val === 'boolean') return val;
  if (negativeKeys.some((k) => txt.includes(k))) return false;
  if (positiveKeys.some((k) => txt.includes(k))) return true;
  return null;
}

function featureNum(vf, key, lo, hi, fallback) {
  const n = Number(vf?.[key]);
  return Number.isFinite(n) ? clamp(n, lo, hi, fallback) : fallback;
}
function featureInt(vf, key, lo, hi, fallback) {
  return Math.round(featureNum(vf, key, lo, hi, fallback));
}

function buildAccuratePartsFromFeatures(spec) {
  const { shape_3d: shape, width_cm, height_cm, depth_cm, color_hex: mainHex, style = {}, visual_features: vf = {}, notes = [], description = '' } = spec;
  const w = width_cm / 100;
  const h = height_cm / 100;
  const d = depth_cm / 100;
  const txt = `${spec.name} ${description} ${notes.join(' ')}`.toLowerCase();

  const frameHex = hex(vf.frame_color_hex, mainHex);
  const legHex = hex(vf.leg_color_hex, '#241e1b');
  const secHex = hex(vf.secondary_color_hex, shape.startsWith('cama') ? '#f6f4f0' : mainHex);
  const accentHex = hex(vf.accent_color_hex, '#80766c');
  const handleHex = hex(vf.handle_color_hex, '#c9a26a');
  const hasLegs = inferBool(vf.has_legs, txt, ['con patas', 'patas visibles'], ['sin patas', 'a ras de piso']) ?? true;
  const legH = hasLegs ? clamp(featureNum(vf, 'leg_height_cm', 0, 40, shape.startsWith('cama') ? 15 : 14) / 100, 0.02, 0.4, 0.14) : 0;
  const legStyle = style.legStyle === 'metal' || vf.leg_shape === 'metal' || vf.leg_shape === 'sled' ? 'metal' : 'wood';
  const isWoodShape = ['mesa', 'mesa-comedor', 'mesa-centro', 'mesa-lateral', 'mesa-auxiliar', 'tv-mueble', 'escritorio', 'escritorio-esquina', 'escritorio-altura', 'estante', 'librero', 'repisa', 'cubiera', 'ropero', 'ropero-corredizo', 'comoda', 'tocador', 'vestidor', 'zapatero', 'aparador', 'consola', 'banco', 'silla-comedor'].includes(shape);
  const bodyMat = isWoodShape ? 'wood' : spec.material === 'piel' ? 'leather' : spec.material === 'madera' ? 'wood' : 'fabric';
  const tuftPattern = String(vf.tuft_pattern || (style.upholsteryStyle === 'tufted' ? 'square' : style.upholsteryStyle === 'channel' ? 'channel' : 'none'));
  const hasTuft = ['tufted', 'square', 'diamond', 'channel'].includes(tuftPattern) || txt.includes('capiton');
  const pillowHexes = Array.isArray(vf.pillow_colors_hex) ? vf.pillow_colors_hex.map((c) => hex(c, accentHex)).slice(0, 6) : [];

  const parts = [];
  const push = (kind, label, pos, size, color, material = bodyMat, rotation = [0, 0, 0]) => {
    parts.push({
      kind,
      label,
      position: pos.map((n) => Number(n.toFixed(3))),
      size: size.map((n) => Number(Math.max(0.012, n).toFixed(3))),
      rotation,
      color_hex: color,
      material,
    });
  };
  const addLegs = (lx, lz, thickness = 0.06, topY = legH) => {
    if (!hasLegs || legH <= 0.005) return;
    const kind = legStyle === 'metal' || vf.leg_shape === 'tapered' ? 'cylinder' : 'box';
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      push(kind, 'Pata', [px, legH / 2, pz], [thickness, legH, thickness], legHex, legStyle);
    }
  };
  const addHandles = (positions, y, z, vertical = true) => {
    for (let i = 0; i < positions.length; i++) {
      push('cylinder', `Jaladera ${i + 1}`, [positions[i], y, z],
        vertical ? [0.018, 0.16, 0.018] : [0.16, 0.018, 0.018], handleHex, 'metal');
    }
  };
  const addTuftPanels = (centerX, bottomY, topY, frontZ, panelW, mat, color = frameHex) => {
    if (!hasTuft || panelW < 0.35 || topY - bottomY < 0.2) return;
    const isChannel = tuftPattern === 'channel';
    const cols = isChannel ? featureInt(vf, 'tuft_cols', 4, 12, 7) : Math.round(clamp(style.tuftCols, 3, 7, 5));
    const rows = isChannel ? 1 : Math.round(clamp(style.tuftRows, 2, 5, 4));
    const usableW = panelW - 0.09;
    const usableH = Math.max(0.2, topY - bottomY - 0.06);
    const cw = usableW / cols;
    const ch = usableH / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const offsetX = tuftPattern === 'diamond' && r % 2 ? cw * 0.5 : 0;
        const x = centerX - usableW / 2 + cw * (c + 0.5) + offsetX;
        if (Math.abs(x - centerX) > usableW / 2 + 0.01) continue;
        push('box', `Capitoneado ${r + 1}-${c + 1}`,
          [x, bottomY + 0.03 + ch * (r + 0.5), frontZ],
          [cw * (isChannel ? 0.86 : 0.84), ch * 0.86, 0.03], color, mat);
      }
    }
  };

  if (shape.startsWith('cama')) {
    const baseH = 0.2;
    const matH = 0.24;
    const headT = 0.11;
    const headH = h * clamp(featureNum(vf, 'headboard_height_ratio', 0.35, 1, 0.85), 0.35, 1, 0.85);
    const hasFootboard = inferBool(vf.has_footboard, txt, ['piecera'], ['sin piecera', 'plataforma']) ?? false;
    const hasBedding = inferBool(vf.has_bedding, txt, ['colch', 'sábana', 'edred'], ['solo armazón', 'sin colchón']) ?? true;
    const hasThrow = inferBool(vf.has_throw_blanket, txt, ['manta', 'cobija', 'pie de cama', 'colcha'], ['sin manta']) ?? true;
    const throwSide = ['left', 'right', 'center'].includes(vf.throw_side) ? vf.throw_side : 'center';
    const pillowCount = featureInt(vf, 'pillow_count', 0, 6, hasBedding ? 4 : 0);
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;

    addLegs(lx, lz, 0.068);
    push('box', 'Base tapizada', [0, legH + baseH / 2, headT / 2], [w, baseH, d - headT], frameHex, bodyMat);
    push('box', 'Cabecera tapizada', [0, headH / 2, -d / 2 + headT / 2], [w, headH, headT], frameHex, bodyMat);
    addTuftPanels(0, legH + baseH + matH * 0.45, headH - 0.04, -d / 2 + headT + 0.016, w, bodyMat);

    if (hasFootboard) {
      push('box', 'Piecera', [0, legH + baseH + 0.16, d / 2 - 0.04], [w, 0.32, 0.07], frameHex, bodyMat);
    }
    if (shape === 'cama-litera') {
      const upperY = legH + baseH + h * 0.52;
      push('box', 'Colchón litera superior', [0, upperY, headT / 2], [w - 0.06, matH * 0.75, d - headT - 0.06], secHex, 'fabric');
      push('box', 'Baranda seguridad', [0, upperY + 0.22, d / 2 - 0.06], [w, 0.2, 0.04], frameHex, bodyMat);
      for (const px of [-lx, lx]) {
        push('box', 'Poste litera', [px, h / 2, -d / 2 + 0.06], [0.07, h, 0.07], legHex, legStyle);
      }
    }
    if (hasBedding) {
      const matY = legH + baseH + matH / 2;
      push('box', 'Colchón', [0, matY, headT / 2], [w - 0.04, matH, d - headT - 0.05], secHex, 'fabric');
      push('box', 'Edredón superior', [0, matY + matH * 0.28, d * 0.12], [w + 0.01, matH * 0.52, (d - headT) * 0.62], '#f2efe9', 'fabric');
      if (hasThrow) {
        const throwX = throwSide === 'left' ? -w * 0.2 : throwSide === 'right' ? w * 0.2 : w * 0.04;
        push('box', 'Manta pie de cama', [throwX, matY + matH * 0.58, d * 0.26], [w * 0.78, 0.048, (d - headT) * 0.25], accentHex, 'fabric');
        push('box', 'Manta caída lateral', [throwX + (throwSide === 'left' ? -w * 0.36 : w * 0.36), matY + 0.05, d * 0.26], [0.036, matH * 0.68, (d - headT) * 0.24], accentHex, 'fabric');
      }
    }
    if (pillowCount > 0) {
      const pTopY = legH + baseH + matH + 0.085;
      const pBack = -d / 2 + headT + 0.14;
      const backCount = Math.min(3, pillowCount);
      const pillowW = Math.min(0.56, (w - 0.18) / backCount - 0.025);
      for (let i = 0; i < backCount; i++) {
        const x = -((backCount - 1) * (pillowW + 0.025)) / 2 + i * (pillowW + 0.025);
        push('box', `Almohada cabecera ${i + 1}`, [x, pTopY + 0.03, pBack],
          [pillowW, 0.22, 0.14], pillowHexes[i] || secHex, 'fabric', [-0.18, 0, 0]);
      }
      for (let i = 3; i < pillowCount; i++) {
        const x = (i % 2 === 1 ? -1 : 1) * (pillowCount > 4 ? 0.22 : 0.02);
        push('box', `Cojín decorativo ${i - 2}`, [x, pTopY - 0.015, pBack + 0.17],
          [Math.min(0.34, pillowW * 0.72), 0.16, 0.12], pillowHexes[i] || accentHex, 'fabric', [-0.1, x < 0 ? 0.12 : -0.12, 0]);
      }
    }
    return parts;
  }

  if (['sofa', 'sectional', 'loveseat', 'chaise', 'butaca', 'reclinable', 'ottomano', 'mesa-centro', 'mesa-lateral', 'tv-mueble'].includes(shape)) {
    if (shape === 'ottomano') {
      addLegs(w / 2 - 0.08, d / 2 - 0.08, 0.05);
      push('box', 'Base ottomano', [0, legH + (h - legH) / 2, 0], [w, h - legH, d], frameHex, bodyMat);
      addTuftPanels(0, legH + 0.04, h - 0.03, d / 2 + 0.005, w, bodyMat);
      return parts;
    }
    if (shape === 'mesa-centro' || shape === 'mesa-lateral' || shape === 'tv-mueble') {
      const topT = 0.045;
      push('box', 'Cubierta', [0, h - topT / 2, 0], [w, topT, d], frameHex, 'wood');
      if (shape === 'tv-mueble') {
        const doorCount = featureInt(vf, 'door_count', 1, 4, 2);
        const baseLeg = hasLegs ? legH : 0;
        const bodyH = h - topT - baseLeg;
        push('box', 'Cuerpo tv-mueble', [0, baseLeg + bodyH / 2, 0], [w - 0.04, bodyH, d - 0.04], frameHex, 'wood');
        for (let i = 0; i < doorCount; i++) {
          const dx = -w / 2 + (w / doorCount) * (i + 0.5);
          push('box', `Puerta ${i + 1}`, [dx, baseLeg + bodyH / 2, d / 2 + 0.005], [w / doorCount - 0.03, bodyH - 0.06, 0.018], accentHex, 'wood');
        }
        addHandles([0], baseLeg + bodyH / 2, d / 2 + 0.02, false);
      } else {
        push('box', 'Faldón', [0, h - topT - 0.03, 0], [w - 0.12, 0.06, d - 0.12], legHex, legStyle);
      }
      addLegs(w / 2 - 0.09, d / 2 - 0.09, 0.055);
      return parts;
    }

    const isSingle = ['butaca', 'reclinable'].includes(shape) || w < 1.1;
    const explicitlyArmless = vf.has_armrests === false && /sin brazos|sin apoyabrazos|sin descansabrazos|armless/.test(txt);
    // Vision models sometimes miss the side arms on dark sofas. Keep the common
    // sofa silhouette unless the photos/description clearly show an armless design.
    const armW = explicitlyArmless ? 0 : Math.min(0.24, w * (isSingle ? 0.16 : 0.11));
    const seatH = clamp(featureNum(vf, 'seat_height_cm', 32, 55, 43) / 100, 0.3, 0.55, 0.43) - legH;
    const backH = Math.max(0.32, h - legH - seatH * 0.5);
    const backD = Math.min(0.24, d * 0.25);
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;
    addLegs(lx, lz, 0.055);
    push('box', 'Bastidor base', [0, legH + 0.045, 0], [w - 0.02, 0.09, d - 0.02], legHex, legStyle);
    const innerW = w - armW * 2;
    const count = isSingle ? 1 : featureInt(vf, 'cushion_count', 1, 5, w > 1.9 ? 3 : 2);
    const cw = innerW / count - 0.032;
    for (let i = 0; i < count; i++) {
      const cx = -innerW / 2 + (innerW / count) * (i + 0.5);
      push('box', `Cojín asiento ${i + 1}`, [cx, legH + 0.09 + seatH / 2, backD / 2 + 0.01], [cw, seatH, d - backD - 0.04], secHex, bodyMat);
      push('box', `Cojín respaldo ${i + 1}`, [cx, legH + 0.12 + seatH + backH * 0.26, -d / 2 + backD + 0.03], [cw, backH * 0.7, backD * 0.68], frameHex, bodyMat, [-0.09, 0, 0]);
    }
    push('box', 'Respaldo', [0, legH + 0.09 + backH / 2, -d / 2 + backD / 2], [innerW + 0.02, backH, backD], frameHex, bodyMat);
    addTuftPanels(0, legH + 0.09 + seatH + 0.05, h - 0.04, -d / 2 + backD + 0.04, innerW, bodyMat);
    if (armW > 0) {
      const armH = Math.min(h * 0.72, legH + seatH + 0.26);
      push('box', 'Brazo izq', [-w / 2 + armW / 2, legH + (armH - legH) / 2, 0], [armW, armH - legH, d], frameHex, bodyMat);
      push('box', 'Brazo der', [w / 2 - armW / 2, legH + (armH - legH) / 2, 0], [armW, armH - legH, d], frameHex, bodyMat);
    }
    if (['sectional', 'chaise'].includes(shape)) {
      const side = vf.chaise_side === 'left' ? -1 : 1;
      push('box', 'Chaise extensible', [side * (w / 2 - 0.38), legH + 0.09 + seatH / 2, d * 0.7], [0.76, seatH, d * 0.6], secHex, bodyMat);
    }
    if (shape === 'reclinable') {
      push('box', 'Reposapiés abatible', [0, legH + 0.09 + seatH / 2, d / 2 + 0.14], [w * 0.68, seatH * 0.8, 0.34], secHex, bodyMat, [0.18, 0, 0]);
    }
    const pillowCount = featureInt(vf, 'pillow_count', 0, 4, isSingle ? 0 : 2);
    for (let i = 0; i < pillowCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const pColor = pillowHexes[i] || (i % 2 === 0 ? accentHex : '#ede4d5');
      push('box', `Cojín decorativo ${i + 1}`,
        [side * (innerW / 2 - 0.2), legH + seatH + 0.22, -d / 2 + backD + 0.18],
        [0.28, 0.26, 0.1], pColor, 'fabric', [-0.15, side * 0.25, 0]);
    }
    return parts;
  }

  if (['mesa', 'mesa-comedor', 'banco', 'consola', 'escritorio', 'escritorio-esquina', 'escritorio-altura'].includes(shape)) {
    const topT = shape === 'mesa-comedor' ? 0.06 : 0.05;
    push('box', 'Cubierta', [0, h - topT / 2, 0], [w, topT, d], frameHex, 'wood');
    push('box', 'Faldón', [0, h - topT - 0.028, 0], [w - 0.14, 0.055, d - 0.14], legHex, legStyle);
    const lx = w / 2 - 0.1;
    const lz = d / 2 - 0.1;
    addLegs(lx, lz, 0.068, h - topT);
    const drawers = featureInt(vf, 'drawer_count', 0, 4, shape.startsWith('escritorio') ? 3 : 0);
    if (drawers > 0) {
      const pedW = Math.min(0.42, w * 0.3);
      const pedX = w / 2 - pedW / 2 - 0.04;
      const pedH = h - topT - 0.09;
      push('box', 'Cajonera', [pedX, 0.06 + pedH / 2, 0], [pedW, pedH, d - 0.1], accentHex, 'wood');
      const dh = pedH / drawers;
      const handles = [];
      for (let i = 0; i < drawers; i++) {
        const dy = 0.06 + dh * (i + 0.5);
        push('box', `Frente cajón ${i + 1}`, [pedX, dy, d / 2 - 0.04], [pedW - 0.04, dh - 0.02, 0.018], frameHex, 'wood');
        handles.push(pedX);
      }
      addHandles(handles, 0.06 + pedH / 2, d / 2 - 0.018, false);
    }
    if (shape === 'escritorio-altura') {
      push('box', 'Repisa superior', [0, h - 0.02, -d / 2 + 0.14], [w - 0.1, 0.03, 0.28], frameHex, 'wood');
      for (const px of [-w / 2 + 0.09, w / 2 - 0.09]) {
        push('box', 'Soporte altura', [px, h / 2, -d / 2 + 0.09], [0.04, h, 0.04], legHex, legStyle);
      }
    }
    return parts;
  }

  if (['ropero', 'ropero-corredizo', 'comoda', 'tocador', 'vestidor', 'zapatero', 'aparador', 'cubiera'].includes(shape)) {
    const baseLeg = hasLegs ? Math.min(0.14, legH) : 0;
    const bodyH = h - baseLeg;
    push('box', 'Cuerpo principal', [0, baseLeg + bodyH / 2, 0], [w, bodyH, d], frameHex, bodyMat);
    push('box', 'Cornisa superior', [0, h - 0.025, 0], [w + 0.02, 0.05, d + 0.02], frameHex, bodyMat);
    addLegs(w / 2 - 0.07, d / 2 - 0.07, 0.055);
    const isDrawerUnit = ['comoda', 'tocador', 'zapatero', 'cubiera'].includes(shape);
    const doors = isDrawerUnit ? 0 : featureInt(vf, 'door_count', 0, 6, shape === 'ropero' ? 2 : 3);
    const drawers = isDrawerUnit ? featureInt(vf, 'drawer_count', 1, 6, shape === 'comoda' ? 4 : 2) : featureInt(vf, 'drawer_count', 0, 4, 0);
    const handlePositions = [];
    for (let i = 0; i < doors; i++) {
      const dx = -w / 2 + (w / doors) * (i + 0.5);
      push('box', `Puerta ${i + 1}`, [dx, baseLeg + bodyH / 2, d / 2 + 0.01], [w / doors - 0.025, bodyH - 0.09, 0.02], accentHex, bodyMat);
      handlePositions.push(dx + (i % 2 === 0 ? w / doors * 0.34 : -w / doors * 0.34));
    }
    if (handles.length) addHandles(handlePositions, baseLeg + bodyH * 0.52, d / 2 + 0.028);
    if (drawers > 0) {
      const drawerZoneH = isDrawerUnit ? bodyH - 0.06 : Math.min(0.38, bodyH * 0.25);
      const dh = drawerZoneH / drawers;
      const cols = isDrawerUnit && w > 1.1 ? 2 : 1;
      const dw = w / cols - 0.04;
      for (let r = 0; r < drawers; r++) {
        for (let c = 0; c < cols; c++) {
          const dy = baseLeg + dh * (r + 0.5) + (isDrawerUnit ? 0.03 : bodyH - drawerZoneH + 0.02);
          const dx = -w / 2 + (w / cols) * (c + 0.5);
          push('box', `Frente cajón ${r + 1}-${c + 1}`, [dx, dy, d / 2 + 0.012], [dw, dh - 0.018, 0.02], accentHex, bodyMat);
          if (c === 0 || cols === 1) handlePositions.push(dx);
        }
      }
      addHandles(handlePositions.slice(0, drawers), baseLeg + (isDrawerUnit ? drawerZoneH / 2 : bodyH - drawerZoneH / 2), d / 2 + 0.032, false);
    }
    return parts;
  }

  if (['estante', 'librero', 'repisa'].includes(shape)) {
    const shelves = featureInt(vf, 'shelf_count', 2, 8, 5);
    const lx = w / 2 - 0.025;
    const lz = d / 2 - 0.025;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      push('box', 'Poste', [px, h / 2, pz], [0.038, h, 0.038], legHex, legStyle);
    }
    push('box', 'Panel trasero', [0, h / 2, -d / 2 + 0.012], [w - 0.04, h - 0.04, 0.016], accentHex, bodyMat);
    for (let i = 0; i < shelves; i++) {
      const y = 0.08 + (i * (h - 0.14)) / Math.max(1, shelves - 1);
      push('box', `Repisa ${i + 1}`, [0, y, 0], [w - 0.02, 0.036, d - 0.02], frameHex, bodyMat);
    }
    return parts;
  }

  if (shape.startsWith('silla') || shape === 'banco') {
    const seatH = clamp(featureNum(vf, 'seat_height_cm', 35, 60, 45) / 100, 0.35, 0.6, 0.45);
    const lx = w / 2 - 0.06;
    const lz = d / 2 - 0.06;
    addLegs(lx, lz, 0.046, seatH);
    push('box', 'Asiento', [0, seatH + 0.04, 0.02], [w * 0.86, 0.08, d * 0.84], secHex, bodyMat);
    if (shape !== 'banco' && h > seatH + 0.15) {
      push('box', 'Respaldo', [0, seatH + (h - seatH) / 2, -d / 2 + 0.08], [w * 0.84, h - seatH, 0.07], frameHex, bodyMat, [-0.08, 0, 0]);
    }
    if (vf.has_armrests === true) {
      for (const side of [-1, 1]) {
        push('box', side < 0 ? 'Brazo izq' : 'Brazo der', [side * (w / 2 - 0.045), seatH + 0.16, 0.02], [0.05, 0.06, d * 0.72], legHex, legStyle);
        push('box', 'Soporte brazo', [side * (w / 2 - 0.045), seatH + 0.08, d * 0.24], [0.04, 0.16, 0.04], legHex, legStyle);
      }
    }
    return parts;
  }

  return null;
}

function sanitizeFeatures(vf) {
  const out = {};
  if (!vf || typeof vf !== 'object' || Array.isArray(vf)) return out;
  for (const [key, value] of Object.entries(vf).slice(0, 48)) {
    if (['string', 'number', 'boolean'].includes(typeof value)) out[key] = value;
    else if (Array.isArray(value)) out[key] = value.filter((x) => typeof x === 'string' || typeof x === 'number').slice(0, 8);
  }
  return out;
}

/** Verifica que las piezas provistas por la IA respeten el tamaño declarado y estén apoyadas en y=0. */
function partsAreAligned(parts, w, h, d, minimumParts = 10) {
  if (parts.length < minimumParts) return false;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of parts) {
    const [px, py, pz] = p.position;
    const [sx, sy, sz] = p.size;
    minX = Math.min(minX, px - sx / 2); maxX = Math.max(maxX, px + sx / 2);
    minY = Math.min(minY, py - sy / 2); maxY = Math.max(maxY, py + sy / 2);
    minZ = Math.min(minZ, pz - sz / 2); maxZ = Math.max(maxZ, pz + sz / 2);
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const spanZ = maxZ - minZ;
  const okSpan = (span, target) => span / target >= 0.7 && span / target <= 1.3;
  return okSpan(spanX, w) && okSpan(spanY, h) && okSpan(spanZ, d) &&
    Math.abs((minX + maxX) / 2) < w * 0.25 &&
    Math.abs((minZ + maxZ) / 2) < d * 0.25 &&
    minY > -0.08 && minY < 0.12;
}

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
  const vf = d.visual_features && typeof d.visual_features === 'object' ? d.visual_features : {};
  const width_cm = Math.round(clamp(d.width_cm, 25, 400, 200));
  const height_cm = Math.round(clamp(d.height_cm, 20, 260, 85));
  const depth_cm = Math.round(clamp(d.depth_cm, 20, 250, 90));

  const rawParts = Array.isArray(d.parts) ? d.parts.slice(0, 80) : [];
  let parts = rawParts.map((p) => {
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

  const normalized = {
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
      ...(st.tuftCols ? { tuftCols: Math.round(clamp(st.tuftCols, 2, 8, 5)) } : {}),
      ...(st.tuftRows ? { tuftRows: Math.round(clamp(st.tuftRows, 1, 6, 4)) } : {}),
    },
    visual_features: sanitizeFeatures(vf),
    confidence: clamp(d.confidence, 0, 1, 0.8),
    description: typeof d.description === 'string' ? d.description.slice(0, 600) : '',
    parts,
    notes: Array.isArray(d.notes) ? d.notes.filter((n) => typeof n === 'string').slice(0, 6) : [],
  };

  // Conserva las piezas observadas por la IA cuando son fieles a las dimensiones;
  // si son escasas o están desalineadas, ensambla geometría canónica desde los rasgos visuales.
  const canonical = buildAccuratePartsFromFeatures(normalized);
  // Use the same deterministic part builder for every response. Keeping arbitrary
  // per-call LLM coordinates caused the same photos to produce different furniture.
  if (canonical?.length) {
    parts = canonical;
    normalized.parts = parts;
  }

  return normalized;
}

const PHOTO_PROMPT = `Eres un diseñador industrial experto en reconstrucción 3D fotogramétrica de muebles.
Tu objetivo es que el modelo 3D se parezca LO MÁS POSIBLE a la fotografía: silueta, proporciones, cantidad de piezas, colores y acabados.
Las imágenes adjuntas muestran el mismo mueble desde diferentes ángulos. Compara sus vistas para separar frente, costados, respaldo y profundidad; no interpretes cada foto como un mueble distinto. Devuelve rasgos visuales estables y colores aproximados a la tela/madera observada; usa una confianza moderada cuando haya zonas ocultas.
Ignora paredes, cortinas, cuadros, lámparas, pisos y alfombras del fondo. NO inventes, NO agregues ni omitas elementos que no se vean claramente en la foto.
En sofás, identifica explícitamente los dos brazos laterales, cada cojín de asiento y cada cojín de respaldo. Un objeto sobre la mesa de la habitación no forma parte del sofá; agrega una consola o portavasos solo si está unido al mueble y aparece también en otra vista.
Devuelve UNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "shape_3d": "uno de: ${SHAPES.join(', ')}",
  "category": "uno de: ${CATEGORIES.join(', ')}",
  "name": "nombre comercial corto del mueble en español",
  "width_cm": número entero 25-400 (ancho frontal izquierdo-a-derecho estimado a escala real),
  "height_cm": número entero 20-260 (alto total desde el suelo hasta el punto más alto),
  "depth_cm": número entero 20-250 (fondo real; en camas es el largo de cabecera a pies),
  "color_hex": "#RRGGBB dominante de la estructura/tapiz principal",
  "material": "uno de: ${MATERIALS.join(', ')}",
  "style": {
    "upholsteryStyle": "uno de: ${UPHOLSTERY.join(', ')} ('tufted'=cuadros, 'channel'=franjas verticales, 'diamond'=rombos, 'plain'=liso)",
    "legStyle": "uno de: ${LEGS.join(', ')}",
    "armStyle": "uno de: ${ARMS.join(', ')}",
    "backStyle": "uno de: ${BACKS.join(', ')}",
    "tuftCols": número entero 2-8,
    "tuftRows": número entero 1-6
  },
  "visual_features": {
    "silhouette": "rectangular|L-shape|curva|redondeada|escalonada",
    "frame_color_hex": "#RRGGBB exacto de cabecera/base/armazón/tapiz principal",
    "secondary_color_hex": "#RRGGBB exacto de colchón/sábanas o asientos",
    "accent_color_hex": "#RRGGBB exacto de manta o cojines decorativos",
    "leg_color_hex": "#RRGGBB exacto de las patas",
    "handle_color_hex": "#RRGGBB exacto de jaladeras",
    "has_legs": boolean (false si el mueble llega al piso sin patas visibles),
    "leg_height_cm": número entero 0-40 (altura visible de las patas desde el suelo),
    "leg_shape": "block|tapered|turned|metal|sled|none",
    "has_footboard": boolean (true SOLO si hay piecera elevada al frente de la cama; false si el frente es plataforma baja o no se ve piecera),
    "has_bedding": boolean (true si se ve colchón/sábanas/edredón),
    "has_throw_blanket": boolean (true SOLO si se ve manta/cobija doblada sobre la cama),
    "throw_side": "left|right|center|none",
    "pillow_count": número entero 0-6 (cantidad EXACTA visible),
  "pillow_colors_hex": ["#RRGGBB de cada almohada o cojín visible, de izquierda a derecha; decorativos al final"],
    "cushion_count": número entero 1-5 (cojines de asiento visibles),
    "seat_height_cm": número entero 30-60,
    "headboard_height_ratio": número 0.35-1 (altura de la cabecera respecto al alto total),
    "upholstery_pattern": "none|square|diamond|channel",
    "tuft_cols": número entero 2-8,
    "tuft_rows": número entero 1-6,
    "has_armrests": boolean,
    "door_count": número entero 0-6,
    "drawer_count": número entero 0-6,
    "shelf_count": número entero 0-8,
    "chaise_side": "left|right|none"
  },
  "confidence": número 0-1,
  "description": "descripción precisa de 1-2 frases de lo que se observa en la foto",
  "notes": ["detalles observables exactos: número de cojines, patas, altura al piso, cuadros, almohadas, manta, asimetrías"],
  "parts": [
    { "kind": "box|cylinder|sphere", "label": "nombre descriptivo de la pieza",
      "position": [x, y, z], "size": [ancho, alto, profundo],
      "rotation": [rx, ry, rz], "color_hex": "#RRGGBB", "material": "wood|fabric|leather|metal|glass|ceramic|plastic" }
  ]
}
REGLAS CRÍTICAS DE FIDELIDAD:
- Coordenadas en METROS: width_cm/100, height_cm/100, depth_cm/100. Eje X = ancho (-w/2..+w/2), Eje Y = altura desde el piso (y=0 abajo, y=h arriba), Eje Z = fondo (+Z al frente, -Z al respaldo/cabecera).
- La cabecera/respaldo SIEMPRE va en -Z y el frente abierto mira hacia +Z. Todas las piezas deben quedar dentro de esos límites y apoyarse en y=0 (sin piezas flotando ni hundidas).
- Observa con atención la silueta REAL: si es cama sin piecera al frente => "has_footboard": false. Si no hay manta => "has_throw_blanket": false. Si no hay almohadas => "pillow_count": 0. Si no se ven patas => "has_legs": false, "leg_height_cm": 0.
- Divide el mueble en piezas diferenciadas que sí sean visibles (armazón, patas, brazos, respaldo, cada cojín, cabecera, colchón, edredón, cada almohada, manta, puertas, cajones, jaladeras, repisas), hasta 80. Para muebles simples usa solo las piezas que correspondan.
- Usa el color hex real de CADA pieza muestreado de la foto (ej. cabecera gris oscuro #3a3d40, sábanas blancas #f6f4f0, cobija taupe #7c7166, patas #201d1b). No repitas un solo color en todo el mueble si la foto muestra contrastes.
- Si el mueble es asimétrico (chaise, sectional, manta a un lado), refleja esa asimetría en position y en "visual_features".
Responde solo el JSON.`;

r.post('/ai/test', allow(), h(async () => {
  const { result, provider, model } = await callAI({ prompt: 'Responde únicamente: OK' });
  return { ok: true, provider, model, response: String(result).slice(0, 40) };
}));

r.post('/ai/analyze-photo', allow('vendedor', 'bodega', 'cobrador', 'repartidor'), h(async (req) => {
  const image = typeof req.body?.image_url === 'string' ? req.body.image_url.trim() : '';
  const images = Array.isArray(req.body?.image_urls)
    ? req.body.image_urls.filter((item) => typeof item === 'string').map((item) => item.trim()).slice(0, 4)
    : (image ? [image] : []);
  if (!images.length) fail('Envía al menos una foto del mueble');
  if (images.some((item) => !item.startsWith('data:image/'))) {
    fail('Cada imagen debe enviarse como data URL (base64)');
  }
  if (images.reduce((sum, item) => sum + item.length, 0) > 4_200_000) fail('Las imágenes son demasiado grandes');
  const hint = typeof req.body?.name === 'string' && req.body.name.trim()
    ? `\nContexto adicional del usuario: "${req.body.name.trim().slice(0, 80)}".`
    : '';
  const { result, provider, model } = await callAI({ prompt: PHOTO_PROMPT + hint, imageDataUrls: images, json: true });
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
