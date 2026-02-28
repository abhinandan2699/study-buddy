'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';

interface AssignmentInfo {
  id: string;
  filename: string;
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

function AssignmentIcon({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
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

function formatLabel(id: string) {
  // "Assignment01" → "Assignment 01"
  return id.replace(/([A-Za-z]+)(\d+)/, '$1 $2').replace(/_/g, ' ');
}

function formatNum(n: number) {
  return String(n).padStart(2, '0');
}

export default function AssignmentsPage() {
  const params = useParams();
  const courseId = params.courseId as string;
  const router = useRouter();
  const [assignments, setAssignments] = useState<AssignmentInfo[]>([]);
  const [course, setCourse] = useState<CourseInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('http://localhost:3001/courses').then(r => r.json()),
      fetch(`http://localhost:3001/courses/${courseId}/assignments`).then(r => r.json()),
    ])
      .then(([courseData, assignData]) => {
        const found = courseData.courses?.find((c: CourseInfo) => c.id === courseId);
        setCourse(found || null);
        setAssignments(assignData.assignments || []);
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
        <h1 className="page-title" style={{ marginTop: 6 }}>Assignments</h1>
        <p className="page-subtitle">
          {assignments.length} assignment{assignments.length !== 1 ? 's' : ''} · Click to view
        </p>
        <hr className="page-divider" />
      </div>

      <div className="list-page">
        {loading ? (
          <div className="loading-state">
            <div className="loading-spinner" />
            <p>Loading assignments…</p>
          </div>
        ) : assignments.length === 0 ? (
          <div className="empty-state-page">
            <p style={{ fontSize: '2.5rem' }}>📋</p>
            <p>No assignments found for this course.</p>
          </div>
        ) : (
          <>
            <p className="section-label">All Assignments</p>
            <div className="item-grid">
              {assignments.map((a, idx) => (
                <div
                  key={a.id}
                  className="item-card"
                  onClick={() => router.push(`/courses/${courseId}/assignments/${a.id}`)}
                >
                  <div
                    className="item-card-banner"
                    style={{ background: 'linear-gradient(140deg, #1e8449 0%, #27ae60 100%)' }}
                  >
                    <div className="item-card-banner-icon">
                      <AssignmentIcon size={40} />
                    </div>
                    <span className="item-card-banner-num">{formatNum(idx + 1)}</span>
                  </div>

                  <div className="item-card-body">
                    <div className="item-card-title">{formatLabel(a.id)}</div>
                    <div className="item-card-meta">{a.filename}</div>
                  </div>

                  <div className="item-card-footer">
                    <span className="item-card-stat">Markdown</span>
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
