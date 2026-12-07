import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { ensureInitialData } from '../src/seed.js';
import { createApp } from '../src/app.js';
import { addDays, todayStr } from '../src/utils.js';

let server, base, db;
let profToken, parentToken, parent2Token;

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data, headers: res.headers };
}
const login = async (username, password, role) =>
  (await call('POST', '/api/auth/login', { body: { username, password, role } }));

before(async () => {
  process.env.JWT_SECRET = 'test-secret';
  db = openDb(':memory:');
  ensureInitialData(db);
  const app = createApp(db);
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  profToken = (await login('professor', 'prof123')).data.token;
  parentToken = (await login('STU001', 'parent123')).data.token;
  parent2Token = (await login('stu002', 'parent123')).data.token; // case-insensitive
});
after(() => server.close());

test('seed data: 40 students with attendance history', () => {
  assert.equal(db.prepare('SELECT COUNT(*) c FROM students').get().c, 40);
  assert.ok(db.prepare('SELECT COUNT(*) c FROM attendance').get().c > 1000);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM users WHERE role='parent'").get().c, 40);
});

test('auth: bad credentials, role mismatch and missing token are rejected', async () => {
  assert.equal((await login('professor', 'wrong')).status, 401);
  assert.equal((await login('professor', 'prof123', 'parent')).status, 401);
  assert.equal((await login('STU001', 'parent123', 'professor')).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { body: {} })).status, 400);
  assert.equal((await call('GET', '/api/students')).status, 401);
  assert.equal((await call('GET', '/api/students', { token: 'garbage' })).status, 401);
});

test('roles: parent cannot use professor APIs, professor cannot use parent APIs', async () => {
  for (const p of ['/api/students', '/api/dashboard', '/api/attendance?date=2026-01-01', '/api/reports/daily?date=2026-01-01'])
    assert.equal((await call('GET', p, { token: parentToken })).status, 403, p);
  assert.equal((await call('GET', '/api/parent/overview', { token: profToken })).status, 403);
});

test('dashboard: counts add up to 40', async () => {
  const { status, data } = await call('GET', '/api/dashboard', { token: profToken });
  assert.equal(status, 200);
  assert.equal(data.totalStudents, 40);
  const c = data.counts;
  assert.equal(c.present + c.late + c.absent + c.unmarked, 40);
  assert.ok(data.trend.length > 5 && data.departments.length === 4);
});

test('students: validation errors', async () => {
  const r = await call('POST', '/api/students', { token: profToken, body: { student_code: '!', name: '', year: 9, parent_phone: '123' } });
  assert.equal(r.status, 400);
  assert.ok(r.data.fields.student_code && r.data.fields.name && r.data.fields.year && r.data.fields.parent_phone);
});

test('students: add, duplicate ID, edit, search/filter, delete (cascades)', async () => {
  const body = { student_code: 'NEW001', name: 'Test Student', department: 'Computer Science', year: 2, parent_name: 'Test Parent', parent_phone: '+91 98765 43210', parent_email: 'tp@example.com' };
  const created = await call('POST', '/api/students', { token: profToken, body });
  assert.equal(created.status, 201);
  assert.equal(created.data.student.parent_phone, '9876543210');
  const id = created.data.student.id;

  assert.equal((await call('POST', '/api/students', { token: profToken, body })).status, 409);
  assert.equal((await call('POST', '/api/students', { token: profToken, body: { ...body, student_code: 'new001' } })).status, 409);

  // New parent account works with the default password
  assert.equal((await login('NEW001', 'parent123', 'parent')).status, 200);

  const edited = await call('PUT', `/api/students/${id}`, { token: profToken, body: { ...body, name: 'Renamed Student', year: 3, parent_password: 'secret99' } });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.student.name, 'Renamed Student');
  assert.equal((await login('NEW001', 'parent123')).status, 401);
  assert.equal((await login('NEW001', 'secret99')).status, 200);

  const found = await call('GET', '/api/students?search=renamed', { token: profToken });
  assert.equal(found.data.total, 1);
  const dept = await call('GET', '/api/students?department=Mechanical%20Engineering&year=3', { token: profToken });
  assert.equal(dept.data.total, 10);

  // attendance then delete -> cascade
  await call('PUT', '/api/attendance', { token: profToken, body: { date: todayStr(), records: [{ student_id: id, status: 'Present' }] } });
  assert.equal((await call('DELETE', `/api/students/${id}`, { token: profToken })).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM attendance WHERE student_id = ?').get(id).c, 0);
  assert.equal((await login('NEW001', 'secret99')).status, 401);
  assert.equal((await call('DELETE', `/api/students/${id}`, { token: profToken })).status, 404);
  assert.equal((await call('GET', '/api/students', { token: profToken })).data.total, 40);
});

