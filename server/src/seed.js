import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { addDays, todayStr, tx } from './utils.js';

export const DEFAULT_PARENT_PASSWORD = 'parent123';
export const DEFAULT_PROFESSOR = { username: 'professor', password: 'prof123', name: 'Prof. Ramesh Iyer' };

// [name, parent name, department, year]
const STUDENTS = [
  ['Aarav Sharma', 'Rajesh Sharma', 'Computer Science', 3],
  ['Ananya Iyer', 'Subramanian Iyer', 'Computer Science', 3],
  ['Arjun Reddy', 'Venkat Reddy', 'Computer Science', 3],
  ['Diya Nair', 'Gopalakrishnan Nair', 'Computer Science', 3],
  ['Ishaan Gupta', 'Anil Gupta', 'Computer Science', 3],
  ['Kavya Menon', 'Sunil Menon', 'Computer Science', 3],
  ['Rohan Verma', 'Sanjay Verma', 'Computer Science', 3],
  ['Meera Krishnan', 'Balasubramanian Krishnan', 'Computer Science', 3],
  ['Vihaan Patel', 'Hitesh Patel', 'Computer Science', 3],
  ['Sneha Pillai', 'Mohanan Pillai', 'Computer Science', 3],
  ['Aditya Rao', 'Srinivas Rao', 'Computer Science', 3],
  ['Priya Natarajan', 'Natarajan Chandran', 'Computer Science', 3],
  ['Karthik Subramanian', 'Subramanian Murthy', 'Information Technology', 3],
  ['Lakshmi Narayanan', 'Narayanan Swamy', 'Information Technology', 3],
  ['Siddharth Joshi', 'Prakash Joshi', 'Information Technology', 3],
  ['Pooja Deshmukh', 'Vilas Deshmukh', 'Information Technology', 3],
  ['Harish Kumar', 'Muthu Kumar', 'Information Technology', 3],
  ['Nandini Raghavan', 'Raghavan Pillai', 'Information Technology', 3],
  ['Varun Malhotra', 'Deepak Malhotra', 'Information Technology', 3],
  ['Shruti Bhat', 'Ganesh Bhat', 'Information Technology', 3],
  ['Manoj Selvam', 'Selvam Arumugam', 'Information Technology', 3],
  ['Tanvi Kulkarni', 'Mahesh Kulkarni', 'Information Technology', 3],
  ['Rahul Chatterjee', 'Subir Chatterjee', 'Electronics & Communication', 3],
  ['Divya Bhaskaran', 'Bhaskaran Nair', 'Electronics & Communication', 3],
  ['Suresh Babu', 'Babu Rajan', 'Electronics & Communication', 3],
  ['Anjali Mishra', 'Ramesh Mishra', 'Electronics & Communication', 3],
  ['Naveen Chandrasekar', 'Chandrasekar Ramu', 'Electronics & Communication', 3],
  ['Ritika Singh', 'Harpreet Singh', 'Electronics & Communication', 3],
  ['Gautham Prasad', 'Prasad Venkatesh', 'Electronics & Communication', 3],
  ['Swathi Ramesh', 'Ramesh Kannan', 'Electronics & Communication', 3],
  ['Abhishek Banerjee', 'Tapan Banerjee', 'Mechanical Engineering', 3],
  ['Aishwarya Lakshmanan', 'Lakshmanan Pandian', 'Mechanical Engineering', 3],
  ['Dinesh Karthikeyan', 'Karthikeyan Mani', 'Mechanical Engineering', 3],
  ['Nisha Thomas', 'Thomas Mathew', 'Mechanical Engineering', 3],
  ['Pranav Hegde', 'Ravi Hegde', 'Mechanical Engineering', 3],
  ['Sowmya Venkataraman', 'Venkataraman Iyengar', 'Mechanical Engineering', 3],
  ['Yash Agarwal', 'Mukesh Agarwal', 'Mechanical Engineering', 3],
  ['Bhavana Murugan', 'Murugan Annamalai', 'Mechanical Engineering', 3],
  ['Imran Sheikh', 'Farooq Sheikh', 'Mechanical Engineering', 3],
  ['Janani Shankar', 'Shankar Narayan', 'Mechanical Engineering', 3],
];

