import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authenticate, authRoutes, requireRole } from './auth.js';
import { getJwtSecret } from './db.js';
import { studentRoutes, metaRoutes } from './routes/students.js';
import { attendanceRoutes } from './routes/attendance.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { reportRoutes } from './routes/reports.js';
import { parentRoutes } from './routes/parent.js';
import { HttpError } from './utils.js';

export function createApp(db) {
  const app = express();
  const secret = getJwtSecret(db);
  const auth = authenticate(db, secret);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/public-config', (_req, res) =>
    res.json({ demoHints: process.env.SHOW_DEMO_HINTS !== 'false' }),
  );

  app.use('/api/auth', authRoutes(db, secret));

  const prof = [auth, requireRole('professor')];
  app.use('/api/meta', ...prof, metaRoutes(db));
  app.use('/api/dashboard', ...prof, dashboardRoutes(db));
  app.use('/api/students', ...prof, studentRoutes(db));
  app.use('/api/attendance', ...prof, attendanceRoutes(db));
  app.use('/api/reports', ...prof, reportRoutes(db));
  app.use('/api/parent', auth, requireRole('parent'), parentRoutes(db));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));

  // Serve the built React app (production).
  const dist = process.env.CLIENT_DIST || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist, { maxAge: '1h', index: false }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, fields: cleanFields(err.fields) });
    }
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
    if (err?.message?.includes('UNIQUE constraint failed'))
      return res.status(409).json({ error: 'That record already exists' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });

  return app;
}

function cleanFields(fields) {
  if (!fields) return undefined;
  const out = Object.fromEntries(Object.entries(fields).filter(([, v]) => v));
  return Object.keys(out).length ? out : undefined;
}