test('attendance: mark, edit in place, no duplicates, validation', async () => {
  const date = addDays(todayStr(), -200);
  const students = (await call('GET', '/api/students', { token: profToken })).data.students;

  let day = await call('GET', `/api/attendance?date=${date}`, { token: profToken });
  assert.equal(day.data.counts.unmarked, 40);
  assert.equal(day.data.alreadySaved, false);

  const records = students.map((s, i) => ({ student_id: s.id, status: i % 5 === 0 ? 'Absent' : i % 7 === 0 ? 'Late' : 'Present' }));
  let save = await call('PUT', '/api/attendance', { token: profToken, body: { date, records } });
  assert.equal(save.status, 200);
  assert.deepEqual([save.data.created, save.data.updated], [40, 0]);

  // Edit: save again with a changed status -> updates, never duplicates
  records[0].status = 'Present';
  save = await call('PUT', '/api/attendance', { token: profToken, body: { date, records } });
  assert.deepEqual([save.data.created, save.data.updated], [0, 40]);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM attendance WHERE date = ?').get(date).c, 40);
  day = await call('GET', `/api/attendance?date=${date}`, { token: profToken });
  assert.equal(day.data.records[0].status, 'Present');
  assert.equal(day.data.alreadySaved, true);

  // duplicate in one payload, bad status, bad date, future date, unknown student, empty
  const s0 = students[0].id;
  const dup = await call('PUT', '/api/attendance', { token: profToken, body: { date, records: [{ student_id: s0, status: 'Present' }, { student_id: s0, status: 'Absent' }] } });
  assert.equal(dup.status, 400);
  assert.match(dup.data.error, /Duplicate/);
  assert.equal((await call('PUT', '/api/attendance', { token: profToken, body: { date, records: [{ student_id: s0, status: 'Sleeping' }] } })).status, 400);
  assert.equal((await call('PUT', '/api/attendance', { token: profToken, body: { date: 'nope', records } })).status, 400);
  assert.equal((await call('PUT', '/api/attendance', { token: profToken, body: { date: addDays(todayStr(), 3), records } })).status, 400);
  assert.equal((await call('PUT', '/api/attendance', { token: profToken, body: { date, records: [{ student_id: 99999, status: 'Present' }] } })).status, 404);
  assert.equal((await call('PUT', '/api/attendance', { token: profToken, body: { date, records: [] } })).status, 400);
  // failed batch must not have changed anything
  assert.equal(db.prepare('SELECT COUNT(*) c FROM attendance WHERE date = ?').get(date).c, 40);
  // DB-level guarantee as well
  assert.throws(() => db.prepare("INSERT INTO attendance (student_id, date, status) VALUES (?, ?, 'Present')").run(s0, date));
});

