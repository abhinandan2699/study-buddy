'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import ReactMarkdown from 'react-markdown';

function BackIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

function formatLabel(id: string) {
  return id.replace(/([A-Za-z]+)(\d+)/, '$1 $2').replace(/_/g, ' ');
}

function formatNum(id: string) {
  const match = id.match(/\d+$/);
  return match ? String(parseInt(match[0])).padStart(2, '0') : '';
}

export default function AssignmentDetailPage() {
  const params = useParams();
  const courseId = params.courseId as string;
  const assignmentId = params.assignmentId as string;
  const router = useRouter();

  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`http://localhost:3001/courses/${courseId}/assignments/${assignmentId}`)
      .then(r => r.json())
      .then(data => { setContent(data.content || null); setLoading(false); })
      .catch(() => setLoading(false));
  }, [courseId, assignmentId]);

  const aNum = formatNum(assignmentId);
  const aLabel = formatLabel(assignmentId);

  return (
    <>
      {/* ── Hero Banner ─────────────────────────────────── */}
      <div className="lecture-hero" style={{ background: 'linear-gradient(140deg, #1e8449 0%, #27ae60 100%)' }}>
        <span className="lecture-hero-bg-num">{aNum}</span>

        <button
          className="lecture-hero-back"
          onClick={() => router.push(`/courses/${courseId}/assignments`)}
        >
          <BackIcon />
          Assignments
        </button>

        <h1 className="lecture-hero-title">{aLabel}</h1>

        <div className="lecture-hero-meta">
          <span className="lecture-hero-meta-text">{courseId}</span>
          <span className="lecture-hero-pill">Markdown</span>
        </div>

        {/* Spacer so tab area aligns */}
        <div style={{ height: 12 }} />
      </div>

      {/* ── Content ─────────────────────────────────────── */}
      <div className="list-page" style={{ paddingTop: 28 }}>
        {loading ? (
          <div className="loading-state">
            <div className="loading-spinner" />
            <p>Loading assignment…</p>
          </div>
        ) : !content ? (
          <div className="empty-state-page"><p>Assignment not found.</p></div>
        ) : (
          <div className="lecture-notes-body">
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
              {content}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </>
  );
}