// Deterministic PRNG so the demo data is the same every time.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createProfessor(db, { username, password, name } = DEFAULT_PROFESSOR) {
  db.prepare("INSERT INTO users (username, password_hash, role, name) VALUES (?, ?, 'professor', ?)").run(
    username,
    bcrypt.hashSync(password, 10),
    name,
  );
}

export function seedDemoData(db, { days = 75 } = {}) {
  const rand = mulberry32(20261206);
  const parentHash = bcrypt.hashSync(DEFAULT_PARENT_PASSWORD, 10);
  const today = todayStr();

  tx(db, () => {
    createProfessor(db);

    const insStudent = db.prepare(
      `INSERT INTO students (student_code, name, department, year, parent_name, parent_phone, parent_email)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const insUser = db.prepare(
      "INSERT INTO users (username, password_hash, role, name, student_id) VALUES (?, ?, 'parent', ?, ?)",
    );

    const ids = [];
    STUDENTS.forEach(([name, parent, dept, year], i) => {
      const code = `STU${String(i + 1).padStart(3, '0')}`;
      const phone = `${['98', '97', '99', '94', '90'][i % 5]}${String(40000000 + i * 1379143 + 1111).slice(0, 8)}`;
      const email = `${parent.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`;
      const { lastInsertRowid } = insStudent.run(code, name, dept, year, parent, phone, email);
      insUser.run(code, parentHash, parent, Number(lastInsertRowid));
      ids.push(Number(lastInsertRowid));
    });

    // Per-student attendance propensity; a handful are deliberately low so the
    // dashboard has "at risk" students to show.
    const lowIdx = new Set([4, 16, 24, 32, 38]);
    const base = ids.map((_, i) => (lowIdx.has(i) ? 0.55 + rand() * 0.17 : 0.8 + rand() * 0.19));

    const insAtt = db.prepare('INSERT INTO attendance (student_id, date, status) VALUES (?, ?, ?)');
    let dayCount = 0;
    for (let n = days; n >= 0; n--) {
      const date = addDays(today, -n);
      const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) continue; // no weekend classes
      dayCount++;
      if (dayCount % 23 === 7) continue; // a couple of holidays
      ids.forEach((id, i) => {
        const r = rand();
        const status = r < 0.05 ? 'Late' : r < base[i] ? 'Present' : 'Absent';
        insAtt.run(id, date, status);
      });
    }
  });
}

export function ensureInitialData(db) {
  const { c } = db.prepare('SELECT COUNT(*) AS c FROM users').get();
  if (c > 0) return;
  if (process.env.AUTO_SEED === 'false') {
    createProfessor(db, {
      username: process.env.PROFESSOR_USERNAME || DEFAULT_PROFESSOR.username,
      password: process.env.PROFESSOR_PASSWORD || DEFAULT_PROFESSOR.password,
      name: process.env.PROFESSOR_NAME || DEFAULT_PROFESSOR.name,
    });
  } else {
    seedDemoData(db);
  }
}

// CLI: node src/seed.js --reset
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = openDb();
  if (process.argv.includes('--reset')) {
    db.exec('DELETE FROM attendance; DELETE FROM users; DELETE FROM students;');
    db.exec("DELETE FROM sqlite_sequence WHERE name IN ('attendance','users','students')");
  }
  ensureInitialData(db);
  const s = db.prepare('SELECT COUNT(*) c FROM students').get().c;
  const a = db.prepare('SELECT COUNT(*) c FROM attendance').get().c;
  console.log(`Seeded: ${s} students, ${a} attendance records.`);
  console.log(`Professor login: ${DEFAULT_PROFESSOR.username} / ${DEFAULT_PROFESSOR.password}`);
  console.log(`Parent login:    STU001 / ${DEFAULT_PARENT_PASSWORD}`);
}
