'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';

interface LectureInfo {
  id: string;
  name: string;
  slideCount: number;
}

interface CourseInfo {
  id: string;
  name: string;
  code: string;
}

function BackIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function NotesIcon({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <line x1="8" y1="21" x2="16" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function formatNum(n: number) {
  return String(n).padStart(2, '0');
}

export default function LecturesPage() {
  const params = useParams();
  const courseId = params.courseId as string;
  const router = useRouter();
  const [lectures, setLectures] = useState<LectureInfo[]>([]);
  const [course, setCourse] = useState<CourseInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('http://localhost:3001/courses')
      .then(r => r.json())
      .then(data => {
        const found = data.courses?.find((c: CourseInfo) => c.id === courseId);
        setCourse(found || null);
        setLectures(found?.lectures || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [courseId]);

  const displayName = course?.name || courseId;

  return (
    <>
      <div className="page-header">
        <button className="course-back-btn" onClick={() => router.push(`/courses/${courseId}`)}>
          <BackIcon />
          {displayName}
        </button>
        <h1 className="page-title" style={{ marginTop: 6 }}>Lectures</h1>
        <p className="page-subtitle">
          {lectures.length} lecture{lectures.length !== 1 ? 's' : ''} · Click to view notes and slides
        </p>
        <hr className="page-divider" />
      </div>

      <div className="list-page">
        {loading ? (
          <div className="loading-state">
            <div className="loading-spinner" />
            <p>Loading lectures…</p>
          </div>
        ) : lectures.length === 0 ? (
          <div className="empty-state-page">
            <p style={{ fontSize: '2.5rem' }}>📖</p>
            <p>No lectures found for this course.</p>
          </div>
        ) : (
          <>
            <p className="section-label">All Lectures</p>
            <div className="item-grid">
              {lectures.map((lecture, idx) => (
                <div
                  key={lecture.id}
                  className="item-card"
                  onClick={() => router.push(`/courses/${courseId}/lectures/${lecture.id}`)}
                >
                  <div
                    className="item-card-banner"
                    style={{ background: 'linear-gradient(140deg, var(--clemson-purple) 0%, var(--clemson-purple-light) 100%)' }}
                  >
                    <div className="item-card-banner-icon">
                      <NotesIcon size={40} />
                    </div>
                    <span className="item-card-banner-num">{formatNum(idx + 1)}</span>
                  </div>

                  <div className="item-card-body">
                    <div className="item-card-title">{lecture.name}</div>
                    <div className="item-card-meta">Lecture {idx + 1}</div>
                  </div>

                  <div className="item-card-footer">
                    <span className="item-card-stat">{lecture.slideCount} slides</span>
                    <span className="item-card-arrow"><ChevronRight /></span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
