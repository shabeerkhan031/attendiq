import { Router } from 'express';
import { HttpError, requireDate, todayStr, tx } from '../utils.js';

const STATUSES = ['Present', 'Absent', 'Late'];

export function attendanceRoutes(db) {
  const r = Router();

  // All students with their status for one date (null = not marked yet).
  r.get('/', (req, res) => {
    const date = requireDate(req.query.date);
    const rows = db
      .prepare(
        `SELECT s.id AS student_id, s.student_code, s.name, s.department, s.year,
                a.status, a.note
         FROM students s
         LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
         ORDER BY s.student_code`,
      )
      .all(date)
      .map((x) => ({ ...x }));
    const counts = { Present: 0, Late: 0, Absent: 0, unmarked: 0 };
    for (const row of rows) {
      if (row.status) counts[row.status]++;
      else counts.unmarked++;
    }
    res.json({
      date,
      records: rows,
      counts,
      alreadySaved: rows.some((x) => x.status),
    });
  });

  // Create or edit attendance for a date. One row per (student, date): re-saving updates in place.
  r.put('/', (req, res) => {
    const { date, records } = req.body || {};
    requireDate(date);
    if (date > todayStr()) throw new HttpError(400, 'Cannot mark attendance for a future date', { date: 'Future date' });
    if (!Array.isArray(records) || records.length === 0)
      throw new HttpError(400, 'Provide at least one attendance record');
    if (records.length > 500) throw new HttpError(400, 'Too many records in one request');

    const seen = new Set();
    for (const rec of records) {
      const sid = Number(rec?.student_id);
      if (!Number.isInteger(sid)) throw new HttpError(400, 'Each record needs a valid student_id');
      if (!STATUSES.includes(rec.status))
        throw new HttpError(400, `Invalid status for student ${sid}. Use Present, Absent or Late.`);
      if (seen.has(sid)) throw new HttpError(400, `Duplicate entry for student ${sid} on ${date}`);
      seen.add(sid);
    }
    const known = new Set(db.prepare('SELECT id FROM students').all().map((s) => s.id));
    for (const sid of seen) if (!known.has(sid)) throw new HttpError(404, `Student ${sid} not found`);

    const existing = new Set(
      db.prepare('SELECT student_id FROM attendance WHERE date = ?').all(date).map((x) => x.student_id),
    );
    const upsert = db.prepare(
      `INSERT INTO attendance (student_id, date, status, note) VALUES (?, ?, ?, ?)
       ON CONFLICT(student_id, date)
       DO UPDATE SET status = excluded.status, note = excluded.note, marked_at = datetime('now')`,
    );
    let created = 0;
    let updated = 0;
    tx(db, () => {
      for (const rec of records) {
        const note = typeof rec.note === 'string' && rec.note.trim() ? rec.note.trim().slice(0, 200) : null;
        upsert.run(Number(rec.student_id), date, rec.status, note);
        existing.has(Number(rec.student_id)) ? updated++ : created++;
      }
    });
    res.json({ ok: true, date, created, updated });
  });

  return r;
}
