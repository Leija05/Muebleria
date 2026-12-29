import { randomUUID } from 'node:crypto';
import { col, tx, insert, find, byId, out } from './db.js';
import { fail } from './util.js';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export async function assertActiveTutorialSession(id, userId, session) {
  if (!id) return null;
  const record = out(await col('tutorial_sessions').findOne({ _id: String(id) }, { session }));
  if (!record || record.user_id !== Number(userId) || record.status !== 'active' || record.expires_at <= new Date()) {
    fail('La sesión de capacitación ya no está activa. Reinicia la guía.');
  }
  return record;
}

export async function startTutorialSession(userId) {
  const previous = await find('tutorial_sessions', { user_id: Number(userId), status: 'active' });
  for (const old of previous) await cleanupTutorialSession(old.id, userId);

  const id = randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  return tx(async (session) => {
    const product = (await find('products', { active: true }, { sort: { name: 1 }, limit: 1, session }))[0] || null;
    const customer = await insert('customers', {
      name: `Cliente de práctica ${id.slice(0, 8)}`,
      phone: `TEST-${id.slice(0, 10)}`,
      address: 'Domicilio de capacitación',
      city: 'Nuevo Laredo',
      id_checked: true,
      credit_approved: true,
      credit_limit: 1000000,
      tutorial_session_id: id,
      created_at: now,
    }, session);
    await col('tutorial_sessions').insertOne({
      _id: id,
      user_id: Number(userId),
      customer_id: customer.id,
      status: 'active',
      created_at: now,
      expires_at: expiresAt,
    }, { session });
    return {
      id,
      customer_id: customer.id,
      customer_name: customer.name,
      product_id: product?.id ?? null,
      product_name: product?.name ?? null,
      expires_at: expiresAt,
    };
  });
}

export async function cleanupTutorialSession(id, userId) {
  if (!id) return { ok: true, cleaned: false };
  const sessionId = String(id);
  return tx(async (dbSession) => {
    const record = out(await col('tutorial_sessions').findOne({ _id: sessionId }, { session: dbSession }));
    if (!record) return { ok: true, cleaned: false };
    if (Number(record.user_id) !== Number(userId)) fail('La sesión de capacitación pertenece a otro usuario', 403);

    const sales = await find('sales', { tutorial_session_id: sessionId }, { session: dbSession });
    const saleIds = sales.map((sale) => sale.id);
    const deliveries = saleIds.length
      ? await find('deliveries', { sale_id: { $in: saleIds } }, { session: dbSession })
      : [];
    const deliveryIds = deliveries.map((delivery) => delivery.id);

    // Revertimos los movimientos exactos de esta sesión con incrementos, sin
    // restaurar una fotografía vieja del stock que pudiera pisar ventas ajenas.
    const movements = await find('movements', { tutorial_session_id: sessionId }, { session: dbSession });
    const deltas = new Map();
    for (const movement of movements) {
      deltas.set(movement.product_id, (deltas.get(movement.product_id) || 0) + Number(movement.qty || 0));
    }
    for (const [productId, delta] of deltas) {
      if (!delta) continue;
      const product = await byId('products', productId, dbSession);
      if (!product) continue;
      const nextStock = Number(product.stock || 0) - delta;
      if (nextStock < 0) fail('No se puede limpiar la práctica porque sus productos ya tuvieron otros movimientos. Revisa el inventario antes de salir.');
      await col('products').updateOne({ _id: Number(productId) }, { $inc: { stock: -delta } }, { session: dbSession });
    }

    if (saleIds.length) {
      await col('payments').deleteMany({ sale_id: { $in: saleIds } }, { session: dbSession });
      await col('deliveries').deleteMany({ sale_id: { $in: saleIds } }, { session: dbSession });
    }
    await col('sales').deleteMany({ tutorial_session_id: sessionId }, { session: dbSession });
    await col('quotes').deleteMany({ tutorial_session_id: sessionId }, { session: dbSession });
    await col('purchases').deleteMany({ tutorial_session_id: sessionId }, { session: dbSession });
    await col('expenses').deleteMany({ tutorial_session_id: sessionId }, { session: dbSession });
    await col('movements').deleteMany({ tutorial_session_id: sessionId }, { session: dbSession });
    await col('notifications').deleteMany({ $or: [
      { 'data.tutorial_session_id': sessionId },
      ...(saleIds.length ? [{ 'data.sale_id': { $in: saleIds } }] : []),
      ...(deliveryIds.length ? [{ 'data.delivery_id': { $in: deliveryIds } }] : []),
    ] }, { session: dbSession });
    await col('suppliers').deleteMany({ tutorial_session_id: sessionId }, { session: dbSession });
    await col('customers').deleteMany({ _id: record.customer_id, tutorial_session_id: sessionId }, { session: dbSession });
    await col('tutorial_sessions').deleteOne({ _id: sessionId }, { session: dbSession });
    return { ok: true, cleaned: true };
  });
}

export async function cleanupExpiredTutorialSessions() {
  const expired = await find('tutorial_sessions', { status: 'active', expires_at: { $lte: new Date() } });
  for (const session of expired) {
    try {
      await cleanupTutorialSession(session.id, session.user_id);
    } catch (error) {
      console.error(`No se pudo limpiar la sesión de capacitación ${session.id}:`, error);
    }
  }
}
