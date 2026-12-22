import bcrypt from 'bcryptjs';
import { client, col, insert, tx, createIndexes } from '../src/db.js';

await createIndexes();
// Comprueba que el servidor admita transacciones antes de usar el sistema.
await tx((session) => col('counters').findOne({}, { session }));
if (!(await col('users').countDocuments())) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 8) throw new Error('Define ADMIN_PASSWORD (8+ caracteres) en .env');
  await insert('users', { username: process.env.ADMIN_USER || 'admin', name: 'Administrador',
    password_hash: await bcrypt.hash(password, 10), role: 'admin', commission_pct: 0, active: true });
  console.log('Usuario administrador creado');
}
console.log('Base de datos lista');
await client.close();
