'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

function PawIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 100 100" fill="white" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="25" cy="20" rx="10" ry="13" />
      <ellipse cx="50" cy="13" rx="10" ry="13" />
      <ellipse cx="75" cy="20" rx="10" ry="13" />
      <ellipse cx="12" cy="42" rx="9" ry="11" />
      <path d="M50 35 C20 35 10 55 15 75 C20 90 35 95 50 95 C65 95 80 90 85 75 C90 55 80 35 50 35Z" />
    </svg>
  );
}

function DashboardIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
    </svg>
  );
}


function HelpIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const isDashboard = pathname === '/' || pathname === '/dashboard' || pathname.startsWith('/courses');

  return (
    <nav className="sidebar">
      <div className="sidebar-logo">
        <PawIcon />
        <span className="sidebar-logo-label">StudyBuddy</span>
      </div>

      <div className="sidebar-nav">
        <div className="sidebar-item-group">
          <Link href="/dashboard" className={`sidebar-item ${isDashboard ? 'active' : ''}`}>
            <DashboardIcon />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>

      <div className="sidebar-bottom">
        <div className="sidebar-item">
          <HelpIcon />
          <span>Help</span>
        </div>
      </div>
    </nav>
  );
}
