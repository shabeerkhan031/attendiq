import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Clock, Percent, Phone, UserCheck, UserX, Users } from 'lucide-react';
import { api, qs } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Avatar, ChartTip, Empty, ErrorBox, Spinner, StatCard, useAsync } from '../components/ui.jsx';
import { COLORS, fmtLong, fmtPhone, fmtShort } from '../util.js';

export default function Dashboard() {
  const { user } = useAuth();
  const [date, setDate] = useState('');
  const { data, loading, error, reload } = useAsync(() => api.get(`/dashboard${qs({ date })}`), [date]);

  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <Spinner />;

  const { counts, totalStudents, percentage } = data;
  const donut = [
    { name: 'Present', value: counts.present, color: COLORS.Present },
    { name: 'Late', value: counts.late, color: COLORS.Late },
    { name: 'Absent', value: counts.absent, color: COLORS.Absent },
  ];
  const marked = counts.present + counts.late + counts.absent;
  const dept = data.departments.map((d) => ({ ...d, short: d.department.replace(' & Communication', '').replace(' Engineering', '') }));
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
      <div className="page-head">
        <div>
          <h2>{greet}, {user.name.replace(/^Prof\.\s*/, 'Prof. ')}</h2>
          <p>
            {data.isToday ? "Today's attendance" : 'Attendance'} · {fmtLong(data.date)}
            {!data.isToday && data.date !== data.today && <span className="pill" style={{ marginLeft: 8 }}>Latest session</span>}
          </p>
        </div>
        <div className="toolbar">
          <input type="date" className="input" value={date || data.date} max={data.today} aria-label="Select date"
            onChange={(e) => setDate(e.target.value)} />
          {date && <button className="btn" onClick={() => setDate('')}>Latest</button>}
        </div>
      </div>

      <div className="grid g-stats">
        <StatCard icon={Users} tone="blue" label="Total students" value={totalStudents} hint="Enrolled in class" />
        <StatCard icon={UserCheck} tone="green" label="Present" value={counts.present} hint={marked ? `${Math.round((counts.present / marked) * 100)}% of marked` : '—'} />
        <StatCard icon={Clock} tone="amber" label="Late" value={counts.late} hint="Counted as attended" />
        <StatCard icon={UserX} tone="red" label="Absent" value={counts.absent} hint={counts.unmarked ? `${counts.unmarked} not marked` : 'All marked'} />
        <StatCard icon={Percent} tone="blue" label="Attendance" value={percentage == null ? '—' : `${percentage}%`} hint="Present + Late" />
      </div>

      {marked === 0 && (
        <div className="banner banner-info mt" style={{ marginBottom: 0 }}>
          <CheckCircle2 size={18} />
          <div>No attendance has been recorded for this date yet. <Link to="/attendance">Mark attendance →</Link></div>
        </div>
      )}

      <div className="grid g-3-2 mt">
        <div className="card">
          <div className="card-head"><div><h3>Attendance split</h3><div className="sub">{fmtShort(data.date)}</div></div></div>
          <div className="card-body">
            <div className="donut-wrap">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={marked ? donut : [{ name: 'None', value: 1, color: '#e2e8f0' }]} dataKey="value" innerRadius={68} outerRadius={96}
                    paddingAngle={marked ? 3 : 0} stroke="#fff" strokeWidth={2} cornerRadius={4}>
                    {(marked ? donut : [{ color: '#e2e8f0' }]).map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  {marked > 0 && <Tooltip content={<ChartTip />} />}
                </PieChart>
              </ResponsiveContainer>
              <div className="donut-center"><b>{percentage == null ? '—' : `${percentage}%`}</b><span>attendance</span></div>
            </div>
            <div className="legend" style={{ justifyContent: 'center' }}>
              {donut.map((d) => <span key={d.name}><i style={{ background: d.color }} />{d.name} · {d.value}</span>)}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-head"><div><h3>Attendance trend</h3><div className="sub">Last {data.trend.length} class sessions</div></div></div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={252}>
              <AreaChart data={data.trend} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gblue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#eef2f8" vertical={false} />
                <XAxis dataKey="date" tickFormatter={fmtShort} tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={18} />
                <YAxis domain={[50, 100]} tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} unit="%" />
                <Tooltip content={<ChartTip suffix="%" labelFormatter={fmtLong} />} />
                <Area type="monotone" dataKey="percentage" name="Attendance" stroke="#2563eb" strokeWidth={2.5} fill="url(#gblue)"
                  dot={{ r: 3, fill: '#2563eb', stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 5 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid g-2 mt">
        <div className="card">
          <div className="card-head"><div><h3>Department-wise attendance</h3><div className="sub">30 days up to selected date</div></div></div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={dept} margin={{ top: 14, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#eef2f8" vertical={false} />
                <XAxis dataKey="short" interval={0} tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} unit="%" />
                <Tooltip content={<ChartTip suffix="%" />} cursor={{ fill: '#f1f5fb' }} />
                <Bar dataKey="percentage" name="Attendance" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card">
          <div className="card-head"><div><h3>Student attendance distribution</h3><div className="sub">Students per attendance band (30 days)</div></div></div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={data.distribution} margin={{ top: 14, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#eef2f8" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTip suffix=" students" />} cursor={{ fill: '#f1f5fb' }} />
                <Bar dataKey="count" name="Students" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {data.distribution.map((_, i) => <Cell key={i} fill={['#ef4444', '#f59e0b', '#93c5fd', '#3b82f6', '#1d4ed8'][i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid g-2 mt">
        <div className="card">
          <div className="card-head">
            <div><h3>Absent on {fmtShort(data.date)}</h3><div className="sub">Parents may call — their numbers are here</div></div>
            <span className="badge badge-Absent">{data.absentList.length}</span>
          </div>
          <div className="card-body">
            {data.absentList.length === 0 ? <Empty icon={CheckCircle2} title="No absentees">Everyone marked is present or late.</Empty> : (
              <div className="list" style={{ maxHeight: 320, overflow: 'auto' }}>
                {data.absentList.map((s) => (
                  <div className="list-item" key={s.id}>
                    <Avatar name={s.name} />
                    <div className="grow"><div className="t">{s.name}</div><div className="s">{s.student_code} · {s.parent_name}</div></div>
                    <a className="phone-link" href={`tel:+91${s.parent_phone}`}><Phone size={14} />{fmtPhone(s.parent_phone)}</a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div><h3>Low attendance alert</h3><div className="sub">Below 75% over the last 30 days</div></div>
            <AlertTriangle size={20} color="#f59e0b" />
          </div>
          <div className="card-body">
            {data.atRisk.length === 0 ? <Empty icon={CheckCircle2} title="Nobody at risk">All students are at or above 75%.</Empty> : (
              <div className="list" style={{ maxHeight: 320, overflow: 'auto' }}>
                {data.atRisk.map((s) => (
                  <div className="list-item" key={s.id}>
                    <Avatar name={s.name} />
                    <div className="grow"><div className="t">{s.name}</div><div className="s">{s.student_code} · {fmtPhone(s.parent_phone)}</div></div>
                    <span className="badge badge-Absent">{s.percentage}%</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
