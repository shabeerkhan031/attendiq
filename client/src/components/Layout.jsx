import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3, CalendarCheck, CalendarDays, CheckCheck, GraduationCap, History, LayoutDashboard, LogOut,
  Menu, Settings, Users,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { Avatar } from './ui.jsx';

const PROF_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/students', label: 'Students', icon: Users },
  { to: '/attendance', label: 'Attendance', icon: CalendarCheck },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/account', label: 'Account', icon: Settings },
];
const PARENT_NAV = [
  { to: '/parent', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/parent/history', label: 'Attendance History', icon: History },
  { to: '/parent/account', label: 'Account', icon: Settings },
];
const TITLES = {
  '/': 'Dashboard', '/students': 'Student Management', '/attendance': 'Attendance', '/reports': 'Reports',
  '/account': 'Account Settings', '/parent': 'Parent Portal', '/parent/history': 'Attendance History',
  '/parent/account': 'Account Settings',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const nav = user.role === 'professor' ? PROF_NAV : PARENT_NAV;

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => { document.title = `${TITLES[pathname] || 'AttendIQ'} · AttendIQ`; }, [pathname]);

  return (
    <div className="shell">
      <div className={`scrim ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><CheckCheck size={22} strokeWidth={2.6} /></div>
          <div>
            <div className="brand-name">AttendIQ</div>
            <div className="brand-sub">{user.role === 'professor' ? 'Professor Console' : 'Parent Portal'}</div>
          </div>
        </div>
        <div className="nav-label">Menu</div>
        <nav className="nav">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}>
              <Icon size={19} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="user-card">
            <Avatar name={user.name} />
            <div style={{ minWidth: 0 }}>
              <div className="u-name">{user.name}</div>
              <div className="u-role">{user.role === 'professor' ? 'Professor' : `Parent · ${user.username}`}</div>
            </div>
          </div>
          <button className="logout-btn" onClick={logout}><LogOut size={17} /> Sign out</button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <h1>{TITLES[pathname] || 'AttendIQ'}</h1>
          <div className="date-chip">
            <CalendarDays size={16} />
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}

export { GraduationCap };