test('parent portal: only sees own child; cannot override with params', async () => {
  const o1 = await call('GET', '/api/parent/overview', { token: parentToken });
  const o2 = await call('GET', '/api/parent/overview?student_id=2&studentId=2', { token: parentToken });
  assert.equal(o1.status, 200);
  assert.equal(o1.data.student.student_code, 'STU001');
  assert.equal(o2.data.student.student_code, 'STU001');
  const other = await call('GET', '/api/parent/overview', { token: parent2Token });
  assert.equal(other.data.student.student_code, 'STU002');

  const h = await call('GET', '/api/parent/history?student_id=2&page=1&pageSize=10', { token: parentToken });
  assert.equal(h.status, 200);
  assert.equal(h.data.records.length, 10);
  const h1 = db.prepare("SELECT COUNT(*) c FROM attendance a JOIN students s ON s.id=a.student_id WHERE s.student_code='STU001'").get().c;
  assert.equal(h.data.total, h1);

  assert.equal(o1.data.trend.length, 6);
  assert.ok(o1.data.overall.total > 30);
  assert.equal((await call('GET', '/api/parent/history?status=Bogus', { token: parentToken })).status, 400);
  assert.equal((await call('GET', '/api/parent/overview?month=2026-13', { token: parentToken })).status, 400);
});

test('reports: daily / weekly / monthly / student-wise + CSV and Excel export', async () => {
  const d = (await call('GET', '/api/dashboard', { token: profToken })).data.date;
  const daily = await call('GET', `/api/reports/daily?date=${d}`, { token: profToken });
  assert.equal(daily.status, 200);
  assert.equal(daily.data.rows.length, 40);

  const weekly = await call('GET', `/api/reports/weekly?date=${d}`, { token: profToken });
  assert.equal(weekly.data.rows.length, 40);
  const month = d.slice(0, 7);
  const monthly = await call('GET', `/api/reports/monthly?month=${month}`, { token: profToken });
  assert.equal(monthly.data.rows.length, 40);
  assert.ok(monthly.data.summary.total > 0);

  const one = await call('GET', `/api/reports/student?student_id=1&from=${addDays(d, -30)}&to=${d}`, { token: profToken });
  assert.equal(one.status, 200);
  assert.equal(one.data.student.student_code, 'STU001');
  const all = await call('GET', `/api/reports/student?from=${addDays(d, -30)}&to=${d}`, { token: profToken });
  assert.equal(all.data.rows.length, 40);

  const csv = await call('GET', `/api/reports/monthly?month=${month}&format=csv`, { token: profToken });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.match(csv.headers.get('content-disposition'), /\.csv/);
  assert.match(csv.data, /Student ID,Name,Department/);
  assert.equal(csv.data.trim().split(/\r?\n/).length, 40 + 5);

  const xlsx = await fetch(`${base}/api/reports/weekly?date=${d}&format=xlsx`, { headers: { Authorization: `Bearer ${profToken}` } });
  assert.equal(xlsx.status, 200);
  const buf = Buffer.from(await xlsx.arrayBuffer());
  assert.equal(buf.subarray(0, 2).toString(), 'PK'); // valid zip/xlsx container

  assert.equal((await call('GET', '/api/reports/nonsense', { token: profToken })).status, 400);
  assert.equal((await call('GET', '/api/reports/daily?date=bad', { token: profToken })).status, 400);
  assert.equal((await call('GET', '/api/reports/monthly?month=2026-99', { token: profToken })).status, 400);
});

test('change password', async () => {
  assert.equal((await call('POST', '/api/auth/change-password', { token: parentToken, body: { currentPassword: 'bad', newPassword: 'newpass1' } })).status, 400);
  assert.equal((await call('POST', '/api/auth/change-password', { token: parentToken, body: { currentPassword: 'parent123', newPassword: '123' } })).status, 400);
  assert.equal((await call('POST', '/api/auth/change-password', { token: parentToken, body: { currentPassword: 'parent123', newPassword: 'newpass1' } })).status, 200);
  assert.equal((await login('STU001', 'newpass1')).status, 200);
  assert.equal((await login('STU001', 'parent123')).status, 401);
});
