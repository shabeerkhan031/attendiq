import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, CheckCheck, Info, Loader2, Save, Search } from 'lucide-react';
import { api } from '../api.js';
import { Avatar, Empty, ErrorBox, Spinner, useToast } from '../components/ui.jsx';
import { addDays, fmtLong } from '../util.js';

const OPTIONS = [['Present', 'P'], ['Late', 'L'], ['Absent', 'A']];

export default function Attendance() {
  const toast = useToast();
  const [today, setToday] = useState(null);
  const [date, setDate] = useState(null);
  const [rows, setRows] = useState(null); // [{student_id, ..., status}]
  const [original, setOriginal] = useState({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    api.get('/meta').then((m) => { setToday(m.today); setDate(m.today); }).catch(setError);
  }, []);

  const load = (d) => {
    setLoading(true);
    setError(null);
    api.get(`/attendance?date=${d}`)
      .then((res) => {
        setRows(res.records);
        setSaved(res.alreadySaved);
        setOriginal(Object.fromEntries(res.records.map((r) => [r.student_id, r.status])));
      })
      .catch(setError)
      .finally(() => setLoading(false));
  };
  useEffect(() => { if (date) load(date); }, [date]);

  const dirty = useMemo(() => rows?.some((r) => r.status !== original[r.student_id]) ?? false, [rows, original]);
  const counts = useMemo(() => {
    const c = { Present: 0, Late: 0, Absent: 0, unmarked: 0 };
    rows?.forEach((r) => (r.status ? c[r.status]++ : c.unmarked++));
    return c;
  }, [rows]);

  const setStatus = (id, status) => setRows((rs) => rs.map((r) => (r.student_id === id ? { ...r, status } : r)));
  const markAll = (status) => setRows((rs) => rs.map((r) => ({ ...r, status })));

  const changeDate = (d) => {
    if (!d || d > today) return;
    if (dirty && !window.confirm('You have unsaved changes. Discard them and change the date?')) return;
    setDate(d);
  };

  const save = async () => {
    const records = rows.filter((r) => r.status).map((r) => ({ student_id: r.student_id, status: r.status }));
    if (!records.length) return toast.error('Mark at least one student before saving.');
    setSaving(true);
    try {
      const res = await api.put('/attendance', { date, records });
      toast.success(res.created && !res.updated ? `Attendance saved for ${records.length} students` : `Attendance updated (${res.updated} edited, ${res.created} new)`);
      load(date);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const shown = rows?.filter((r) => !q || `${r.name} ${r.student_code}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <div className="page-head">
        <div><h2>Mark attendance</h2><p>{date ? fmtLong(date) : 'Loading…'}</p></div>
        <div className="date-nav">
          <button className="btn btn-icon" onClick={() => changeDate(addDays(date, -1))} aria-label="Previous day" disabled={!date}><ChevronLeft size={18} /></button>
          <input type="date" className="input" value={date || ''} max={today || undefined} onChange={(e) => changeDate(e.target.value)} aria-label="Attendance date" />
          <button className="btn btn-icon" onClick={() => changeDate(addDays(date, 1))} aria-label="Next day" disabled={!date || date >= today}><ChevronRight size={18} /></button>
          <button className="btn" onClick={() => changeDate(today)} disabled={!date || date === today}>Today</button>
        </div>
      </div>

      {error ? <ErrorBox message={error.message} onRetry={() => (date ? load(date) : location.reload())} /> : !rows ? <Spinner /> : (
        <>
          {saved ? (
            <div className="banner banner-info"><Info size={18} style={{ flex: 'none', marginTop: 2 }} />
              <div><b>Attendance already recorded for this date.</b> You're editing the existing records — saving will update them (no duplicates are created).</div></div>
          ) : (
            <div className="banner banner-info"><Info size={18} style={{ flex: 'none', marginTop: 2 }} />
              <div>No attendance saved for this date yet. Mark each student, or use <b>Mark all present</b> and change the exceptions.</div></div>
          )}

          <div className="card">
            <div className="card-pad" style={{ borderBottom: '1px solid var(--line)' }}>
              <div className="toolbar" style={{ justifyContent: 'space-between' }}>
                <div className="chips">
                  <span className="chip"><i style={{ background: 'var(--c-present)' }} />Present {counts.Present}</span>
                  <span className="chip"><i style={{ background: 'var(--c-late)' }} />Late {counts.Late}</span>
                  <span className="chip"><i style={{ background: 'var(--c-absent)' }} />Absent {counts.Absent}</span>
                  <span className="chip"><i style={{ background: '#cbd5e1' }} />Unmarked {counts.unmarked}</span>
                </div>
                <div className="toolbar">
                  <div className="search" style={{ minWidth: 190 }}>
                    <Search size={17} />
                    <input className="input" placeholder="Find student…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find student" />
                  </div>
                  <button className="btn" onClick={() => markAll('Present')}><CheckCheck size={16} /> Mark all present</button>
                </div>
              </div>
            </div>

            {loading && <div style={{ height: 3, background: 'var(--blue-100)' }}><div style={{ height: 3, width: '40%', background: 'var(--blue-600)' }} /></div>}
            {shown.length === 0 ? <Empty icon={CalendarCheck} title="No students match">Try a different search.</Empty> : (
              <div className="table-wrap" style={{ opacity: loading ? 0.6 : 1 }}>
                <table className="table">
                  <thead><tr><th style={{ width: 70 }}>#</th><th>Student</th><th className="hide-sm">Department</th><th className="right">Status</th></tr></thead>
                  <tbody>
                    {shown.map((r, i) => (
                      <tr key={r.student_id}>
                        <td className="muted">{i + 1}</td>
                        <td><div className="cell-user"><Avatar name={r.name} /><div><div className="nm">{r.name}</div><div className="muted" style={{ fontSize: 12.5 }}>{r.student_code}</div></div></div></td>
                        <td className="hide-sm">{r.department} · Y{r.year}</td>
                        <td className="right">
                          <div className="seg" role="group" aria-label={`Status for ${r.name}`}>
                            {OPTIONS.map(([s]) => (
                              <button key={s} type="button" className={r.status === s ? `on-${s}` : ''} aria-pressed={r.status === s}
                                onClick={() => setStatus(r.student_id, s)}>{s}</button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="savebar">
              <span className="muted">{dirty ? 'You have unsaved changes' : saved ? 'All changes saved' : 'Nothing saved yet'}{counts.unmarked > 0 && ` · ${counts.unmarked} unmarked will be skipped`}</span>
              <button className="btn btn-primary" onClick={save} disabled={saving || (!dirty && saved)}>
                {saving ? <Loader2 size={17} style={{ animation: 'spin .7s linear infinite' }} /> : <Save size={17} />}
                {saved ? 'Update attendance' : 'Save attendance'}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
