import { useEffect, useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { api, ApiError } from '../api.js';
import { Avatar, Empty, ErrorBox, Field, Modal, PctBar, Spinner, useAsync, useToast } from '../components/ui.jsx';
import { DEPARTMENTS, YEARS, fmtPhone } from '../util.js';

const EMPTY = {
  student_code: '', name: '', department: DEPARTMENTS[0], year: 1,
  parent_name: '', parent_phone: '', parent_email: '', parent_password: '',
};

function StudentForm({ student, departments, onClose, onSaved }) {
  const toast = useToast();
  const editing = !!student;
  const [form, setForm] = useState(editing ? { ...student, parent_email: student.parent_email || '', parent_password: '' } : EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const deptOptions = useMemo(() => [...new Set([...DEPARTMENTS, ...departments, form.department])].sort(), [departments, form.department]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const payload = { ...form, year: Number(form.year) };
      const res = editing ? await api.put(`/students/${student.id}`, payload) : await api.post('/students', payload);
      toast.success(editing ? 'Student updated' : 'Student added');
      onSaved(res.student);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const inp = (k, props = {}) => (
    <input className={`input ${errors[k] ? 'invalid' : ''}`} value={form[k]} onChange={set(k)} {...props} />
  );

  return (
    <Modal title={editing ? `Edit ${student.name}` : 'Add student'} onClose={onClose}
      footer={<>
        <button className="btn" type="button" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" form="student-form" disabled={busy}>
          {busy && <Loader2 size={16} style={{ animation: 'spin .7s linear infinite' }} />}{editing ? 'Save changes' : 'Add student'}
        </button>
      </>}>
      <form id="student-form" onSubmit={submit} noValidate>
        <div className="form-grid">
          <Field label="Student ID *" error={errors.student_code} hint={!errors.student_code ? 'Also the parent login ID' : undefined}>{inp('student_code', { placeholder: 'STU041', maxLength: 20 })}</Field>
          <Field label="Full name *" error={errors.name}>{inp('name', { placeholder: 'e.g. Aarav Sharma', maxLength: 80 })}</Field>
          <Field label="Department *" error={errors.department}>
            <select className="select" value={form.department} onChange={set('department')}>
              {deptOptions.map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          <Field label="Year *" error={errors.year}>
            <select className="select" value={form.year} onChange={set('year')}>
              {YEARS.map((y) => <option key={y} value={y}>Year {y}</option>)}
            </select>
          </Field>
          <Field label="Parent / guardian name *" error={errors.parent_name}>{inp('parent_name', { placeholder: 'e.g. Rajesh Sharma', maxLength: 80 })}</Field>
          <Field label="Parent mobile *" error={errors.parent_phone}>{inp('parent_phone', { placeholder: '98400 12345', inputMode: 'tel' })}</Field>
          <div className="span-2"><Field label="Parent email" error={errors.parent_email}>{inp('parent_email', { type: 'email', placeholder: 'optional' })}</Field></div>
          <div className="span-2">
            <Field label={editing ? 'Reset parent portal password' : 'Parent portal password'} error={errors.parent_password}
              hint={editing ? 'Leave blank to keep the current password' : 'Leave blank to use the default: parent123'}>
              {inp('parent_password', { type: 'text', autoComplete: 'off', placeholder: editing ? 'unchanged' : 'parent123' })}
            </Field>
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default function Students() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('');
  const [modal, setModal] = useState(null); // {mode:'form', student?} | {mode:'delete', student}
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const meta = useAsync(() => api.get('/meta'), []);
  const params = new URLSearchParams({ ...(q && { search: q }), ...(department && { department }), ...(year && { year }) }).toString();
  const { data, loading, error, reload } = useAsync(() => api.get(`/students${params ? `?${params}` : ''}`), [params]);
  const departments = meta.data?.departments || [];

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await api.del(`/students/${modal.student.id}`);
      toast.success(`${modal.student.name} was deleted`);
      setModal(null);
      reload();
      meta.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = !!(q || department || year);

  return (
    <>
      <div className="page-head">
        <div>
          <h2>Students</h2>
          <p>{data ? `${data.total} student${data.total === 1 ? '' : 's'}${filtered ? ' match your filters' : ' enrolled'}` : 'Loading…'}</p>
        </div>
        <button className="btn btn-primary" onClick={() => setModal({ mode: 'form' })}><Plus size={18} /> Add student</button>
      </div>

      <div className="card">
        <div className="card-pad" style={{ borderBottom: '1px solid var(--line)' }}>
          <div className="toolbar">
            <div className="search">
              <Search size={17} />
              <input className="input" placeholder="Search by name, ID, parent or phone…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search students" />
            </div>
            <select className="select" value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Filter by department">
              <option value="">All departments</option>
              {departments.map((d) => <option key={d}>{d}</option>)}
            </select>
            <select className="select" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Filter by year">
              <option value="">All years</option>
              {YEARS.map((y) => <option key={y} value={y}>Year {y}</option>)}
            </select>
            {filtered && <button className="btn" onClick={() => { setSearch(''); setQ(''); setDepartment(''); setYear(''); }}>Clear</button>}
          </div>
        </div>

        {error ? <div className="card-pad"><ErrorBox message={error.message} onRetry={reload} /></div> : !data ? <Spinner /> : data.students.length === 0 ? (
          <Empty icon={Users} title="No students found">{filtered ? 'Try changing or clearing the filters.' : 'Add your first student to get started.'}</Empty>
        ) : (
          <div className="table-wrap" style={{ opacity: loading ? 0.6 : 1 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th><th>Student</th><th className="hide-sm">Department</th><th>Year</th>
                  <th>Parent contact</th><th>Attendance</th><th />
                </tr>
              </thead>
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.id}>
                    <td className="nowrap"><span className="pill">{s.student_code}</span></td>
                    <td><div className="cell-user"><Avatar name={s.name} /><div className="nm">{s.name}</div></div></td>
                    <td className="hide-sm">{s.department}</td>
                    <td className="nowrap">Year {s.year}</td>
                    <td className="nowrap">
                      <div style={{ fontWeight: 600 }}>{s.parent_name}</div>
                      <div className="muted" style={{ fontSize: 12.5 }}>{fmtPhone(s.parent_phone)}</div>
                    </td>
                    <td><PctBar value={s.stats.percentage} /></td>
                    <td>
                      <div className="row-actions">
                        <button className="btn btn-sm btn-icon" title="Edit student" aria-label={`Edit ${s.name}`} onClick={() => setModal({ mode: 'form', student: s })}><Pencil size={15} /></button>
                        <button className="btn btn-sm btn-icon" title="Delete student" aria-label={`Delete ${s.name}`} onClick={() => setModal({ mode: 'delete', student: s })} style={{ color: '#dc2626' }}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal?.mode === 'form' && (
        <StudentForm student={modal.student} departments={departments} onClose={() => setModal(null)}
          onSaved={() => { setModal(null); reload(); meta.reload(); }} />
      )}
      {modal?.mode === 'delete' && (
        <Modal small title="Delete student?" onClose={() => setModal(null)}
          footer={<>
            <button className="btn" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn btn-danger" onClick={confirmDelete} disabled={deleting}>
              {deleting && <Loader2 size={16} style={{ animation: 'spin .7s linear infinite' }} />}Delete
            </button>
          </>}>
          <p style={{ margin: 0 }}>
            This permanently removes <b>{modal.student.name}</b> ({modal.student.student_code}), all of their attendance records
            and their parent's portal login. This cannot be undone.
          </p>
        </Modal>
      )}
    </>
  );
}
