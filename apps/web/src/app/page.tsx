'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { WsClient, type CourseInfo, type Citation, type TutorState } from '@/lib/ws-client';
import { MicCapture } from '@/lib/mic-capture';
import { AudioPlayer } from '@/lib/audio-player';

interface TranscriptEntry {
  role: 'user' | 'assistant' | 'partial' | 'streaming';
  text: string;
  id: string;
}

export default function Home() {
  const wsRef = useRef<WsClient | null>(null);
  const micRef = useRef<MicCapture | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);

  const [connected, setConnected] = useState(false);
  const [courses, setCourses] = useState<CourseInfo[]>([]);
  const [selectedCourse, setSelectedCourse] = useState('');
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

  // Auto-scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript, streamingText]);

  // Initialize WS + audio player
  useEffect(() => {
    const ws = new WsClient();
    wsRef.current = ws;
    micRef.current = new MicCapture();
    playerRef.current = new AudioPlayer();

    const unsub = ws.onEvent((event) => {
      switch (event.type) {
        case 'session.ready':
          setConnected(true);
          setCourses(event.courses);
          if (event.courses.length > 0) {
            setSelectedCourse(event.courses[0].id);
            if (event.courses[0].lectures.length > 0) {
              setSelectedLecture(event.courses[0].lectures[0].id);
            }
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
            playerRef.current?.enqueue(event.audio_base64);
          }
          if (event.isLast) {
            // Finalize streaming text as assistant message
            const finalText = streamingTextRef.current;
            if (finalText) {
              setTranscript(prev => [
                ...prev,
                { role: 'assistant', text: finalText, id: `assistant-${Date.now()}` },
              ]);
              streamingTextRef.current = '';
              setStreamingText('');
            }
          }
          break;

        case 'tts.fallback':
          // ElevenLabs failed (e.g. quota) — use browser TTS so voice still works
          if (event.text.trim()) {
            const utterance = new SpeechSynthesisUtterance(event.text);
            utterance.rate = 0.95;
            window.speechSynthesis.speak(utterance);
          }
          break;

        case 'tutor.state':
          setTutorState(event.state);
          // New response starting — stop any current TTS so old voice doesn't overlap the new one
          if (event.state === 'thinking') {
            playerRef.current?.stop();
            playerRef.current?.reset();
            window.speechSynthesis.cancel();
          }
          if (event.state === 'listening') {
            // Finalize any remaining streaming text
            const remaining = streamingTextRef.current;
            if (remaining) {
              setTranscript(prev => [
                ...prev,
                { role: 'assistant', text: remaining, id: `assistant-${Date.now()}` },
              ]);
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

    // Check connection status periodically
    const interval = setInterval(() => {
      setConnected(ws.connected);
    }, 1000);

    return () => {
      unsub();
      clearInterval(interval);
      ws.disconnect();
      micRef.current?.stop();
    };
  }, []);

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
          wsRef.current?.sendAudioChunk(pcm16Base64, sampleRate);
        });
        setMicActive(true);
      } catch (err: any) {
        setError(`Microphone error: ${err.message}`);
        setTimeout(() => setError(''), 5000);
      }
    }
  }, [micActive]);

  const handleInterrupt = useCallback(() => {
    // Stop audio playback immediately (ElevenLabs stream + browser TTS fallback)
    playerRef.current?.stop();
    window.speechSynthesis.cancel();
    playerRef.current?.reset();
    // Tell server to cancel
    wsRef.current?.sendInterrupt();
    // Clear streaming text
    const interruptedText = streamingTextRef.current;
    if (interruptedText) {
      setTranscript(prev => [
        ...prev,
        { role: 'assistant', text: interruptedText + ' [interrupted]', id: `assistant-${Date.now()}` },
      ]);
      streamingTextRef.current = '';
      setStreamingText('');
    }
  }, []);

  const handleSendText = useCallback(() => {
    if (!textInput.trim() || !sessionActive) return;
    // Stop current TTS so the new response's voice plays from the start
    playerRef.current?.stop();
    playerRef.current?.reset();
    window.speechSynthesis.cancel();
    wsRef.current?.sendText(textInput.trim());
    setTextInput('');
  }, [textInput, sessionActive]);

  const handleRescan = useCallback(async () => {
    try {
      const res = await fetch('http://localhost:3001/rescan', { method: 'POST' });
      const data = await res.json();
      setCourses(data.courses || []);
    } catch (err: any) {
      setError(`Rescan failed: ${err.message}`);
      setTimeout(() => setError(''), 5000);
    }
  }, []);

  return (
    <div className="app-container">
      {/* Header */}
      <div className="header">
        <h1>StudyBuddy</h1>
        <div className="status-badges">
          <span className={`badge ${connected ? 'badge-connected' : 'badge-disconnected'}`}>
            {connected ? 'Connected' : 'Disconnected'}
          </span>
          {sessionActive && (
            <span className={`badge badge-${tutorState}`}>
              {tutorState}
            </span>
          )}
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="main-content">
        {/* Left Panel: Course/Lecture Selection */}
        <div className="left-panel">
          <div className="panel-title">Lecture Selection</div>

          <div className="select-group">
            <label>Course</label>
            <select
              value={selectedCourse}
              onChange={(e) => {
                setSelectedCourse(e.target.value);
                const course = courses.find(c => c.id === e.target.value);
                if (course?.lectures.length) {
                  setSelectedLecture(course.lectures[0].id);
                }
              }}
              disabled={sessionActive}
            >
              {courses.length === 0 && <option value="">No courses found</option>}
              {courses.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="select-group">
            <label>Lecture</label>
            <select
              value={selectedLecture}
              onChange={(e) => setSelectedLecture(e.target.value)}
              disabled={sessionActive}
            >
              {lectures.length === 0 && <option value="">No lectures</option>}
              {lectures.map(l => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.slideCount} slides)
                </option>
              ))}
            </select>
          </div>

          <button
            className="btn btn-secondary"
            onClick={handleRescan}
            disabled={sessionActive}
          >
            Rescan Lectures
          </button>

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
            <button
              className="btn btn-danger"
              onClick={handleStopSession}
            >
              Stop Session
            </button>
          )}

          {sessionActive && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              <p>Session: {selectedCourse}/{selectedLecture}</p>
              <p style={{ marginTop: 8 }}>
                Click the mic button or type below to ask questions.
              </p>
            </div>
          )}
        </div>

        {/* Center Panel: Transcript */}
        <div className="center-panel">
          <div className="transcript-area">
            {transcript.length === 0 && !streamingText && (
              <div className="empty-state">
                <p style={{ fontSize: '2rem' }}>&#127891;</p>
                <p>Select a course and lecture, then start the tutor.</p>
                <p>Ask questions by voice or text!</p>
              </div>
            )}

            {transcript.map((entry) => (
              <div
                key={entry.id}
                className={`transcript-msg transcript-${entry.role}`}
              >
                {entry.text}
              </div>
            ))}

            {streamingText && (
              <div className="transcript-msg transcript-streaming">
                {streamingText}
                <span style={{ animation: 'pulse 1s infinite' }}>|</span>
              </div>
            )}

            <div ref={transcriptEndRef} />
          </div>

          {/* Input Area */}
          <div className="input-area">
            <button
              className={`mic-btn ${micActive ? 'active' : ''}`}
              onClick={handleToggleMic}
              disabled={!sessionActive}
              title={micActive ? 'Stop mic' : 'Start mic'}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSendText(); }}
              disabled={!sessionActive}
            />

            <button
              className="btn btn-primary"
              onClick={handleSendText}
              disabled={!sessionActive || !textInput.trim()}
              style={{ padding: '10px 16px' }}
            >
              Send
            </button>

            <button
              className="interrupt-btn"
              onClick={handleInterrupt}
              disabled={!sessionActive || tutorState === 'listening'}
              title="Interrupt (stop current response)"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            </button>
          </div>
        </div>

        {/* Right Panel: Citations */}
        <div className="right-panel">
          <div className="panel-title">Cited Slides</div>

          {citations.length === 0 ? (
            <div className="empty-state">
              <p>Slide citations will appear here when the tutor answers.</p>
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
