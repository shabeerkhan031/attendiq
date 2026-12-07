import { Router } from 'express';
import ExcelJS from 'exceljs';
import { HttpError, addDays, isDate, isMonth, monthRange, pct, requireDate, todayStr, weekRange, weekdayName } from '../utils.js';

const SUMMARY_COLUMNS = ['Student ID', 'Name', 'Department', 'Year', 'Present', 'Late', 'Absent', 'Sessions', 'Attendance %'];

function totals(rows) {
  const t = { present: 0, late: 0, absent: 0, total: 0 };
  for (const r of rows) {
    t.present += r.present;
    t.late += r.late;
    t.absent += r.absent;
    t.total += r.total;
  }
  return { ...t, percentage: pct(t.present, t.late, t.total) };
}

function dayBreakdown(db, from, to, studentId) {
  const sql = `SELECT date, SUM(status='Present') AS present, SUM(status='Late') AS late,
                      SUM(status='Absent') AS absent, COUNT(*) AS total
               FROM attendance WHERE date BETWEEN ? AND ? ${studentId ? 'AND student_id = ?' : ''}
               GROUP BY date ORDER BY date`;
  const params = studentId ? [from, to, studentId] : [from, to];
  return db.prepare(sql).all(...params).map((d) => ({
    ...d,
    day: weekdayName(d.date),
    percentage: pct(d.present, d.late, d.total),
  }));
}

function perStudentRows(db, from, to) {
  return db
    .prepare(
      `SELECT s.id, s.student_code, s.name, s.department, s.year,
              COALESCE(SUM(a.status='Present'),0) AS present, COALESCE(SUM(a.status='Late'),0) AS late,
              COALESCE(SUM(a.status='Absent'),0) AS absent, COUNT(a.id) AS total
       FROM students s LEFT JOIN attendance a ON a.student_id = s.id AND a.date BETWEEN ? AND ?
       GROUP BY s.id ORDER BY s.student_code`,
    )
    .all(from, to)
    .map((r) => ({ ...r, percentage: pct(r.present, r.late, r.total) }));
}

function summaryTable(rows) {
  return {
    columns: SUMMARY_COLUMNS,
    tableRows: rows.map((r) => [
      r.student_code, r.name, r.department, r.year, r.present, r.late, r.absent, r.total,
      r.percentage == null ? '—' : `${r.percentage}%`,
    ]),
  };
}

export function buildReport(db, type, q) {
  if (type === 'daily') {
    const date = requireDate(q.date);
    const rows = db
      .prepare(
        `SELECT s.id, s.student_code, s.name, s.department, s.year, a.status
         FROM students s LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
         ORDER BY s.student_code`,
      )
      .all(date)
      .map((r) => ({ ...r }));
    const t = { present: 0, late: 0, absent: 0, total: 0 };
    for (const r of rows) {
      if (r.status === 'Present') t.present++;
      else if (r.status === 'Late') t.late++;
      else if (r.status === 'Absent') t.absent++;
      if (r.status) t.total++;
    }
    return {
      type, title: `Daily Attendance Report — ${date} (${weekdayName(date)})`, from: date, to: date,
      summary: { ...t, percentage: pct(t.present, t.late, t.total), unmarked: rows.length - t.total },
      days: dayBreakdown(db, date, date),
      rows,
      columns: ['Student ID', 'Name', 'Department', 'Year', 'Status'],
      tableRows: rows.map((r) => [r.student_code, r.name, r.department, r.year, r.status || 'Not marked']),
      filename: `attendance-daily-${date}`,
    };
  }

  if (type === 'weekly' || type === 'monthly' || (type === 'student' && !q.student_id)) {
    let from, to, title;
    if (type === 'weekly') {
      ({ from, to } = weekRange(requireDate(q.date)));
      title = `Weekly Attendance Report — ${from} to ${to}`;
    } else if (type === 'monthly') {
      if (!isMonth(q.month)) throw new HttpError(400, 'month must be YYYY-MM');
      ({ from, to } = monthRange(q.month));
      title = `Monthly Attendance Report — ${q.month}`;
    } else {
      from = requireDate(q.from, 'from');
      to = requireDate(q.to, 'to');
      if (from > to) throw new HttpError(400, '"from" must be on or before "to"');
      title = `Student-wise Attendance Report — ${from} to ${to}`;
    }
    const rows = perStudentRows(db, from, to);
    return {
      type, title, from, to,
      summary: totals(rows),
      days: dayBreakdown(db, from, to),
      rows,
      ...summaryTable(rows),
      filename: `attendance-${type}-${from}_to_${to}`,
    };
  }

  if (type === 'student') {
    const sid = Number(q.student_id);
    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(sid);
    if (!student) throw new HttpError(404, 'Student not found');
    const to = q.to ? requireDate(q.to, 'to') : todayStr();
    const from = q.from ? requireDate(q.from, 'from') : addDays(to, -29);
    if (from > to) throw new HttpError(400, '"from" must be on or before "to"');
    const records = db
      .prepare('SELECT date, status, note FROM attendance WHERE student_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC')
      .all(sid, from, to)
      .map((r) => ({ ...r, day: weekdayName(r.date) }));
    const t = { present: 0, late: 0, absent: 0, total: records.length };
    for (const r of records) t[r.status.toLowerCase()]++;
    return {
      type, title: `Attendance Report — ${student.name} (${student.student_code}), ${from} to ${to}`,
      from, to, student: { ...student },
      summary: { ...t, percentage: pct(t.present, t.late, t.total) },
      days: dayBreakdown(db, from, to, sid),
      rows: records,
      columns: ['Date', 'Day', 'Status'],
      tableRows: records.map((r) => [r.date, r.day, r.status]),
      filename: `attendance-${student.student_code}-${from}_to_${to}`,
    };
  }

  throw new HttpError(400, 'Unknown report type');
}

