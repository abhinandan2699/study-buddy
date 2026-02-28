'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';

interface CourseInfo {
  id: string;
  name: string;
  code: string;
  term: string;
  description?: string;
  lectures: { id: string; name: string; slideCount: number }[];
  assignmentCount: number;
}

function BackIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function LectureIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function AssignmentIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  );
}

function StudyBuddyIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </svg>
  );
}

export default function CourseDetailPage() {
  const params = useParams();
  const courseId = params.courseId as string;
  const router = useRouter();
  const [course, setCourse] = useState<CourseInfo | null>(null);

  useEffect(() => {
    fetch('http://localhost:3001/courses')
      .then(r => r.json())
      .then(data => {
        const found = (data.courses as CourseInfo[]).find(c => c.id === courseId);
        setCourse(found || null);
      })
      .catch(() => {});
  }, [courseId]);

  const displayName = course?.name || courseId;
  const lectureCount = course?.lectures.length ?? 0;
  const assignmentCount = course?.assignmentCount ?? 0;

  const sections = [
    {
      title: 'Lectures',
      description: 'View lecture notes and slides',
      Icon: LectureIcon,
      bg: 'linear-gradient(140deg, #1a5276 0%, #2980b9 100%)',
      bannerLabel: 'NOTES',
      href: `/courses/${courseId}/lectures`,
      count: lectureCount > 0 ? `${lectureCount} lecture${lectureCount !== 1 ? 's' : ''}` : null,
    },
    {
      title: 'Assignments',
      description: 'View and work on assignments',
      Icon: AssignmentIcon,
      bg: 'linear-gradient(140deg, #1e8449 0%, #27ae60 100%)',
      bannerLabel: 'HW',
      href: `/courses/${courseId}/assignments`,
      count: assignmentCount > 0 ? `${assignmentCount} assignment${assignmentCount !== 1 ? 's' : ''}` : null,
    },
    {
      title: 'StudyBuddy',
      description: 'Chat with your AI voice tutor',
      Icon: StudyBuddyIcon,
      bg: 'linear-gradient(140deg, #522d80 0%, #7b3fb0 100%)',
      bannerLabel: 'AI',
      href: `/courses/${courseId}/study-buddy`,
      count: null,
    },
  ];

  return (
    <>
      <div className="page-header">
        <button className="course-back-btn" onClick={() => router.push('/dashboard')}>
          <BackIcon />
          Dashboard
        </button>
        <h1 className="page-title" style={{ marginTop: 6 }}>{displayName}</h1>
        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 3, fontWeight: 500 }}>
          {course?.code || courseId}{course?.term ? ` · ${course.term}` : ''}
        </div>
        {course?.description && (
          <p className="course-description-text">{course.description}</p>
        )}
        <hr className="page-divider" />
      </div>

      <div className="course-detail-page">
        <p className="section-label">Course Sections</p>
        <div className="section-cards">
          {sections.map(section => (
            <div
              key={section.title}
              className="section-card"
              onClick={() => router.push(section.href)}
            >
              {/* Banner */}
              <div className="section-card-banner" style={{ background: section.bg }}>
                <div className="section-card-banner-icon">
                  <section.Icon size={44} />
                </div>
                <span className="section-card-banner-label">{section.bannerLabel}</span>
              </div>

              {/* Body */}
              <div className="section-card-body">
                <div className="section-card-title">{section.title}</div>
                <div className="section-card-desc">{section.description}</div>
              </div>

              {/* Footer */}
              <div className="section-card-footer">
                {section.count ? (
                  <span className="section-card-count">{section.count}</span>
                ) : (
                  <span className="section-card-count">AI Powered</span>
                )}
                <span className="section-card-arrow">
                  <ChevronRightIcon />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
