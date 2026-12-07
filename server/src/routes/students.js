import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { HttpError, tx, pct, todayStr } from '../utils.js';
import { DEFAULT_PARENT_PASSWORD } from '../seed.js';

const STATS_JOIN = `
  LEFT JOIN (
    SELECT student_id,
           SUM(status = 'Present') AS present,
           SUM(status = 'Late')    AS late,
           SUM(status = 'Absent')  AS absent,
           COUNT(*)                AS total
    FROM attendance GROUP BY student_id
  ) x ON x.student_id = s.id`;

const SELECT = `
  SELECT s.*, COALESCE(x.present,0) AS present, COALESCE(x.late,0) AS late,
         COALESCE(x.absent,0) AS absent, COALESCE(x.total,0) AS total
  FROM students s ${STATS_JOIN}`;

function shape(row) {
  const { present, late, absent, total, ...student } = row;
  return { ...student, stats: { present, late, absent, total, percentage: pct(present, late, total) } };
}

export function normalizePhone(raw) {
  let p = String(raw ?? '').replace(/[\s\-().]/g, '');
  if (p.startsWith('+91')) p = p.slice(3);
  else if (p.startsWith('91') && p.length === 12) p = p.slice(2);
  else if (p.startsWith('0') && p.length === 11) p = p.slice(1);
  return p;
}

function validate(body, { creating }) {
  const errors = {};
  const str = (v) => (typeof v === 'string' ? v.trim() : '');
  const out = {
    student_code: str(body.student_code),
    name: str(body.name),
    department: str(body.department),
    year: Number(body.year),
    parent_name: str(body.parent_name),
    parent_phone: normalizePhone(body.parent_phone),
    parent_email: str(body.parent_email) || null,
    parent_password: typeof body.parent_password === 'string' ? body.parent_password : '',
  };

  if (!/^[A-Za-z0-9-]{3,20}$/.test(out.student_code))
    errors.student_code = 'Use 3–20 letters, numbers or hyphens';
  if (out.name.length < 2 || out.name.length > 80) errors.name = 'Name must be 2–80 characters';
  if (out.department.length < 2 || out.department.length > 60) errors.department = 'Department is required';
  if (!Number.isInteger(out.year) || out.year < 1 || out.year > 6) errors.year = 'Year must be between 1 and 6';
  if (out.parent_name.length < 2 || out.parent_name.length > 80)
    errors.parent_name = 'Parent name must be 2–80 characters';
  if (!/^[6-9]\d{9}$/.test(out.parent_phone)) errors.parent_phone = 'Enter a valid 10-digit mobile number';
  if (out.parent_email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.parent_email))
    errors.parent_email = 'Enter a valid email address';
  if (out.parent_email && out.parent_email.length > 120) errors.parent_email = 'Email is too long';
  if (out.parent_password && (out.parent_password.length < 6 || out.parent_password.length > 100))
    errors.parent_password = 'Password must be at least 6 characters';
  if (creating && !out.parent_password) out.parent_password = DEFAULT_PARENT_PASSWORD;

  if (Object.keys(errors).length) throw new HttpError(400, 'Please fix the highlighted fields', errors);
  return out;
}

export function studentRoutes(db) {
  const r = Router();

  r.get('/', (req, res) => {
    const where = [];
    const params = [];
    const { search, department, year } = req.query;
    if (typeof search === 'string' && search.trim()) {
      const like = `%${search.trim().toLowerCase()}%`;
      where.push(
        '(LOWER(s.name) LIKE ? OR LOWER(s.student_code) LIKE ? OR LOWER(s.parent_name) LIKE ? OR s.parent_phone LIKE ?)',
      );
      params.push(like, like, like, like);
    }
    if (typeof department === 'string' && department) {
      where.push('s.department = ?');
      params.push(department);
    }
    if (typeof year === 'string' && year) {
      where.push('s.year = ?');
      params.push(Number(year));
    }
    const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY s.student_code`;
    const rows = db.prepare(sql).all(...params).map(shape);
    res.json({ students: rows, total: rows.length });
  });

  r.get('/:id', (req, res) => {
    const row = db.prepare(`${SELECT} WHERE s.id = ?`).get(Number(req.params.id));
    if (!row) throw new HttpError(404, 'Student not found');
    res.json({ student: shape(row) });
  });

  r.post('/', (req, res) => {
    const v = validate(req.body || {}, { creating: true });
    if (db.prepare('SELECT 1 FROM students WHERE student_code = ?').get(v.student_code))
      throw new HttpError(409, 'A student with this ID already exists', { student_code: 'Student ID already exists' });
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(v.student_code))
      throw new HttpError(409, 'This ID is reserved', { student_code: 'This ID is not available' });

    const id = tx(db, () => {
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO students (student_code, name, department, year, parent_name, parent_phone, parent_email)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(v.student_code, v.name, v.department, v.year, v.parent_name, v.parent_phone, v.parent_email);
      db.prepare(
        "INSERT INTO users (username, password_hash, role, name, student_id) VALUES (?, ?, 'parent', ?, ?)",
      ).run(v.student_code, bcrypt.hashSync(v.parent_password, 10), v.parent_name, Number(lastInsertRowid));
      return Number(lastInsertRowid);
    });
    const row = db.prepare(`${SELECT} WHERE s.id = ?`).get(id);
    res.status(201).json({ student: shape(row) });
  });

  r.put('/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, 'Student not found');
    const v = validate(req.body || {}, { creating: false });
    const clash = db.prepare('SELECT id FROM students WHERE student_code = ? AND id <> ?').get(v.student_code, id);
    if (clash) throw new HttpError(409, 'A student with this ID already exists', { student_code: 'Student ID already exists' });
    const userClash = db
      .prepare('SELECT 1 FROM users WHERE username = ? AND (student_id IS NULL OR student_id <> ?)')
      .get(v.student_code, id);
    if (userClash) throw new HttpError(409, 'This ID is reserved', { student_code: 'This ID is not available' });

    tx(db, () => {
      db.prepare(
        `UPDATE students SET student_code=?, name=?, department=?, year=?, parent_name=?, parent_phone=?, parent_email=?
         WHERE id=?`,
      ).run(v.student_code, v.name, v.department, v.year, v.parent_name, v.parent_phone, v.parent_email, id);
      db.prepare("UPDATE users SET username = ?, name = ? WHERE student_id = ? AND role = 'parent'").run(
        v.student_code,
        v.parent_name,
        id,
      );
      if (v.parent_password) {
        db.prepare("UPDATE users SET password_hash = ? WHERE student_id = ? AND role = 'parent'").run(
          bcrypt.hashSync(v.parent_password, 10),
          id,
        );
      }
    });
    const row = db.prepare(`${SELECT} WHERE s.id = ?`).get(id);
    res.json({ student: shape(row) });
  });

  r.delete('/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM students WHERE id = ?').get(id);
    if (!existing) throw new HttpError(404, 'Student not found');
    // Foreign keys cascade to the parent login and all attendance records.
    db.prepare('DELETE FROM students WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  return r;
}

export function metaRoutes(db) {
  const r = Router();
  r.get('/', (_req, res) => {
    const departments = db.prepare('SELECT DISTINCT department FROM students ORDER BY department').all().map((d) => d.department);
    res.json({ today: todayStr(), departments });
  });
  return r;
}
