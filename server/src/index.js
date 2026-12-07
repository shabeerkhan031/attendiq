import { openDb } from './db.js';
import { ensureInitialData } from './seed.js';
import { createApp } from './app.js';

const db = openDb();
ensureInitialData(db);
const app = createApp(db);

const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Attendance app running on http://localhost:${port}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
