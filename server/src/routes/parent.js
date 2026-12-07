import { Router } from 'express';
import { HttpError, addDays, isDate, isMonth, monthRange, pct, todayStr, weekdayName } from '../utils.js';

/**
 * Parent portal. The student is ALWAYS taken from the authenticated parent account
 * (req.user.student_id) — no student id is ever accepted from the client, so a parent
 * can only ever read their own child's data.
 */
export function parentRoutes(db) {
  const r = Router();

  r.use((req, _res, next) => {
    if (!req.user.student_id) return next(new HttpError(403, 'No student linked to this account'));
    next();
  });

  const studentOf = (req) => {
    const s = db
      .prepare('SELECT id, student_code, name, department, year FROM students WHERE id = ?')
      .get(req.user.student_id);
    if (!s) throw new HttpError(404, 'Student record not found');
    return { ...s };
  };

  const stats = (sid, from, to) => {
    const row = db
      .prepare(
        `SELECT COALESCE(SUM(status='Present'),0) AS present, COALESCE(SUM(status='Late'),0) AS late,
                COALESCE(SUM(status='Absent'),0) AS absent, COUNT(*) AS total
         FROM attendance WHERE student_id = ? AND date BETWEEN ? AND ?`,
      )
      .get(sid, from, to);
    return { ...row, percentage: pct(row.present, row.late, row.total) };
  };

  r.get('/overview', (req, res) => {
    const student = studentOf(req);
    const today = todayStr();
    const month = req.query.month ?? today.slice(0, 7);
    if (!isMonth(month)) throw new HttpError(400, 'month must be YYYY-MM');

    const todayRec = db.prepare('SELECT date, status FROM attendance WHERE student_id = ? AND date = ?').get(student.id, today);
    const latest = db
      .prepare('SELECT date, status FROM attendance WHERE student_id = ? ORDER BY date DESC LIMIT 1')
      .get(student.id);

    const { from, to } = monthRange(month);
    const days = db
      .prepare('SELECT date, status FROM attendance WHERE student_id = ? AND date BETWEEN ? AND ? ORDER BY date')
      .all(student.id, from, to)
      .map((d) => ({ ...d, day: weekdayName(d.date) }));

    // Last 6 months ending at the requested month.
    const trend = [];
    let [y, m] = month.split('-').map(Number);
    for (let i = 0; i < 6; i++) {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const range = monthRange(key);
      trend.unshift({ month: key, ...stats(student.id, range.from, range.to) });
      m--;
      if (m === 0) { m = 12; y--; }
    }

    res.json({
      student,
      today,
      todayStatus: todayRec ? todayRec.status : null,
      latest: latest ? { ...latest } : null,
      overall: stats(student.id, '0000-01-01', '9999-12-31'),
      month: { month, from, to, ...stats(student.id, from, to), days },
      trend,
    });
  });

  r.get('/history', (req, res) => {
    const student = studentOf(req);
    const { status } = req.query;
    const from = isDate(req.query.from) ? req.query.from : '0000-01-01';
    const to = isDate(req.query.to) ? req.query.to : '9999-12-31';
    if (status && !['Present', 'Absent', 'Late'].includes(status)) throw new HttpError(400, 'Invalid status filter');
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize) || 15, 1), 100);

    const where = 'student_id = ? AND date BETWEEN ? AND ?' + (status ? ' AND status = ?' : '');
    const params = status ? [student.id, from, to, status] : [student.id, from, to];
    const total = db.prepare(`SELECT COUNT(*) AS c FROM attendance WHERE ${where}`).get(...params).c;
    const records = db
      .prepare(`SELECT date, status FROM attendance WHERE ${where} ORDER BY date DESC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, (page - 1) * pageSize)
      .map((d) => ({ ...d, day: weekdayName(d.date) }));

    res.json({
      records, total, page, pageSize, pages: Math.max(Math.ceil(total / pageSize), 1),
      summary: stats(student.id, from, to),
      ...(from === '0000-01-01' ? {} : { from }),
      ...(to === '9999-12-31' ? {} : { to }),
      since: addDays(todayStr(), 0),
    });
  });

  return r;
}
