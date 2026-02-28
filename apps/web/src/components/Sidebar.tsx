'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';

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
        <div className="sidebar-logo-circle">
          <Image
            src="/profile.png"
            alt="StudyBuddy"
            fill
            style={{ objectFit: 'cover' }}
            priority
          />
        </div>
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
