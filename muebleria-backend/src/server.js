import { app } from './app.js';
import { createIndexes } from './db.js';
import { cleanupExpiredTutorialSessions } from './tutorialSessions.js';
if (!process.env.JWT_SECRET) throw new Error('Falta JWT_SECRET en el archivo .env');
await createIndexes();
await cleanupExpiredTutorialSessions();
const tutorialCleanupTimer = setInterval(() => {
  void cleanupExpiredTutorialSessions();
}, 15 * 60 * 1000);
tutorialCleanupTimer.unref?.();
const port = process.env.PORT || 8000;
app.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`API en http://localhost:${port}`));
