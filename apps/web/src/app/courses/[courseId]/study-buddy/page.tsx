'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { WsClient, type CourseInfo, type Citation, type TutorState } from '@/lib/ws-client';
import { MicCapture } from '@/lib/mic-capture';
import { AudioPlayer } from '@/lib/audio-player';
import ReactMarkdown from 'react-markdown';

interface TranscriptEntry {
  role: 'user' | 'assistant' | 'partial' | 'streaming';
  text: string;
  id: string;
}

function BackIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

export default function StudyBuddyPage() {
  const params = useParams();
  const courseId = params.courseId as string;
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedLecture = searchParams.get('lecture') || '';

  const wsRef = useRef<WsClient | null>(null);
  const micRef = useRef<MicCapture | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);

  const [connected, setConnected] = useState(false);
  const [courses, setCourses] = useState<CourseInfo[]>([]);
  const [selectedCourse, setSelectedCourse] = useState(courseId);
  const [selectedLecture, setSelectedLecture] = useState('');
  const [sessionActive, setSessionActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [tutorState, setTutorState] = useState<TutorState>('listening');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [textInput, setTextInput] = useState('');
  const [error, setError] = useState('');
  const [streamingText, setStreamingText] = useState('');

  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const streamingTextRef = useRef('');
  /** True while tutor audio is playing (ElevenLabs or browser TTS). Mic is not sent to server during this time to prevent echo. */
  const ttsPlayingRef = useRef(false);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, streamingText]);

  useEffect(() => {
    const ws = new WsClient();
    wsRef.current = ws;
    micRef.current = new MicCapture();
    const player = new AudioPlayer(() => {
      ttsPlayingRef.current = false;
    });
    playerRef.current = player;

    const unsub = ws.onEvent((event) => {
      switch (event.type) {
        case 'session.ready':
          setConnected(true);
          setCourses(event.courses);
          // Pre-select the course from URL, fallback to first
          const match = event.courses.find((c: CourseInfo) => c.id === courseId);
          const targetCourse = match || event.courses[0];
          if (targetCourse) {
            setSelectedCourse(targetCourse.id);
            const defaultLecture = preselectedLecture
              ? targetCourse.lectures.find((l: any) => l.id === preselectedLecture)?.id
              : undefined;
            setSelectedLecture(defaultLecture || targetCourse.lectures[0]?.id || '');
          }
          break;

        case 'stt.partial':
          setTranscript(prev => {
            const filtered = prev.filter(t => t.role !== 'partial');
            return [...filtered, { role: 'partial', text: event.text, id: `partial-${Date.now()}` }];
          });
          break;

        case 'stt.final':
          setTranscript(prev => {
            const filtered = prev.filter(t => t.role !== 'partial');
            return [...filtered, { role: 'user', text: event.text, id: `user-${Date.now()}` }];
          });
          break;

        case 'rag.citations':
          setCitations(event.citations);
          break;

        case 'llm.token':
          streamingTextRef.current += event.token;
          setStreamingText(streamingTextRef.current);
          break;

        case 'tts.audio':
          if (event.audio_base64) {
            ttsPlayingRef.current = true;
            playerRef.current?.enqueue(event.audio_base64);
          }
          if (event.isLast) {
            const finalText = streamingTextRef.current;
            if (finalText) {
              setTranscript(prev => [...prev, { role: 'assistant', text: finalText, id: `assistant-${Date.now()}` }]);
              streamingTextRef.current = '';
              setStreamingText('');
            }
          }
          break;

        case 'tts.fallback':
          if (event.text.trim()) {
            ttsPlayingRef.current = true;
            const utterance = new SpeechSynthesisUtterance(event.text);
            utterance.rate = 0.95;
            utterance.onend = () => {
              ttsPlayingRef.current = false;
            };
            window.speechSynthesis.speak(utterance);
          }
          break;

        case 'tutor.state':
          setTutorState(event.state);
          if (event.state === 'thinking') {
            ttsPlayingRef.current = false;
            playerRef.current?.stop();
            playerRef.current?.reset();
            window.speechSynthesis.cancel();
          }
          if (event.state === 'listening') {
            const remaining = streamingTextRef.current;
            if (remaining) {
              setTranscript(prev => [...prev, { role: 'assistant', text: remaining, id: `assistant-${Date.now()}` }]);
              streamingTextRef.current = '';
              setStreamingText('');
            }
          }
          break;

        case 'error':
          setError(event.message);
          setTimeout(() => setError(''), 5000);
          break;
      }
    });

    ws.connect();
    const interval = setInterval(() => setConnected(ws.connected), 1000);

    return () => {
      unsub();
      clearInterval(interval);
      ws.disconnect();
      micRef.current?.stop();
    };
  }, [courseId]);

  const selectedCourseData = courses.find(c => c.id === selectedCourse);
  const lectures = selectedCourseData?.lectures || [];

  const handleStartSession = useCallback(() => {
    if (!selectedCourse || !selectedLecture) return;
    wsRef.current?.sessionStart(selectedCourse, selectedLecture);
    setSessionActive(true);
    setTranscript([]);
    setCitations([]);
    streamingTextRef.current = '';
    setStreamingText('');
  }, [selectedCourse, selectedLecture]);

  const handleStopSession = useCallback(() => {
    ttsPlayingRef.current = false;
    wsRef.current?.sessionStop();
    micRef.current?.stop();
    playerRef.current?.stop();
    window.speechSynthesis.cancel();
    setSessionActive(false);
    setMicActive(false);
  }, []);

  const handleToggleMic = useCallback(async () => {
    if (micActive) {
      micRef.current?.stop();
      setMicActive(false);
    } else {
      try {
        await playerRef.current?.ensureResumed();
        await micRef.current?.start((pcm16Base64, sampleRate) => {
          // Don't send mic while tutor is speaking — prevents echo (server + browser TTS)
          if (!ttsPlayingRef.current) {
            wsRef.current?.sendAudioChunk(pcm16Base64, sampleRate);
          }
        });
        setMicActive(true);
      } catch (err: any) {
        setError(`Microphone error: ${err.message}`);
        setTimeout(() => setError(''), 5000);
      }
    }
  }, [micActive]);

  const handleInterrupt = useCallback(() => {
    ttsPlayingRef.current = false;
    playerRef.current?.stop();
    window.speechSynthesis.cancel();
    playerRef.current?.reset();
    wsRef.current?.sendInterrupt();
    const interruptedText = streamingTextRef.current;
    if (interruptedText) {
      setTranscript(prev => [...prev, { role: 'assistant', text: interruptedText + ' [interrupted]', id: `assistant-${Date.now()}` }]);
      streamingTextRef.current = '';
      setStreamingText('');
    }
  }, []);

  const handleSendText = useCallback(() => {
    if (!textInput.trim() || !sessionActive) return;
    ttsPlayingRef.current = false;
    playerRef.current?.stop();
    playerRef.current?.reset();
    window.speechSynthesis.cancel();
    wsRef.current?.sendText(textInput.trim());
    setTextInput('');
  }, [textInput, sessionActive]);

  return (
    <div className="tutor-page">
      {/* Header */}
      <div className="tutor-header">
        <div className="tutor-header-left">
          <button
            className="course-back-btn"
            onClick={() => router.push(`/courses/${courseId}`)}
            style={{ marginRight: 4 }}
          >
            <BackIcon />
            {courseId}
          </button>
          <h1>StudyBuddy</h1>
        </div>
        <div className="status-badges">
          <span className={`badge ${connected ? 'badge-connected' : 'badge-disconnected'}`}>
            {connected ? 'Connected' : 'Disconnected'}
          </span>
          {sessionActive && (
            <span className={`badge badge-${tutorState}`}>{tutorState}</span>
          )}
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="tutor-main">
        {/* Left Panel */}
        <div className="left-panel">
          <div className="panel-title">Session Setup</div>

          <div className="select-group">
            <label>Course</label>
            <div className="select-locked">
              {courseId}
            </div>
          </div>

          <div className="select-group">
            <label>Lecture</label>
            <select
              value={selectedLecture}
              onChange={e => setSelectedLecture(e.target.value)}
              disabled={sessionActive}
            >
              {lectures.length === 0 && <option value="">No lectures</option>}
              {lectures.map(l => (
                <option key={l.id} value={l.id}>{l.name} ({l.slideCount} slides)</option>
              ))}
            </select>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border)' }} />

          {!sessionActive ? (
            <button
              className="btn btn-primary"
              onClick={handleStartSession}
              disabled={!selectedCourse || !selectedLecture || !connected}
            >
              Start Tutor
            </button>
          ) : (
            <button className="btn btn-danger" onClick={handleStopSession}>
              Stop Session
            </button>
          )}

          {sessionActive && (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              <p>Session: {selectedCourse}/{selectedLecture}</p>
              <p style={{ marginTop: 6 }}>Use mic or type to ask questions.</p>
            </div>
          )}
        </div>

        {/* Center Panel */}
        <div className="center-panel">
          <div className="transcript-area">
            {transcript.length === 0 && !streamingText && (
              <div className="empty-state">
                <p style={{ fontSize: '2rem' }}>🎓</p>
                <p>Select a lecture and start your session.</p>
                <p>Ask questions by voice or text!</p>
              </div>
            )}

            {transcript.map(entry => (
              <div key={entry.id} className={`transcript-msg transcript-${entry.role}`}>
                {entry.role === 'assistant' ? (
                  <div className="tutor-md"><ReactMarkdown>{entry.text}</ReactMarkdown></div>
                ) : (
                  entry.text
                )}
              </div>
            ))}

            {streamingText && (
              <div className="transcript-msg transcript-streaming">
                <div className="tutor-md"><ReactMarkdown>{streamingText}</ReactMarkdown></div>
                <span style={{ animation: 'pulse 1s infinite' }}>|</span>
              </div>
            )}

            <div ref={transcriptEndRef} />
          </div>

          {/* Input */}
          <div className="input-area">
            <button
              className={`mic-btn ${micActive ? 'active' : ''}`}
              onClick={handleToggleMic}
              disabled={!sessionActive}
              title={micActive ? 'Stop mic' : 'Start mic'}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </svg>
            </button>

            <input
              className="text-input"
              type="text"
              placeholder={sessionActive ? 'Type a question...' : 'Start a session first'}
              value={textInput}
              onChange={e => setTextInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSendText(); }}
              disabled={!sessionActive}
            />

            <button
              className="btn btn-primary"
              onClick={handleSendText}
              disabled={!sessionActive || !textInput.trim()}
              style={{ padding: '8px 14px' }}
            >
              Send
            </button>

            <button
              className="interrupt-btn"
              onClick={handleInterrupt}
              disabled={!sessionActive}
              title="Interrupt (stop current response, then ask next question)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            </button>
          </div>
        </div>

        {/* Right Panel */}
        <div className="right-panel">
          <div className="panel-title">Cited Slides</div>

          {citations.length === 0 ? (
            <div className="empty-state" style={{ padding: '20px 0' }}>
              <p>Slide citations will appear here.</p>
            </div>
          ) : (
            citations.map((c, i) => (
              <div key={`${c.slide}-${i}`} className="citation-card">
                <div className="citation-header">Slide {c.slide}</div>
                <div className="citation-excerpt">{c.excerpt}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
