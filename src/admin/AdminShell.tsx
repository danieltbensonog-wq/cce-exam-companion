import type { ReactNode } from 'react';
import { BookOpen, CalendarRange, ClipboardList, FileUp, History, LayoutDashboard, LogOut, Shield, Users } from 'lucide-react';
import { Brand } from '../components/Brand';
import { InstallPrompt } from '../components/InstallPrompt';
import { UpdateNotice } from '../components/UpdateNotice';
import { branding } from '../config/branding';
import type { AdminUser } from '../lib/types';

interface AdminShellProps {
  admin: AdminUser;
  current: string;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  children: ReactNode;
}

const groups = [
  {
    label: 'Overview',
    items: [{ path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }]
  },
  {
    label: 'Academic data',
    items: [
      { path: 'courses', label: 'Courses', icon: BookOpen },
      { path: 'semesters', label: 'Semesters', icon: CalendarRange },
      { path: 'sessions', label: 'Exam sessions', icon: CalendarRange },
      { path: 'students', label: 'Students', icon: Users },
      { path: 'subjects', label: 'Subjects', icon: ClipboardList },
      { path: 'timetables', label: 'Timetable records', icon: ClipboardList },
      { path: 'seatings', label: 'Seating records', icon: ClipboardList }
    ]
  },
  {
    label: 'Examination workflow',
    items: [
      { path: 'uploads', label: 'PDF uploads', icon: FileUp },
      { path: 'publication', label: 'Publication', icon: CalendarRange },
      { path: 'audit', label: 'Audit log', icon: History }
    ]
  },
  {
    label: 'Account',
    items: [{ path: 'security', label: 'Security', icon: Shield }]
  }
];

export function AdminShell({ admin, current, onNavigate, onLogout, children }: AdminShellProps) {
  const canManage = admin.role !== 'VIEWER';

  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="border-b border-line bg-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="border-b border-line px-5 py-5">
          <Brand compact />
          <div className="mt-5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">Exam Cell portal</div>
        </div>
        <nav className="px-3 py-5" aria-label="Admin navigation">
          {groups.map((group) => {
            const items = group.items.filter((item) => {
              if (item.path === 'uploads' || item.path === 'audit') return canManage;
              return true;
            });
            if (!items.length) return null;
            return (
              <div key={group.label} className="mb-6">
                <div className="px-2 pb-2 font-mono text-[9px] uppercase tracking-[0.18em] text-muted/80">{group.label}</div>
                <ul>
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = current === item.path;
                    return (
                      <li key={item.path}>
                        <button
                          type="button"
                          onClick={() => onNavigate(item.path)}
                          className={`flex w-full items-center gap-3 px-2 py-2 text-left text-sm transition-colors ${
                            active ? 'bg-green text-paper' : 'text-ink hover:bg-paperDeep'
                          }`}
                          aria-current={active ? 'page' : undefined}
                        >
                          <Icon size={15} className={active ? 'text-paper/80' : 'text-muted'} aria-hidden="true" />
                          {item.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
        <div className="border-t border-line px-5 py-4">
          <div className="text-xs font-medium text-ink">{admin.name}</div>
          <div className="font-mono text-[10px] text-muted">{admin.role.replace('_', ' ')}</div>
          <button type="button" className="btn-quiet mt-3" onClick={onLogout}>
            <LogOut size={13} aria-hidden="true" /> Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <main className="mx-auto w-full max-w-[1300px] flex-1 px-5 py-8 sm:px-8">{children}</main>
        <footer className="border-t border-line px-5 py-4 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          {branding.collegeName} · Internal use only
        </footer>
        <InstallPrompt />
        <UpdateNotice />
      </div>
    </div>
  );
}
