import { Router } from 'express';
import { addDays, isDate, pct, todayStr, HttpError } from '../utils.js';

export function dashboardRoutes(db) {
  const r = Router();

  r.get('/', (req, res) => {
    const today = todayStr();
    let date = req.query.date;
    if (date !== undefined && !isDate(date)) throw new HttpError(400, 'Invalid date');
    if (!date) {
      // Default: today if it has records, otherwise the most recent session.
      const hasToday = db.prepare('SELECT 1 FROM attendance WHERE date = ? LIMIT 1').get(today);
      const latest = db.prepare('SELECT MAX(date) AS d FROM attendance').get().d;
      date = hasToday ? today : latest || today;
    }

    const totalStudents = db.prepare('SELECT COUNT(*) AS c FROM students').get().c;
    const counts = { Present: 0, Late: 0, Absent: 0 };
    for (const row of db.prepare('SELECT status, COUNT(*) AS c FROM attendance WHERE date = ? GROUP BY status').all(date))
      counts[row.status] = row.c;
    const marked = counts.Present + counts.Late + counts.Absent;

    // Last 14 sessions up to and including `date`.
    const trend = db
      .prepare(
        `SELECT date,
                SUM(status='Present') AS present, SUM(status='Late') AS late, SUM(status='Absent') AS absent,
                COUNT(*) AS total
         FROM attendance WHERE date <= ? GROUP BY date ORDER BY date DESC LIMIT 14`,
      )
      .all(date)
      .reverse()
      .map((d) => ({ ...d, percentage: pct(d.present, d.late, d.total) }));

    // 30-day window for department / distribution / at-risk views.
    const from = addDays(date, -29);
    const perStudent = db
      .prepare(
        `SELECT s.id, s.student_code, s.name, s.department, s.parent_name, s.parent_phone,
                SUM(a.status='Present') AS present, SUM(a.status='Late') AS late,
                SUM(a.status='Absent') AS absent, COUNT(a.id) AS total
         FROM students s LEFT JOIN attendance a
           ON a.student_id = s.id AND a.date BETWEEN ? AND ?
         GROUP BY s.id ORDER BY s.student_code`,
      )
      .all(from, date)
      .map((s) => ({ ...s, percentage: pct(s.present ?? 0, s.late ?? 0, s.total) }));

    const deptMap = new Map();
    for (const s of perStudent) {
      const d = deptMap.get(s.department) || { department: s.department, attended: 0, total: 0, students: 0 };
      d.attended += (s.present ?? 0) + (s.late ?? 0);
      d.total += s.total;
      d.students++;
      deptMap.set(s.department, d);
    }
    const departments = [...deptMap.values()].map((d) => ({
      department: d.department,
      students: d.students,
      percentage: d.total ? Math.round((d.attended / d.total) * 1000) / 10 : null,
    }));

    const buckets = [
      { label: 'Below 60%', min: 0, max: 60, count: 0 },
      { label: '60–74%', min: 60, max: 75, count: 0 },
      { label: '75–84%', min: 75, max: 85, count: 0 },
      { label: '85–94%', min: 85, max: 95, count: 0 },
      { label: '95–100%', min: 95, max: 101, count: 0 },
    ];
    for (const s of perStudent) {
      if (s.percentage == null) continue;
      const b = buckets.find((x) => s.percentage >= x.min && s.percentage < x.max);
      if (b) b.count++;
    }

    const atRisk = perStudent
      .filter((s) => s.percentage != null && s.total >= 5 && s.percentage < 75)
      .sort((a, b) => a.percentage - b.percentage)
      .slice(0, 8)
      .map(({ id, student_code, name, percentage, parent_phone, parent_name }) => ({
        id, student_code, name, percentage, parent_phone, parent_name,
      }));

    const absentList = db
      .prepare(
        `SELECT s.id, s.student_code, s.name, s.parent_name, s.parent_phone
         FROM attendance a JOIN students s ON s.id = a.student_id
         WHERE a.date = ? AND a.status = 'Absent' ORDER BY s.name`,
      )
      .all(date)
      .map((x) => ({ ...x }));

    res.json({
      date,
      isToday: date === today,
      today,
      totalStudents,
      counts: { present: counts.Present, late: counts.Late, absent: counts.Absent, unmarked: Math.max(totalStudents - marked, 0) },
      percentage: pct(counts.Present, counts.Late, marked),
      trend,
      departments,
      distribution: buckets.map(({ label, count }) => ({ label, count })),
      atRisk,
      absentList,
    });
  });

  return r;
}
