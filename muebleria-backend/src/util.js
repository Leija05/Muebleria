import jwt from 'jsonwebtoken';
import { byId } from './db.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (message, status = 400) => { throw new HttpError(status, message); };

export const h = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res)).then((r) => res.json(r ?? { ok: true })).catch(next);

export const cents = (n) => Math.round(Number(n) * 100);
export const money = (c) => c / 100;
export const total = (list, field) => money(list.reduce((t, x) => t + cents(x[field]), 0));

export function num(value, name, { min = 0, int = false } = {}) {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isFinite(n) || n < min || (int && !Number.isInteger(n)))
    fail(`Valor no válido: ${name}`);
  return n;
}
export function text(value, name) {
  if (typeof value !== 'string' || !value.trim()) fail(`Falta: ${name}`);
  return value.trim();
}
// Solo texto: evita que alguien mande operadores de MongoDB en lugar de datos.
export const opt = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
export function oneOf(value, list, name) {
  if (!list.includes(value)) fail(`Valor no válido: ${name}`);
  return value;
}
export const method = (value) => oneOf(value || 'efectivo', ['efectivo', 'tarjeta', 'transferencia'], 'forma de pago');
export function date(value, name) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '') || Number.isNaN(Date.parse(value))) fail(`Fecha no válida: ${name}`);
  return value;
}
/** Búsqueda "contiene", sin mayúsculas/minúsculas. */
export const like = (value) => new RegExp(String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

/** Fecha de hoy (AAAA-MM-DD) en la zona del negocio. */
export const today = () => new Intl.DateTimeFormat('en-CA',
  { timeZone: process.env.TZ_NEGOCIO || 'America/Matamoros' }).format(new Date());
export const addDays = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

export async function auth(req, res, next) {
  let id;
  try {
    ({ id } = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET));
  } catch {
    return res.status(401).json({ error: 'Sesión no válida' });
  }
  try {
    const user = await byId('users', id);
    if (!user?.active) return res.status(401).json({ error: 'Sesión no válida' });
    req.user = { id: user.id, name: user.name, role: user.role, commission_pct: user.commission_pct };
    next();
  } catch (e) {
    next(e);
  }
}
// El administrador siempre pasa.
export const allow = (...roles) => (req, res, next) =>
  req.user.role === 'admin' || roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ error: 'No tienes permiso para esta acción' });
