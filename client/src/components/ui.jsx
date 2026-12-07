import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { initials, pctColor, pctText } from '../util.js';

/* ---------- Toasts ---------- */
const ToastCtx = createContext(null);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const idRef = useRef(0);
  const push = useCallback((type, message) => {
    const id = ++idRef.current;
    setItems((x) => [...x, { id, type, message }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 4200);
  }, []);
  const api = useRef({
    success: (m) => push('success', m),
    error: (m) => push('error', m),
  }).current;
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Modal ---------- */
export function Modal({ title, onClose, children, footer, small }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${small ? 'sm' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Small pieces ---------- */
export const Spinner = () => <div className="center"><div className="spinner" aria-label="Loading" /></div>;

export const ErrorBox = ({ message, onRetry }) => (
  <div className="card card-pad empty">
    <AlertCircle size={28} color="#dc2626" />
    <p style={{ margin: '8px 0 14px' }}>{message}</p>
    {onRetry && <button className="btn" onClick={onRetry}>Try again</button>}
  </div>
);

export const Empty = ({ icon: Icon, title, children }) => (
  <div className="empty">
    {Icon && <Icon size={34} strokeWidth={1.5} />}
    <div style={{ fontWeight: 600, color: 'var(--ink-2)', marginTop: 6 }}>{title}</div>
    {children && <div style={{ marginTop: 4 }}>{children}</div>}
  </div>
);

export const Avatar = ({ name }) => <div className="avatar">{initials(name)}</div>;

export const StatusBadge = ({ status }) => (
  <span className={`badge badge-${status || 'none'}`}>{status || 'Not marked'}</span>
);

export const StatCard = ({ icon: Icon, tone, label, value, hint }) => (
  <div className="card stat">
    <div className={`icon tone-${tone}`}><Icon size={22} /></div>
    <div>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  </div>
);

export const PctBar = ({ value }) => (
  <div className="pct">
    <div className="bar"><span style={{ width: `${value ?? 0}%`, background: pctColor(value) }} /></div>
    <b>{pctText(value)}</b>
  </div>
);

export const Field = ({ label, error, hint, children }) => (
  <div className="field">
    <label>{label}</label>
    {children}
    {error ? <span className="err">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
  </div>
);

export function useAsync(fn, deps) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn()
      .then((data) => live && setState({ loading: false, data, error: null }))
      .catch((error) => live && setState({ loading: false, data: null, error }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** Recharts tooltip with the app's look. */
export const ChartTip = ({ active, payload, label, suffix = '', labelFormatter }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 10, padding: '8px 12px', boxShadow: '0 8px 24px rgba(15,23,42,.12)', fontSize: 12.5 }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>{labelFormatter ? labelFormatter(label) : label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <i style={{ width: 9, height: 9, borderRadius: 3, background: p.color || p.fill, display: 'inline-block' }} />
          <span style={{ color: '#64748b' }}>{p.name}</span>
          <b style={{ marginLeft: 'auto' }}>{p.value}{suffix}</b>
        </div>
      ))}
    </div>
  );
};
