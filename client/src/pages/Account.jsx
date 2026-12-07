import { useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { api, ApiError } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Avatar, Field, useToast } from '../components/ui.jsx';

export default function Account() {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.currentPassword) errs.currentPassword = 'Required';
    if (form.newPassword.length < 6) errs.newPassword = 'Minimum 6 characters';
    if (form.confirm !== form.newPassword) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await api.post('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      toast.success('Password changed successfully');
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head"><div><h2>Account</h2><p>Manage your sign-in details.</p></div></div>
      <div className="grid g-2" style={{ alignItems: 'start' }}>
        <div className="card card-pad">
          <div className="cell-user" style={{ marginBottom: 14 }}>
            <Avatar name={user.name} />
            <div><div className="nm">{user.name}</div><div className="muted">{user.role === 'professor' ? 'Professor' : 'Parent'} · {user.username}</div></div>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            {user.role === 'professor'
              ? 'You can reset a parent\'s portal password from Students → Edit.'
              : 'You are signed in to the parent portal. You can only view your own child\'s attendance.'}
          </p>
        </div>
        <form className="card card-pad" onSubmit={submit} noValidate>
          <h3 style={{ marginBottom: 14, display: 'flex', gap: 8, alignItems: 'center' }}><KeyRound size={18} /> Change password</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Current password" error={errors.currentPassword}><input className="input" type="password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} /></Field>
            <Field label="New password" error={errors.newPassword}><input className="input" type="password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} /></Field>
            <Field label="Confirm new password" error={errors.confirm}><input className="input" type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} /></Field>
            <button className="btn btn-primary" disabled={busy} style={{ alignSelf: 'flex-start' }}>
              {busy && <Loader2 size={16} style={{ animation: 'spin .7s linear infinite' }} />} Update password
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
