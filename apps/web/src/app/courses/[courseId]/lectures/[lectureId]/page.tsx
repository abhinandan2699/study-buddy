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
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function NotesTabIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function SlidesTabIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <line x1="8" y1="21" x2="16" y2="21" />
      <line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  );
}

function formatLectureNum(id: string) {
  const match = id.match(/\d+$/);
  return match ? String(parseInt(match[0])).padStart(2, '0') : id;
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

  const lecNum = formatLectureNum(lectureId);

  return (
    <>
      {/* ── Hero Banner ─────────────────────────────────── */}
      <div className="lecture-hero">
        <span className="lecture-hero-bg-num">{lecNum}</span>

        <button
          className="lecture-hero-back"
          onClick={() => router.push(`/courses/${courseId}/lectures`)}
        >
          <BackIcon />
          Lectures
        </button>

        <h1 className="lecture-hero-title">{lectureId}</h1>

        <div className="lecture-hero-meta">
          <span className="lecture-hero-meta-text">{courseId}</span>
          <span className="lecture-hero-pill">
            {data?.slides.length ?? '—'} slides
          </span>
        </div>

        {/* Tabs flush with bottom of hero */}
        <div className="lecture-hero-tabs">
          <button
            className={`lecture-hero-tab ${tab === 'notes' ? 'active' : ''}`}
            onClick={() => setTab('notes')}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <NotesTabIcon /> Notes
            </span>
          </button>
          <button
            className={`lecture-hero-tab ${tab === 'slides' ? 'active' : ''}`}
            onClick={() => setTab('slides')}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <SlidesTabIcon /> Slides ({data?.slides.length ?? 0})
            </span>
          </button>
        </div>
      </div>

      {/* ── Content ─────────────────────────────────────── */}
      <div className="list-page" style={{ paddingTop: 28 }}>
        {loading ? (
          <div className="loading-state">
            <div className="loading-spinner" />
            <p>Loading lecture…</p>
          </div>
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
                  hr: () => <hr className="md-hr" />,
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
