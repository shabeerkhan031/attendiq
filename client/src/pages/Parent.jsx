import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarCheck, CheckCircle2, ChevronLeft, ChevronRight, Clock, History, Percent, UserX } from 'lucide-react';
import { api, qs } from '../api.js';
import { Avatar, ChartTip, Empty, ErrorBox, Spinner, StatCard, StatusBadge, useAsync } from '../components/ui.jsx';
import { COLORS, fmtDate, fmtLong, fmtMonth, fmtMonthShort, shiftMonth } from '../util.js';

const barFill = (p) => (p == null ? '#e2e8f0' : p >= 85 ? '#2563eb' : p >= 75 ? COLORS.Late : COLORS.Absent);

function Calendar({ month, days, today }) {
  const byDate = Object.fromEntries(days.map((d) => [d.date, d.status]));
  const first = new Date(`${month}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  return (
    <div className="cal" role="grid" aria-label={`Attendance calendar for ${fmtMonth(month)}`}>
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div className="dow" key={d}>{d}</div>)}
      {cells.map((n, i) => {
        if (!n) return <div key={i} className="day blank" />;
        const date = `${month}-${String(n).padStart(2, '0')}`;
        const st = byDate[date];
        return (
          <div key={i} className={`day ${st || ''} ${date === today ? 'today' : ''}`} title={st ? `${fmtLong(date)} — ${st}` : fmtLong(date)}>
            {n}{st && <small>{st[0]}</small>}
          </div>
        );
      })}
    </div>
  );
}

export function ParentOverview() {
  const [month, setMonth] = useState('');
  const { data, loading, error, reload } = useAsync(() => api.get(`/parent/overview${qs({ month })}`), [month]);
  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <Spinner />;

  const { student, today, todayStatus, latest, overall, month: m, trend } = data;
  const curMonth = today.slice(0, 7);
  const trendData = trend.map((t) => ({ ...t, label: fmtMonthShort(t.month), pct: t.percentage ?? 0 }));

  return (
    <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
      <div className="hero">
        <Avatar name={student.name} />
        <div>
          <h2>{student.name}</h2>
          <p>{student.student_code} · {student.department} · Year {student.year}</p>
        </div>
        <div className="today-box">
          <small>{todayStatus ? "Today's attendance" : latest ? `Last recorded · ${fmtDate(latest.date, { day: 'numeric', month: 'short' })}` : 'No records yet'}</small>
          {(todayStatus || latest) ? <StatusBadge status={todayStatus || latest.status} /> : <b>—</b>}
          {!todayStatus && latest && <small style={{ marginTop: 4 }}>Today not marked yet</small>}
        </div>
      </div>

      <div className="grid g-4 mt">
        <StatCard icon={Percent} tone="blue" label={`${fmtMonth(m.month)}`} value={m.percentage == null ? '—' : `${m.percentage}%`} hint="Monthly attendance" />
        <StatCard icon={CheckCircle2} tone="green" label="Present" value={m.present} hint="this month" />
        <StatCard icon={Clock} tone="amber" label="Late" value={m.late} hint="this month" />
        <StatCard icon={UserX} tone="red" label="Absent" value={m.absent} hint="this month" />
      </div>

      <div className="grid g-2 mt">
        <div className="card">
          <div className="card-head">
            <div><h3>{fmtMonth(m.month)}</h3><div className="sub">Daily attendance calendar</div></div>
            <div className="date-nav">
              <button className="btn btn-icon btn-sm" aria-label="Previous month" onClick={() => setMonth(shiftMonth(m.month, -1))}><ChevronLeft size={16} /></button>
              <button className="btn btn-icon btn-sm" aria-label="Next month" disabled={m.month >= curMonth} onClick={() => setMonth(shiftMonth(m.month, 1))}><ChevronRight size={16} /></button>
            </div>
          </div>
          <div className="card-body">
            <Calendar month={m.month} days={m.days} today={today} />
            <div className="legend">
              <span><i style={{ background: COLORS.Present }} />Present</span>
              <span><i style={{ background: COLORS.Late }} />Late</span>
              <span><i style={{ background: COLORS.Absent }} />Absent</span>
              <span><i style={{ background: '#e2e8f0' }} />No class / not marked</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-head"><div><h3>Monthly attendance %</h3><div className="sub">Last 6 months · Overall {overall.percentage == null ? '—' : `${overall.percentage}%`}</div></div></div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={270}>
              <BarChart data={trendData} margin={{ top: 14, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#eef2f8" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} unit="%" />
                <Tooltip content={<ChartTip suffix="%" />} cursor={{ fill: '#f1f5fb' }} />
                <Bar dataKey="pct" name="Attendance" radius={[6, 6, 0, 0]} maxBarSize={46} isAnimationActive={false}>
                  {trendData.map((t, i) => <Cell key={i} fill={barFill(t.percentage)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="legend"><span><i style={{ background: '#2563eb' }} />85% or above</span><span><i style={{ background: COLORS.Late }} />75–84%</span><span><i style={{ background: COLORS.Absent }} />Below 75%</span></div>
          </div>
        </div>
      </div>
      <p className="muted" style={{ marginTop: 14, fontSize: 13 }}>Attendance % counts both Present and Late days as attended. Overall record: {overall.present} present, {overall.late} late, {overall.absent} absent across {overall.total} class days.</p>
    </div>
  );
}

export function ParentHistory() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(
    () => api.get(`/parent/history${qs({ from, to, status, page, pageSize: 15 })}`), [from, to, status, page]);

  const onFilter = (setter) => (e) => { setter(e.target.value); setPage(1); };
  const filtered = from || to || status;

  return (
    <>
      <div className="page-head"><div><h2>Attendance history</h2><p>Every recorded class day for your child.</p></div></div>
      {data && (
        <div className="grid g-4" style={{ marginBottom: 18 }}>
          <StatCard icon={CalendarCheck} tone="blue" label="Class days" value={data.summary.total} />
          <StatCard icon={CheckCircle2} tone="green" label="Present" value={data.summary.present} />
          <StatCard icon={Clock} tone="amber" label="Late" value={data.summary.late} />
          <StatCard icon={UserX} tone="red" label="Absent" value={data.summary.absent} hint={data.summary.percentage == null ? '' : `${data.summary.percentage}% attended`} />
        </div>
      )}
      <div className="card">
        <div className="card-pad" style={{ borderBottom: '1px solid var(--line)' }}>
          <div className="toolbar">
            <label className="toolbar muted" style={{ gap: 8 }}>From <input type="date" className="input" style={{ width: 'auto' }} value={from} max={to || undefined} onChange={onFilter(setFrom)} /></label>
            <label className="toolbar muted" style={{ gap: 8 }}>To <input type="date" className="input" style={{ width: 'auto' }} value={to} min={from || undefined} onChange={onFilter(setTo)} /></label>
            <select className="select" value={status} onChange={onFilter(setStatus)} aria-label="Status filter">
              <option value="">All statuses</option><option>Present</option><option>Late</option><option>Absent</option>
            </select>
            {filtered && <button className="btn" onClick={() => { setFrom(''); setTo(''); setStatus(''); setPage(1); }}>Clear</button>}
          </div>
        </div>
        {error ? <div className="card-pad"><ErrorBox message={error.message} onRetry={reload} /></div> : !data ? <Spinner /> : data.records.length === 0 ? (
          <Empty icon={History} title="No records found">{filtered ? 'Try clearing the filters.' : 'Attendance has not been recorded yet.'}</Empty>
        ) : (
          <>
            <div className="table-wrap" style={{ opacity: loading ? 0.6 : 1 }}>
              <table className="table">
                <thead><tr><th>Date</th><th>Day</th><th>Status</th></tr></thead>
                <tbody>
                  {data.records.map((r) => (
                    <tr key={r.date}><td style={{ fontWeight: 600 }}>{fmtDate(r.date)}</td><td>{r.day}</td><td><StatusBadge status={r.status} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination">
              <span className="muted">Page {data.page} of {data.pages} · {data.total} records</span>
              <div className="toolbar">
                <button className="btn btn-sm" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}><ChevronLeft size={15} /> Previous</button>
                <button className="btn btn-sm" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Next <ChevronRight size={15} /></button>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
