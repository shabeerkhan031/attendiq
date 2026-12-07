import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { BarChart3, CheckCheck, Loader2, LogIn, Phone, ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { Field } from '../components/ui.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const [role, setRole] = useState('professor');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    api.get('/public-config').then((c) => setDemo(c.demoHints)).catch(() => {});
  }, []);

  if (user) return <Navigate to={user.role === 'professor' ? '/' : '/parent'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) return setError('Please enter your ID and password.');
    setBusy(true);
    try {
      await login(username.trim(), password, role);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const fill = (r, u, p) => { setRole(r); setUsername(u); setPassword(p); setError(''); };

  return (
    <div className="login">
      <section className="login-art">
        <div className="brand" style={{ padding: 0, position: 'relative', zIndex: 1 }}>
          <div className="brand-mark"><CheckCheck size={22} strokeWidth={2.6} /></div>
          <div className="brand-name">AttendIQ</div>
        </div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h1>Attendance, finally off the notebook.</h1>
          <p className="lead">Mark attendance in seconds, and let parents check their child's record any time — no more phone calls.</p>
          <div className="feat">
            <div><span><CheckCheck size={18} /></span> Mark Present, Absent or Late for the whole class</div>
            <div><span><BarChart3 size={18} /></span> Live analytics, reports and CSV / Excel export</div>
            <div><span><Phone size={18} /></span> Parent portal with daily status and monthly percentage</div>
            <div><span><ShieldCheck size={18} /></span> Each parent sees only their own child</div>
          </div>
        </div>
        <div style={{ opacity: 0.6, fontSize: 13, position: 'relative', zIndex: 1 }}>© {new Date().getFullYear()} AttendIQ</div>
      </section>

      <section className="login-form-side">
        <div className="login-box">
          <div className="login-mobile-brand"><div className="brand-mark" style={{ background: 'var(--blue-600)', color: '#fff' }}><CheckCheck size={20} /></div> AttendIQ</div>
          <h2>Welcome back</h2>
          <p className="muted" style={{ margin: '6px 0 18px' }}>Sign in to your portal to continue.</p>
          <div className="tabs" role="tablist" style={{ width: '100%' }}>
            {[['professor', 'Professor'], ['parent', 'Parent']].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={role === k} className={role === k ? 'active' : ''}
                style={{ flex: 1 }} onClick={() => { setRole(k); setError(''); }}>{label}</button>
            ))}
          </div>
          <form className="stack" onSubmit={submit} noValidate>
            <Field label={role === 'professor' ? 'Username' : 'Student ID'}
              hint={role === 'parent' ? "Use your child's Student ID (e.g. STU001)" : undefined}>
              <input className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)}
                placeholder={role === 'professor' ? 'professor' : 'STU001'} autoFocus />
            </Field>
            <Field label="Password">
              <input className="input" type="password" autoComplete="current-password" value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </Field>
            {error && <div className="banner banner-warn" style={{ margin: 0 }} role="alert">{error}</div>}
            <button className="btn btn-primary" disabled={busy} style={{ padding: '12px 16px' }}>
              {busy ? <Loader2 size={18} className="spin" style={{ animation: 'spin .7s linear infinite' }} /> : <LogIn size={18} />}
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          {demo && (
            <div className="demo-box">
              <b>Demo accounts</b>
              <div className="muted" style={{ marginTop: 2 }}>Click to fill the form, then press Sign in.</div>
              <button type="button" onClick={() => fill('professor', 'professor', 'prof123')}>Professor</button>
              <button type="button" onClick={() => fill('parent', 'STU001', 'parent123')}>Parent · STU001</button>
              <button type="button" onClick={() => fill('parent', 'STU005', 'parent123')}>Parent · STU005</button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
