import { Router } from 'express';
import { h } from '../util.js';

const r = Router();
const geocodeCache = new Map();
const routeCache = new Map();
const CACHE_LIMIT = 300;
const UA = 'NovaFurniture/1.0 (gestion de entregas)';

function remember(cache, key, value) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  cache.set(key, value);
  return value;
}

export function parseCoords(value) {
  if (typeof value === 'string') {
    const parts = value.split(',').map((s) => Number(s.trim()));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) &&
      parts[0] >= -90 && parts[0] <= 90 && parts[1] >= -180 && parts[1] <= 180) {
      return { lat: parts[0], lng: parts[1] };
    }
    return null;
  }
  if (value && typeof value === 'object') {
    const lat = Number(value.lat);
    const lng = Number(value.lng ?? value.lon);
    if (Number.isFinite(lat) && Number.isFinite(lng) &&
      lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }
  return null;
}

async function fetchJson(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': UA, Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Geocodifica una dirección con Photon; configura GEOCODER_URL para cambiar el servicio. */
export async function geocodeAddress(address, near = null) {
  const clean = String(address || '').trim().slice(0, 240);
  if (clean.length < 5) return null;
  const key = `${clean.toLowerCase()}|${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`;
  if (geocodeCache.has(key)) return geocodeCache.get(key);
  try {
    const base = String(process.env.GEOCODER_URL || 'https://photon.komoot.io/api/').trim();
    const variants = [...new Set([
      clean,
      clean.replace(/#\s*/g, ' ').replace(/\s+/g, ' ').trim(),
      `${clean}, México`,
    ])];
    for (const query of variants) {
      const url = new URL(base.endsWith('/') ? base : `${base}/`);
      url.searchParams.set('q', query);
      url.searchParams.set('limit', '1');
      url.searchParams.set('lang', 'es');
      if (near) {
        url.searchParams.set('lat', String(near.lat));
        url.searchParams.set('lon', String(near.lng));
      }
      const data = await fetchJson(url.toString());
      const first = Array.isArray(data?.features) ? data.features[0] : null;
      const [rawLng, rawLat] = first?.geometry?.coordinates || [];
      const lat = Number(rawLat);
      const lng = Number(rawLng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;
      const p = first.properties || {};
      const displayName = [p.name, p.street, p.housenumber, p.city || p.locality, p.state, p.country]
        .filter(Boolean).join(', ');
      return remember(geocodeCache, key, {
        lat: Math.round(lat * 1e6) / 1e6,
        lng: Math.round(lng * 1e6) / 1e6,
        display_name: String(displayName || clean).slice(0, 200),
      });
    }
    return remember(geocodeCache, key, null);
  } catch {
    return null;
  }
}

function haversineMeters(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/** Calcula la ruta más corta por carretera entre dos puntos con OSRM. */
export async function shortestRoute(from, to) {
  const distanceMeters = Math.round(haversineMeters(from, to));
  const fallback = {
    distance_m: distanceMeters,
    duration_s: Math.round(distanceMeters / 11),
    coordinates: [[from.lat, from.lng], [to.lat, to.lng]],
    provider: 'directa',
  };
  const key = `${from.lat.toFixed(5)},${from.lng.toFixed(5)}>${to.lat.toFixed(5)},${to.lng.toFixed(5)}`;
  if (routeCache.has(key)) return routeCache.get(key);
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&alternatives=3`;
    const data = await fetchJson(url, 9000);
    const routes = Array.isArray(data?.routes) ? data.routes : [];
    const route = routes.sort((a, b) => Number(a.distance) - Number(b.distance))[0];
    const coords = route?.geometry?.coordinates;
    if (!route || !Array.isArray(coords) || coords.length < 2) {
      return remember(routeCache, key, fallback);
    }
    return remember(routeCache, key, {
      distance_m: Math.round(route.distance),
      duration_s: Math.round(route.duration),
      coordinates: coords.map(([lng, lat]) => [lat, lng]),
      provider: 'osrm_shortest',
    });
  } catch {
    return fallback;
  }
}

// app.js monta este router detrás de `auth`, así que cualquier sesión válida
// puede geocodificar una dirección. No se necesita un permiso de escritura.
r.get('/geo/geocode', h(async (req) => {
  const address = typeof req.query.address === 'string' ? req.query.address : '';
  const near = parseCoords(req.query.near);
  const found = await geocodeAddress(address, near);
  return found || { lat: null, lng: null, display_name: '', error: 'No se encontró la dirección' };
}));

r.get('/geo/route', h(async (req) => {
  const from = parseCoords(req.query.from);
  const to = parseCoords(req.query.to);
  if (!from || !to) return { error: 'Coordenadas de origen o destino no válidas', coordinates: [] };
  return shortestRoute(from, to);
}));

export default r;
