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

function inferBool(val, txt, positiveKeys, negativeKeys) {
  if (typeof val === 'boolean') return val;
  if (negativeKeys.some((k) => txt.includes(k))) return false;
  if (positiveKeys.some((k) => txt.includes(k))) return true;
  return null;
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
  const legH = clamp((Number(vf.leg_height_cm) || (shape.startsWith('cama') ? 15 : 14)) / 100, 0.04, 0.45, 0.14);
  const legMat = style.legStyle === 'metal' ? 'metal' : 'wood';
  const bodyMat = ['mesa', 'mesa-comedor', 'mesa-centro', 'mesa-lateral', 'escritorio', 'estante', 'librero', 'ropero', 'comoda', 'tocador'].includes(shape)
    ? 'wood'
    : spec.material === 'piel'
      ? 'leather'
      : spec.material === 'madera'
        ? 'wood'
        : 'fabric';

  const parts = [];
  const push = (kind, label, pos, size, color, material = bodyMat, rotation = [0, 0, 0]) => {
    parts.push({
      kind,
      label,
      position: pos.map((n) => Number(n.toFixed(3))),
      size: size.map((n) => Number(Math.max(0.015, n).toFixed(3))),
      rotation,
      color_hex: color,
      material,
    });
  };

  if (shape.startsWith('cama')) {
    const baseH = 0.2;
    const matH = 0.24;
    const headT = 0.11;
    const hasFootboard = inferBool(vf.has_footboard, txt, ['piecera'], ['sin piecera']) ?? false;
    const hasThrow = inferBool(vf.has_throw_blanket, txt, ['manta', 'cobija', 'pie de cama', 'colcha'], []) ?? true;
    const pillowCount = Math.max(0, Math.min(6, Number(vf.pillow_count ?? 4)));
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;

    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      push(legMat === 'metal' ? 'cylinder' : 'box', 'Pata bloque', [px, legH / 2, pz], [0.068, legH, 0.068], legHex, legMat);
    }
    push('box', 'Base tapizada', [0, legH + baseH / 2, headT / 2], [w, baseH, d - headT], frameHex, 'fabric');
    push('box', 'Cabecera tapizada', [0, h / 2, -d / 2 + headT / 2], [w, h, headT], frameHex, 'fabric');

    if (style.upholsteryStyle === 'tufted' || txt.includes('capiton') || txt.includes('cuadro')) {
      const cols = Math.round(clamp(style.tuftCols, 3, 7, 5));
      const rows = Math.round(clamp(style.tuftRows, 2, 5, 4));
      const padBottom = legH + baseH + matH * 0.45;
      const padTop = h - 0.04;
      const usableW = w - 0.08;
      const usableH = Math.max(0.28, padTop - padBottom);
      const cw = usableW / cols;
      const ch = usableH / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          push(
            'box',
            `Cuadro capitoneado ${r + 1}-${c + 1}`,
            [-usableW / 2 + cw * (c + 0.5), padBottom + ch * (r + 0.5), -d / 2 + headT + 0.015],
            [cw * 0.87, ch * 0.85, 0.028],
            frameHex,
            'fabric'
          );
        }
      }
    }

    if (hasFootboard) {
      push('box', 'Piecera', [0, legH + baseH + 0.16, d / 2 - 0.04], [w, 0.32, 0.07], frameHex, 'fabric');
    }

    const matY = legH + baseH + matH / 2;
    push('box', 'Colchón blanco', [0, matY, headT / 2], [w - 0.04, matH, d - headT - 0.05], secHex, 'fabric');
    push('box', 'Edredón superior', [0, matY + matH * 0.28, d * 0.12], [w + 0.01, matH * 0.52, (d - headT) * 0.62], '#f2efe9', 'fabric');

    if (hasThrow) {
      push('box', 'Manta pie de cama', [w * 0.04, matY + matH * 0.58, d * 0.26], [w * 0.88, 0.048, (d - headT) * 0.25], accentHex, 'fabric');
      push('box', 'Manta caída lateral', [w * 0.48, matY + 0.05, d * 0.26], [0.036, matH * 0.68, (d - headT) * 0.24], accentHex, 'fabric');
    }

    if (pillowCount > 0) {
      const pTopY = legH + baseH + matH + 0.085;
      const pw = (w - 0.26) / 2;
      push('box', 'Almohada trasera izq', [-w * 0.24, pTopY + 0.05, -d / 2 + headT + 0.14], [pw, 0.22, 0.14], '#fcfaf6', 'fabric', [-0.22, 0, 0]);
      if (pillowCount >= 2) {
        push('box', 'Almohada trasera der', [w * 0.24, pTopY + 0.05, -d / 2 + headT + 0.14], [pw, 0.22, 0.14], '#fcfaf6', 'fabric', [-0.22, 0, 0]);
      }
      if (pillowCount >= 3) {
        push('box', 'Almohada frontal izq', [-w * 0.24, pTopY, -d / 2 + headT + 0.31], [pw * 0.9, 0.14, 0.32], '#f4f0e9', 'fabric', [-0.08, 0, 0]);
      }
      if (pillowCount >= 4) {
        push('box', 'Almohada frontal der', [w * 0.24, pTopY, -d / 2 + headT + 0.31], [pw * 0.9, 0.14, 0.32], '#f4f0e9', 'fabric', [-0.08, 0, 0]);
      }
    }
    return parts;
  }

  if (['sofa', 'loveseat', 'butaca', 'reclinable'].includes(shape)) {
    const isSingle = shape === 'butaca' || shape === 'reclinable' || w < 1.15;
    const armW = style.armStyle === 'none' ? 0 : Math.min(0.22, w * 0.12);
    const seatH = Math.min(0.24, h * 0.28);
    const backH = Math.max(0.36, h - legH - seatH * 0.45);
    const backD = Math.min(0.22, d * 0.24);
    const lx = w / 2 - 0.09;
    const lz = d / 2 - 0.09;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      push('cylinder', 'Pata', [px, legH / 2, pz], [0.052, legH, 0.052], legHex, legMat);
    }
    push('box', 'Bastidor base', [0, legH + 0.045, 0], [w - 0.02, 0.09, d - 0.02], frameHex, bodyMat);
    const innerW = w - armW * 2;
    const count = isSingle ? 1 : Math.max(2, Math.min(4, Number(vf.cushion_count ?? (w > 1.8 ? 3 : 2))));
    const cw = innerW / count - 0.015;
    for (let i = 0; i < count; i++) {
      const cx = -innerW / 2 + (innerW / count) * (i + 0.5);
      push('box', `Cojín asiento ${i + 1}`, [cx, legH + 0.09 + seatH / 2, backD / 2 + 0.01], [cw, seatH, d - backD - 0.04], frameHex, bodyMat);
      push('box', `Cojín respaldo ${i + 1}`, [cx, legH + 0.12 + seatH + backH * 0.24, -d / 2 + backD + 0.03], [cw, backH * 0.72, backD * 0.68], frameHex, bodyMat, [-0.09, 0, 0]);
    }
    push('box', 'Respaldo', [0, legH + 0.09 + backH / 2, -d / 2 + backD / 2], [innerW + 0.02, backH, backD], frameHex, bodyMat);
    if (armW > 0) {
      const armH = Math.min(h * 0.72, legH + seatH + 0.24);
      push('box', 'Brazo izq', [-w / 2 + armW / 2, legH + (armH - legH) / 2, 0], [armW, armH - legH, d], frameHex, bodyMat);
      push('box', 'Brazo der', [w / 2 - armW / 2, legH + (armH - legH) / 2, 0], [armW, armH - legH, d], frameHex, bodyMat);
    }
    if (!isSingle && (vf.pillow_count ?? 2) > 0) {
      push('box', 'Cojín decorativo 1', [-innerW / 2 + 0.18, legH + seatH + 0.22, -d / 2 + backD + 0.18], [0.28, 0.26, 0.1], accentHex, 'fabric', [-0.15, 0.25, 0]);
      push('box', 'Cojín decorativo 2', [innerW / 2 - 0.18, legH + seatH + 0.22, -d / 2 + backD + 0.18], [0.28, 0.26, 0.1], accentHex, 'fabric', [-0.15, -0.25, 0]);
    }
    return parts;
  }

  if (shape.startsWith('mesa')) {
    const topT = 0.055;
    push('box', 'Cubierta mesa', [0, h - topT / 2, 0], [w, topT, d], frameHex, bodyMat);
    push('box', 'Faldón', [0, h - topT - 0.028, 0], [w - 0.14, 0.055, d - 0.14], legHex, legMat);
    const lx = w / 2 - 0.1;
    const lz = d / 2 - 0.1;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      push('cylinder', 'Pata', [px, (h - topT) / 2, pz], [0.068, h - topT, 0.068], legHex, legMat);
    }
    return parts;
  }

  if (shape.startsWith('escritorio')) {
    const topT = 0.05;
    const pedW = Math.min(0.42, w * 0.28);
    push('box', 'Cubierta escritorio', [0, h - topT / 2, 0], [w, topT, d], frameHex, bodyMat);
    push('box', 'Soporte lateral', [-w / 2 + 0.06, (h - topT) / 2, 0], [0.045, h - topT, d - 0.08], legHex, legMat);
    push('box', 'Cajonera', [w / 2 - pedW / 2 - 0.04, (h - topT) / 2, 0], [pedW, h - topT, d - 0.08], accentHex, bodyMat);
    return parts;
  }

  if (['ropero', 'ropero-corredizo', 'comoda', 'tocador', 'vestidor', 'zapatero', 'aparador'].includes(shape)) {
    const baseLeg = Math.min(0.14, legH);
    push('box', 'Cuerpo principal', [0, baseLeg + (h - baseLeg) / 2, 0], [w, h - baseLeg, d], frameHex, bodyMat);
    const lx = w / 2 - 0.07;
    const lz = d / 2 - 0.07;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      push('box', 'Pata soporte', [px, baseLeg / 2, pz], [0.055, baseLeg, 0.055], legHex, legMat);
    }
    const cols = Math.max(2, Math.min(4, Number(vf.door_count ?? 2)));
    const doorW = w / cols - 0.03;
    for (let i = 0; i < cols; i++) {
      const dx = -w / 2 + (w / cols) * (i + 0.5);
      push('box', `Puerta / Frente ${i + 1}`, [dx, baseLeg + (h - baseLeg) / 2, d / 2 + 0.01], [doorW, h - baseLeg - 0.1, 0.02], accentHex, bodyMat);
      push('cylinder', `Jaladera ${i + 1}`, [dx, baseLeg + (h - baseLeg) * 0.55, d / 2 + 0.028], [0.02, 0.18, 0.02], '#d4a36a', 'metal');
    }
    return parts;
  }

  if (shape === 'estante' || shape === 'librero') {
    const lx = w / 2 - 0.025;
    const lz = d / 2 - 0.025;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      push('box', 'Poste', [px, h / 2, pz], [0.038, h, 0.038], legHex, legMat);
    }
    for (let i = 0; i < 5; i++) {
      const y = 0.08 + (i * (h - 0.14)) / 4;
      push('box', `Repisa ${i + 1}`, [0, y, 0], [w - 0.02, 0.036, d - 0.02], frameHex, bodyMat);
    }
    return parts;
  }

  if (shape.startsWith('silla')) {
    const seatH = 0.45;
    const lx = w / 2 - 0.06;
    const lz = d / 2 - 0.06;
    for (const [px, pz] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
      push('cylinder', 'Pata silla', [px, seatH / 2, pz], [0.044, seatH, 0.044], legHex, legMat);
    }
    push('box', 'Asiento', [0, seatH + 0.04, 0.02], [w * 0.84, 0.08, d * 0.82], secHex, bodyMat);
    push('box', 'Respaldo', [0, seatH + (h - seatH) / 2, -d / 2 + 0.08], [w * 0.82, h - seatH, 0.07], frameHex, bodyMat, [-0.08, 0, 0]);
    return parts;
  }

  return null;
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
    visual_features: vf,
    confidence: clamp(d.confidence, 0, 1, 0.8),
    description: typeof d.description === 'string' ? d.description.slice(0, 600) : '',
    parts,
    notes: Array.isArray(d.notes) ? d.notes.filter((n) => typeof n === 'string').slice(0, 6) : [],
  };

  // Assemble exact axis-aligned canonical geometry from observed visual features when parts are sparse or misaligned
  const canonical = buildAccuratePartsFromFeatures(normalized);
  if (canonical && (parts.length < 16 || Object.keys(vf).length > 0)) {
    parts = canonical;
    normalized.parts = canonical;
  }

  return normalized;
}

