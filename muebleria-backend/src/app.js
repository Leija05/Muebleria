import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { col, out } from './db.js';
import { auth, h, fail } from './util.js';
import catalog from './routes/catalog.js';
import sales from './routes/sales.js';
import ops from './routes/ops.js';
import settings from './routes/settings.js';
import ai from './routes/ai.js';
import geo from './routes/geo.js';

export const app = express();
const origins = process.env.CORS_ORIGINS || '*';
app.use(cors({ origin: origins === '*' ? '*' : origins.split(',') }));
app.use(express.json({ limit: '5mb' }));

// Freno sencillo contra intentos repetidos de contraseña.
const attempts = new Map();
app.post('/api/login', h(async (req) => {
  const username = String(req.body.username || '');
  const key = `${req.ip}|${username}`;
  const a = attempts.get(key);
  if (a && a.count >= 8 && Date.now() - a.first < 15 * 60000) fail('Demasiados intentos, espera 15 minutos', 429);
  const u = out(await col('users').findOne({ username, active: true }));
  if (!u || !(await bcrypt.compare(String(req.body.password || ''), u.password_hash))) {
    const fresh = !a || Date.now() - a.first >= 15 * 60000;
    attempts.set(key, fresh ? { count: 1, first: Date.now() } : { count: a.count + 1, first: a.first });
    fail('Usuario o contraseña incorrectos', 401);
  }
  attempts.delete(key);
  return {
    token: jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: '12h' }),
    user: {
      id: u.id,
      name: u.name,
      role: u.role,
      tutorial_pending: u.tutorial_pending ?? ['admin', 'vendedor', 'repartidor'].includes(u.role),
    },
  };
}));

app.use('/api', auth, catalog, sales, ops, settings, ai, geo);

app.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  if (err.code === 11000) return res.status(400).json({ error: 'Ese registro ya existe' });
  console.error(err);
  res.status(500).json({ error: 'Error interno' });
});