// Prevent spreadsheet formula injection when opened in Excel.
const safeCell = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const csvEscape = (v) => {
  const s = String(safeCell(v) ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function toCsv(report) {
  const lines = [
    [report.title],
    [`Generated on ${todayStr()}`],
    [`Overall attendance: ${report.summary.percentage ?? 'n/a'}% (Present ${report.summary.present}, Late ${report.summary.late}, Absent ${report.summary.absent})`],
    [],
    report.columns,
    ...report.tableRows,
  ];
  return '﻿' + lines.map((l) => l.map(csvEscape).join(',')).join('\r\n');
}

async function toXlsx(report) {
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const ws = wb.addWorksheet('Attendance');
  ws.addRow([report.title]).font = { bold: true, size: 14, color: { argb: 'FF1E40AF' } };
  ws.addRow([
    `Overall attendance: ${report.summary.percentage ?? 'n/a'}% — Present ${report.summary.present}, Late ${report.summary.late}, Absent ${report.summary.absent}`,
  ]);
  ws.addRow([]);
  const header = ws.addRow(report.columns);
  header.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    c.alignment = { vertical: 'middle' };
  });
  for (const row of report.tableRows) {
    const xr = ws.addRow(row.map(safeCell));
    const statusIdx = report.columns.indexOf('Status');
    if (statusIdx >= 0) {
      const cell = xr.getCell(statusIdx + 1);
      const colour = { Present: 'FF16A34A', Late: 'FFD97706', Absent: 'FFDC2626' }[cell.value];
      if (colour) cell.font = { bold: true, color: { argb: colour } };
    }
  }
  ws.columns.forEach((col, i) => {
    const longest = Math.max(report.columns[i]?.length ?? 8, ...report.tableRows.map((r) => String(r[i] ?? '').length));
    col.width = Math.min(Math.max(longest + 3, 10), 40);
  });
  ws.views = [{ state: 'frozen', ySplit: 4 }];
  return wb.xlsx.writeBuffer();
}

export function reportRoutes(db) {
  const r = Router();

  r.get('/:type', async (req, res, next) => {
    try {
    const report = buildReport(db, req.params.type, req.query);
    const format = req.query.format || 'json';
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${report.filename}.csv"`);
      return res.send(toCsv(report));
    }
    if (format === 'xlsx') {
      const buf = await toXlsx(report);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${report.filename}.xlsx"`);
      return res.send(Buffer.from(buf));
    }
    if (format !== 'json') throw new HttpError(400, 'format must be json, csv or xlsx');
    res.json(report);
    } catch (e) {
      next(e);
    }
  });

  return r;
}

export { isDate };
