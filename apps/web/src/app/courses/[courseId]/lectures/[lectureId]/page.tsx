'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import ReactMarkdown from 'react-markdown';

interface Slide {
  slideNumber: number;
  text: string;
}

interface LectureData {
  courseId: string;
  lectureId: string;
  slides: Slide[];
  notes: string | null;
}

function BackIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function formatCourseName(id: string) {
  return id.replace(/([A-Za-z]+)(\d+)/, '$1 $2');
}

export default function LectureDetailPage() {
  const params = useParams();
  const courseId = params.courseId as string;
  const lectureId = params.lectureId as string;
  const router = useRouter();

  const [data, setData] = useState<LectureData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'notes' | 'slides'>('notes');

  useEffect(() => {
    fetch(`http://localhost:3001/courses/${courseId}/lectures/${lectureId}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [courseId, lectureId]);

  const displayCourse = formatCourseName(courseId);

  return (
    <>
      <div className="page-header">
        <button className="course-back-btn" onClick={() => router.push(`/courses/${courseId}/lectures`)}>
          <BackIcon />
          Lectures
        </button>
        <h1 className="page-title" style={{ marginTop: 4 }}>{lectureId}</h1>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 2 }}>
          {displayCourse} · {data?.slides.length ?? '—'} slides
        </p>

        <div className="lecture-tabs">
          <button
            className={`lecture-tab ${tab === 'notes' ? 'active' : ''}`}
            onClick={() => setTab('notes')}
          >
            Notes
          </button>
          <button
            className={`lecture-tab ${tab === 'slides' ? 'active' : ''}`}
            onClick={() => setTab('slides')}
          >
            Slides ({data?.slides.length ?? 0})
          </button>
        </div>
        <hr className="page-divider" style={{ marginTop: 0 }} />
      </div>

      <div className="dashboard-page" style={{ paddingTop: 0 }}>
        {loading ? (
          <div className="loading-state"><p>Loading lecture...</p></div>
        ) : !data ? (
          <div className="empty-state-page"><p>Lecture not found.</p></div>
        ) : tab === 'notes' ? (
          <div className="lecture-notes-body">
            {data.notes ? (
              <ReactMarkdown
                components={{
                  h1: ({ children }) => <h1 className="md-h1">{children}</h1>,
                  h2: ({ children }) => <h2 className="md-h2">{children}</h2>,
                  h3: ({ children }) => <h3 className="md-h3">{children}</h3>,
                  p: ({ children }) => <p className="md-p">{children}</p>,
                  ul: ({ children }) => <ul className="md-ul">{children}</ul>,
                  ol: ({ children }) => <ol className="md-ol">{children}</ol>,
                  li: ({ children }) => <li className="md-li">{children}</li>,
                  blockquote: ({ children }) => <blockquote className="md-blockquote">{children}</blockquote>,
                  code: ({ inline, children }: any) =>
                    inline
                      ? <code className="md-code-inline">{children}</code>
                      : <pre className="md-pre"><code>{children}</code></pre>,
                  table: ({ children }) => <div className="md-table-wrap"><table className="md-table">{children}</table></div>,
                  strong: ({ children }) => <strong className="md-strong">{children}</strong>,
                }}
              >
                {data.notes}
              </ReactMarkdown>
            ) : (
              <div className="empty-state-page">
                <p>No notes available for this lecture.</p>
              </div>
            )}
          </div>
        ) : (
          <div className="slides-list">
            {data.slides.map(slide => (
              <div key={slide.slideNumber} className="slide-card">
                <div className="slide-badge">Slide {slide.slideNumber}</div>
                <pre className="slide-text">{slide.text}</pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
