'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';

interface AssignmentInfo {
  id: string;
  filename: string;
}

function formatCourseName(id: string) {
  return id.replace(/([A-Za-z]+)(\d+)/, '$1 $2');
}

function BackIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function AssignmentRowIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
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

export default function AssignmentsPage() {
  const params = useParams();
  const courseId = params.courseId as string;
  const router = useRouter();
  const [assignments, setAssignments] = useState<AssignmentInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`http://localhost:3001/courses/${courseId}/assignments`)
      .then(r => r.json())
      .then(data => { setAssignments(data.assignments || []); setLoading(false); })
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
        <h1 className="page-title" style={{ marginTop: 4 }}>Assignments</h1>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>
          {assignments.length} assignment{assignments.length !== 1 ? 's' : ''} · Click to view
        </p>
        <hr className="page-divider" />
      </div>

      <div className="dashboard-page">
        {loading ? (
          <div className="loading-state"><p>Loading assignments...</p></div>
        ) : assignments.length === 0 ? (
          <div className="empty-state-page">
            <p style={{ fontSize: '2rem' }}>📋</p>
            <p>No assignments found for this course.</p>
          </div>
        ) : (
          <div className="lecture-list">
            {assignments.map((a, idx) => (
              <div
                key={a.id}
                className="lecture-row"
                onClick={() => router.push(`/courses/${courseId}/assignments/${a.id}`)}
              >
                <div className="lecture-row-num-badge" style={{ background: '#1e7145' }}>{idx + 1}</div>
                <div className="lecture-row-icon" style={{ color: '#1e7145' }}><AssignmentRowIcon /></div>
                <div className="lecture-row-body">
                  <div className="lecture-row-title">{a.id.replace(/_/g, ' ')}</div>
                  <div className="lecture-row-meta">Markdown document</div>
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
