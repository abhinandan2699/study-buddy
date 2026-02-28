'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface CourseInfo {
  id: string;
  name: string;
  code: string;
  term: string;
  lectures: { id: string; name: string; slideCount: number }[];
  assignmentCount: number;
}

const CARD_COLORS = [
  '#c0392b',
  '#d68910',
  '#1a5276',
  '#1e8449',
  '#b03a8f',
  '#6c3483',
  '#0e6655',
  '#784212',
];

function BookIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function ClipboardIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

function splitCode(code: string): { dept: string; num: string } {
  const match = code.match(/^([A-Za-z]+)\s*(\d+)$/);
  if (match) return { dept: match[1], num: match[2] };
  const parts = code.split(' ');
  if (parts.length >= 2) return { dept: parts[0], num: parts.slice(1).join('') };
  return { dept: code, num: '' };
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
        <p className="page-subtitle">Spring 2026 · {courses.length} course{courses.length !== 1 ? 's' : ''} enrolled</p>
        <hr className="page-divider" />
      </div>

      <div className="dashboard-page">
        {loading ? (
          <div className="loading-state">
            <div className="loading-spinner" />
            <p>Loading courses…</p>
          </div>
        ) : courses.length === 0 ? (
          <div className="empty-state-page">
            <p style={{ fontSize: '2.5rem' }}>📚</p>
            <p>No courses found. Make sure the server is running.</p>
          </div>
        ) : (
          <>
            <p className="section-label">My Courses</p>
            <div className="course-grid">
              {courses.map((course, idx) => {
                const color = CARD_COLORS[idx % CARD_COLORS.length];
                const { dept, num } = splitCode(course.code || course.id);
                return (
                  <div
                    key={course.id}
                    className="course-card"
                    onClick={() => router.push(`/courses/${course.id}`)}
                  >
                    <div className="course-card-image" style={{ background: `linear-gradient(135deg, ${color} 0%, ${color}cc 100%)` }}>
                      <div className="course-card-code-overlay">
                        <span className="course-card-code-overlay-dept">{dept}</span>
                        <span className="course-card-code-overlay-num">{num}</span>
                      </div>
                      <div className="course-card-image-title">{course.code || course.id}</div>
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
                        title={course.name}
                      >
                        {course.name}
                      </div>
                      <div className="course-card-code">{course.code || course.id}</div>
                      <div className="course-card-term">{course.term || 'Spring 2026'}</div>
                    </div>

                    <div className="course-card-footer">
                      <span className="course-card-stat">
                        <BookIcon />
                        {course.lectures.length} lecture{course.lectures.length !== 1 ? 's' : ''}
                      </span>
                      {course.assignmentCount > 0 && (
                        <span className="course-card-stat">
                          <ClipboardIcon />
                          {course.assignmentCount} assignment{course.assignmentCount !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </>
  );
}
