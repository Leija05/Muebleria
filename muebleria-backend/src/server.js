import { app } from './app.js';
import { createIndexes } from './db.js';
if (!process.env.JWT_SECRET) throw new Error('Falta JWT_SECRET en el archivo .env');
await createIndexes();
const port = process.env.PORT || 8000;
app.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`API en http://localhost:${port}`));
