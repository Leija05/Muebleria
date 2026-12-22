import 'dotenv/config';
import { MongoClient } from 'mongodb';

if (!process.env.MONGO_URL) throw new Error('Falta MONGO_URL en el archivo .env');
export const client = new MongoClient(process.env.MONGO_URL, { ignoreUndefined: true });
export const db = client.db(process.env.MONGO_DB || 'muebleria');
export const col = (name) => db.collection(name);

/** Transacción: se guarda todo o nada. Requiere Atlas o un servidor con réplica. */
export async function tx(fn) {
  const session = client.startSession();
  try {
    return await session.withTransaction(() => fn(session));
  } finally {
    await session.endSession();
  }
}

/** Números consecutivos (folios, recibos) como id de cada documento. */
export async function nextId(name, session) {
  const r = await col('counters').findOneAndUpdate(
    { _id: name }, { $inc: { n: 1 } }, { upsert: true, returnDocument: 'after', session });
  return r.n;
}

export async function insert(name, doc, session) {
  const full = { _id: await nextId(name, session), ...doc };
  await col(name).insertOne(full, { session });
  return out(full);
}

/** La API siempre entrega "id" en lugar de "_id". */
export function out(doc) {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  return { id: _id, ...rest };
}

export async function find(name, filter = {}, { sort = { _id: 1 }, limit = 0, session } = {}) {
  return (await col(name).find(filter, { session }).sort(sort).limit(limit).toArray()).map(out);
}
export const byId = async (name, id, session) => out(await col(name).findOne({ _id: Number(id) }, { session }));

/** { id: nombre } para mostrar nombres junto a los registros. */
export async function lookup(name, ids, session) {
  const rows = await find(name, { _id: { $in: [...new Set(ids)] } }, { session });
  return new Map(rows.map((r) => [r.id, r]));
}

export async function createIndexes() {
  await col('users').createIndex({ username: 1 }, { unique: true });
  await col('products').createIndex({ sku: 1 }, { unique: true });
  await col('closings').createIndex({ day: 1 }, { unique: true });
  await col('sales').createIndex({ customer_id: 1, status: 1 });
  await col('payments').createIndex({ sale_id: 1 });
  await col('payments').createIndex({ day: 1 });
  await col('deliveries').createIndex({ sale_id: 1 });
}