const PHOTO_PROMPT = `Eres un diseñador industrial y experto en modelado 3D fotorealista de muebles.
Analiza la fotografía del mueble (ignora paredes, cortinas, cuadros, lámparas de fondo o alfombras) y devuelve UNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "shape_3d": "uno de: ${SHAPES.join(', ')}",
  "category": "uno de: ${CATEGORIES.join(', ')}",
  "name": "nombre comercial corto del mueble en español",
  "width_cm": número entero 25-400 (ancho frontal izquierdo-a-derecho del mueble),
  "height_cm": número entero 20-260 (alto total desde el suelo hasta arriba),
  "depth_cm": número entero 20-250 (fondo/largo de cabecera/respaldo hacia adelante),
  "color_hex": "#RRGGBB dominante de la estructura/tapiz principal",
  "material": "uno de: ${MATERIALS.join(', ')}",
  "style": {
    "upholsteryStyle": "uno de: ${UPHOLSTERY.join(', ')} ('tufted' si tiene cuadros/capitoneado, 'channel' si tiene franjas verticales, 'diamond' si tiene rombos)",
    "legStyle": "uno de: ${LEGS.join(', ')}",
    "armStyle": "uno de: ${ARMS.join(', ')}",
    "backStyle": "uno de: ${BACKS.join(', ')}",
    "tuftCols": número entero 2-8,
    "tuftRows": número entero 1-6
  },
  "visual_features": {
    "frame_color_hex": "#RRGGBB exacto de la cabecera/base/armazón",
    "secondary_color_hex": "#RRGGBB exacto del colchón/sábanas o cojines principales",
    "accent_color_hex": "#RRGGBB exacto de manta/pie de cama o cojines decorativos",
    "leg_color_hex": "#RRGGBB exacto de las patas",
    "leg_height_cm": número entero 0-40 (altura visible de las patas desde el suelo),
    "has_footboard": boolean (true SOLO si hay piecera elevada al frente de la cama; false si el frente es plataforma baja),
    "has_throw_blanket": boolean (true si se ve cobija/manta doblada sobre los pies),
    "pillow_count": número entero 0-6,
    "cushion_count": número entero 1-5
  },
  "confidence": número 0-1,
  "description": "descripción breve de 1-2 frases",
  "notes": ["detalles observables exactos: patas, altura al piso, cuadros capitoneados, almohadas, manta"],
  "parts": [
    { "kind": "box|cylinder|sphere", "label": "nombre descriptivo de la pieza",
      "position": [x, y, z], "size": [ancho, alto, profundo],
      "rotation": [rx, ry, rz], "color_hex": "#RRGGBB", "material": "wood|fabric|leather|metal|glass|ceramic|plastic" }
  ]
}
REGLAS CRÍTICAS:
- Eje X = ancho izquierda-derecha ("width_cm"), Eje Y = altura desde piso y=0 ("height_cm"), Eje Z = fondo hacia el frente +Z ("depth_cm"). La cabecera/respaldo SIEMPRE va en -Z y el frente abierto mira hacia +Z.
- Observa con cuidado si la cama tiene piecera o NO ("has_footboard"). Si NO se ve piecera alta al frente, pon "has_footboard": false.
- Extrae los colores hex reales de cada parte (ej. cabecera gris oscuro #3a3d40, sábanas blancas #f6f4f0, cobija taupe/café #7c7166, patas oscuras #201d1b).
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
