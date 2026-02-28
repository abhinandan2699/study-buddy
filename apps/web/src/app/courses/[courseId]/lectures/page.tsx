'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';

interface LectureInfo {
  id: string;
  name: string;
  slideCount: number;
}

function formatCourseName(id: string): string {
  return id.replace(/([A-Za-z]+)(\d+)/, '$1 $2');
}

function BackIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function SlidesIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <line x1="8" y1="21" x2="16" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export default function LecturesPage() {
  const params = useParams();
  const courseId = params.courseId as string;
  const router = useRouter();
  const [lectures, setLectures] = useState<LectureInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('http://localhost:3001/courses')
      .then(r => r.json())
      .then(data => {
        const course = data.courses?.find((c: any) => c.id === courseId);
        setLectures(course?.lectures || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [courseId]);

  const displayName = formatCourseName(courseId);

  return (
    <>
      <div className="page-header">
        <button className="course-back-btn" onClick={() => router.push(`/courses/${courseId}`)}>
          <BackIcon />
          {displayName}
        </button>
        <h1 className="page-title" style={{ marginTop: 4 }}>Lectures</h1>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>
          {lectures.length} lecture{lectures.length !== 1 ? 's' : ''} · Click to view notes and slides
        </p>
        <hr className="page-divider" />
      </div>

      <div className="dashboard-page">
        {loading ? (
          <div className="loading-state"><p>Loading lectures...</p></div>
        ) : lectures.length === 0 ? (
          <div className="empty-state-page">
            <p style={{ fontSize: '2rem' }}>📖</p>
            <p>No lectures found for this course.</p>
          </div>
        ) : (
          <div className="lecture-list">
            {lectures.map((lecture, idx) => (
              <div
                key={lecture.id}
                className="lecture-row"
                onClick={() => router.push(`/courses/${courseId}/lectures/${lecture.id}`)}
              >
                <div className="lecture-row-num-badge">{idx + 1}</div>
                <div className="lecture-row-icon"><SlidesIcon /></div>
                <div className="lecture-row-body">
                  <div className="lecture-row-title">{lecture.name}</div>
                  <div className="lecture-row-meta">{lecture.slideCount} slides</div>
                </div>
                <div className="lecture-row-arrow"><ChevronRight /></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
