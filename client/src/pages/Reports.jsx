import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { api, downloadFile, qs } from '../api.js';
import { ChartTip, Empty, ErrorBox, PctBar, Spinner, StatCard, StatusBadge, useAsync, useToast } from '../components/ui.jsx';
import { COLORS, addDays, fmtMonth, fmtShort } from '../util.js';
import { CheckCircle2, Clock, Percent, UserX } from 'lucide-react';

const TABS = [['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['student', 'Student-wise']];

export default function Reports() {
  const toast = useToast();
  const meta = useAsync(() => api.get('/meta'), []);
  const today = meta.data?.today;
  if (!today) return meta.error ? <ErrorBox message={meta.error.message} onRetry={meta.reload} /> : <Spinner />;
  return <ReportsInner today={today} toast={toast} />;
}

function ReportsInner({ today, toast }) {
  const [tab, setTab] = useState('daily');
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const [studentId, setStudentId] = useState('');
  const [busy, setBusy] = useState('');

  const students = useAsync(() => api.get('/students'), []);

  const params = {
    daily: { date }, weekly: { date }, monthly: { month },
    student: { student_id: studentId, from, to },
  }[tab];
  const invalid = tab === 'student' && from > to;
  const key = JSON.stringify([tab, params]);
  const { data, loading, error, reload } = useAsync(
    () => (invalid ? Promise.resolve(null) : api.get(`/reports/${tab}${qs(params)}`)), [key]);

  const exportAs = async (format) => {
    setBusy(format);
    try {
      await downloadFile(`/reports/${tab}${qs({ ...params, format })}`, `${data?.filename || 'attendance-report'}.${format}`);
      toast.success(`${format === 'csv' ? 'CSV' : 'Excel'} report downloaded`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const perStudent = data && ['weekly', 'monthly'].includes(tab) || (data && tab === 'student' && !studentId);
  const s = data?.summary;

  return (
    <>
      <div className="page-head">
        <div><h2>Reports</h2><p>Review attendance by day, week, month or student, and export to CSV or Excel.</p></div>
        <div className="toolbar">
          <button className="btn" onClick={() => exportAs('csv')} disabled={!data || !!busy}>
            {busy === 'csv' ? <Loader2 size={16} style={{ animation: 'spin .7s linear infinite' }} /> : <FileText size={16} />} Export CSV</button>
          <button className="btn btn-primary" onClick={() => exportAs('xlsx')} disabled={!data || !!busy}>
            {busy === 'xlsx' ? <Loader2 size={16} style={{ animation: 'spin .7s linear infinite' }} /> : <FileSpreadsheet size={16} />} Export Excel</button>
        </div>
      </div>

      <div className="card card-pad">
        <div className="toolbar" style={{ justifyContent: 'space-between' }}>
          <div className="tabs" role="tablist">
            {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{label}</button>)}
          </div>
          <div className="toolbar">
            {(tab === 'daily' || tab === 'weekly') && (
              <label className="toolbar muted" style={{ gap: 8 }}>{tab === 'weekly' ? 'Week containing' : 'Date'}
                <input type="date" className="input" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
            )}
            {tab === 'monthly' && (
              <label className="toolbar muted" style={{ gap: 8 }}>Month
                <input type="month" className="input" value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
            )}
            {tab === 'student' && (
              <>
                <select className="select" value={studentId} onChange={(e) => setStudentId(e.target.value)} aria-label="Student">
                  <option value="">All students (summary)</option>
                  {students.data?.students.map((x) => <option key={x.id} value={x.id}>{x.student_code} · {x.name}</option>)}
                </select>
                <input type="date" className="input" style={{ width: 'auto' }} value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} aria-label="From date" />
                <span className="muted">to</span>
                <input type="date" className="input" style={{ width: 'auto' }} value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} aria-label="To date" />
              </>
            )}
          </div>
        </div>
      </div>

      {invalid ? <div className="banner banner-warn mt">The "from" date must be on or before the "to" date.</div>
        : error ? <div className="mt"><ErrorBox message={error.message} onRetry={reload} /></div>
        : !data ? <Spinner /> : (
          <div style={{ opacity: loading ? 0.6 : 1 }}>
            <h3 style={{ margin: '22px 0 14px' }}>{tab === 'monthly' ? `Monthly Attendance Report — ${fmtMonth(month)}` : data.title}</h3>
            <div className="grid g-4">
              <StatCard icon={CheckCircle2} tone="green" label="Present" value={s.present} />
              <StatCard icon={Clock} tone="amber" label="Late" value={s.late} />
              <StatCard icon={UserX} tone="red" label="Absent" value={s.absent} />
              <StatCard icon={Percent} tone="blue" label="Attendance" value={s.percentage == null ? '—' : `${s.percentage}%`}
                hint={s.unmarked ? `${s.unmarked} not marked` : `${s.total} records`} />
            </div>

            {data.days.length > 1 && (
              <div className="card mt">
                <div className="card-head"><div><h3>Day-by-day breakdown</h3><div className="sub">Present / Late / Absent per class session</div></div></div>
                <div className="card-body">
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={data.days} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="#eef2f8" vertical={false} />
                      <XAxis dataKey="date" tickFormatter={fmtShort} tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={14} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} />
                      <Tooltip content={<ChartTip labelFormatter={fmtShort} />} cursor={{ fill: '#f1f5fb' }} />
                      <Bar dataKey="present" name="Present" stackId="a" fill={COLORS.Present} />
                      <Bar dataKey="late" name="Late" stackId="a" fill={COLORS.Late} />
                      <Bar dataKey="absent" name="Absent" stackId="a" fill={COLORS.Absent} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                  <div className="legend">
                    <span><i style={{ background: COLORS.Present }} />Present</span>
                    <span><i style={{ background: COLORS.Late }} />Late</span>
                    <span><i style={{ background: COLORS.Absent }} />Absent</span>
                  </div>
                </div>
              </div>
            )}

            <div className="card mt">
              <div className="card-head"><div><h3>{tab === 'daily' ? 'Class register' : tab === 'student' && studentId ? 'Attendance records' : 'Student-wise summary'}</h3>
                <div className="sub">{data.tableRows.length} rows</div></div></div>
              <div className="card-body" style={{ padding: 0, marginTop: 12 }}>
                {data.tableRows.length === 0 ? <Empty title="No records in this period" /> : (
                  <div className="table-wrap" style={{ maxHeight: 560, overflow: 'auto' }}>
                    <table className="table">
                      <thead><tr>{data.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                      <tbody>
                        {data.rows.map((r, i) => (
                          <tr key={i}>
                            {tab === 'daily' && <>
                              <td><span className="pill">{r.student_code}</span></td><td style={{ fontWeight: 600 }}>{r.name}</td>
                              <td>{r.department}</td><td>Year {r.year}</td><td><StatusBadge status={r.status} /></td></>}
                            {perStudent && <>
                              <td><span className="pill">{r.student_code}</span></td><td style={{ fontWeight: 600 }}>{r.name}</td>
                              <td>{r.department}</td><td>Year {r.year}</td><td>{r.present}</td><td>{r.late}</td><td>{r.absent}</td>
                              <td>{r.total}</td><td><PctBar value={r.percentage} /></td></>}
                            {tab === 'student' && studentId && <>
                              <td>{r.date}</td><td>{r.day}</td><td><StatusBadge status={r.status} /></td></>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
    </>
  );
}
