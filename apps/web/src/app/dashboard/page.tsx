'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface CourseInfo {
  id: string;
  name: string;
  lectures: { id: string; name: string; slideCount: number }[];
  assignmentCount: number;
}

const CARD_COLORS = [
  '#cf4520',
  '#b08a1e',
  '#1a5276',
  '#1e7145',
  '#c0187a',
  '#7b2d8b',
  '#0e6251',
  '#6e2c00',
];

function formatCourseName(id: string): string {
  // "CPSC1020" → "CPSC 1020", "STAT8020" → "STAT 8020"
  return id.replace(/([A-Za-z]+)(\d+)/, '$1 $2');
}

function AnnouncementsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 17H2a3 3 0 0 0 3-3V9a7 7 0 0 1 14 0v5a3 3 0 0 0 3 3Z" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function GradesIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}

function DiscussionsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function FilesIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export default function DashboardPage() {
  const [courses, setCourses] = useState<CourseInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    fetch('http://localhost:3001/courses')
      .then(r => r.json())
      .then(data => {
        setCourses(data.courses || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <>
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <hr className="page-divider" />
      </div>

      <div className="dashboard-page">
        {loading ? (
          <div className="loading-state">
            <p>Loading courses...</p>
          </div>
        ) : courses.length === 0 ? (
          <div className="empty-state-page">
            <p style={{ fontSize: '2rem' }}>📚</p>
            <p>No courses found. Make sure the server is running.</p>
          </div>
        ) : (
          <div className="course-grid">
            {courses.map((course, idx) => {
              const color = CARD_COLORS[idx % CARD_COLORS.length];
              const displayName = formatCourseName(course.id);
              return (
                <div
                  key={course.id}
                  className="course-card"
                  onClick={() => router.push(`/courses/${course.id}`)}
                >
                  <div className="course-card-image" style={{ background: color }}>
                    <button
                      className="course-card-menu"
                      onClick={e => e.stopPropagation()}
                      title="Options"
                    >
                      ···
                    </button>
                  </div>

                  <div className="course-card-body">
                    <div
                      className="course-card-name"
                      style={{ color }}
                      title={displayName}
                    >
                      {displayName}
                    </div>
                    <div className="course-card-code">{course.id}</div>
                    <div className="course-card-term">Spring 2026</div>
                  </div>

                  <div className="course-card-footer">
                    <span className="course-card-icon" title="Announcements">
                      <AnnouncementsIcon />
                    </span>
                    <span className="course-card-icon" title="Grades">
                      <GradesIcon />
                    </span>
                    <span className="course-card-icon" title="Discussions">
                      <DiscussionsIcon />
                    </span>
                    <span className="course-card-icon" title="Files">
                      <FilesIcon />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
