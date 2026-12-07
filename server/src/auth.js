import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { HttpError } from './utils.js';

export function authenticate(db, secret) {
  return (req, _res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return next(new HttpError(401, 'Authentication required'));
    let payload;
    try {
      payload = jwt.verify(token, secret);
    } catch {
      return next(new HttpError(401, 'Session expired. Please sign in again.'));
    }
    // Re-load the user so deleted accounts / changed roles are honoured immediately.
    const user = db
      .prepare('SELECT id, username, role, name, student_id FROM users WHERE id = ?')
      .get(payload.uid);
    if (!user) return next(new HttpError(401, 'Account no longer exists'));
    req.user = { ...user };
    next();
  };
}

export const requireRole = (role) => (req, _res, next) =>
  req.user?.role === role ? next() : next(new HttpError(403, 'You do not have access to this resource'));

// Very small in-memory brute-force guard: 8 failed attempts / 15 min per ip+username.
const attempts = new Map();
const WINDOW = 15 * 60 * 1000;
const MAX_FAILS = 8;
function tooMany(key) {
  const rec = attempts.get(key);
  if (!rec) return false;
  if (Date.now() - rec.first > WINDOW) {
    attempts.delete(key);
    return false;
  }
  return rec.count >= MAX_FAILS;
}
function recordFail(key) {
  const rec = attempts.get(key);
  if (!rec || Date.now() - rec.first > WINDOW) attempts.set(key, { count: 1, first: Date.now() });
  else rec.count++;
}

const publicUser = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, studentId: u.student_id });

export function authRoutes(db, secret) {
  const r = Router();

  r.post('/login', (req, res) => {
    const { username, password, role } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      throw new HttpError(400, 'Username and password are required', {
        username: !username ? 'Required' : undefined,
        password: !password ? 'Required' : undefined,
      });
    }
    const key = `${req.ip}|${username.trim().toLowerCase()}`;
    if (tooMany(key)) throw new HttpError(429, 'Too many failed attempts. Please try again in 15 minutes.');

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username.trim());
    const ok = user && bcrypt.compareSync(password, user.password_hash) && (!role || role === user.role);
    if (!ok) {
      recordFail(key);
      throw new HttpError(401, 'Invalid username or password');
    }
    attempts.delete(key);
    const token = jwt.sign({ uid: user.id, role: user.role }, secret, { expiresIn: '12h' });
    res.json({ token, user: publicUser(user) });
  });

  r.get('/me', authenticate(db, secret), (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  r.post('/change-password', authenticate(db, secret), (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 100) {
      throw new HttpError(400, 'New password must be at least 6 characters', { newPassword: 'Minimum 6 characters' });
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (typeof currentPassword !== 'string' || !bcrypt.compareSync(currentPassword, user.password_hash)) {
      throw new HttpError(400, 'Current password is incorrect', { currentPassword: 'Incorrect password' });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), user.id);
    res.json({ ok: true });
  });

  return r;
}
