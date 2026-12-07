export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export const fmtDate = (s, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  s ? new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', opts) : '';

export const fmtLong = (s) => fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const fmtShort = (s) => fmtDate(s, { day: 'numeric', month: 'short' });
export const fmtMonth = (m) =>
  new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const fmtMonthShort = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });

export const addDays = (s, n) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const shiftMonth = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

export const fmtPhone = (p = '') => (p.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : p);
export const pctText = (p) => (p == null ? '—' : `${p}%`);
export const pctColor = (p) => (p == null ? '#cbd5e1' : p >= 85 ? 'var(--c-present)' : p >= 75 ? 'var(--c-late)' : 'var(--c-absent)');

export const YEARS = [1, 2, 3, 4];
export const DEPARTMENTS = [
  'Computer Science',
  'Information Technology',
  'Electronics & Communication',
  'Mechanical Engineering',
  'Civil Engineering',
  'Electrical Engineering',
];
export const COLORS = { Present: '#16a34a', Late: '#f59e0b', Absent: '#ef4444', blue: '#2563eb', blueLight: '#93c5fd' };
