// ── WebSocket Protocol Types ──

// Client -> Server events
export type SessionMode = 'lecture' | 'assignment';

export interface SessionStartEvent {
  type: 'session.start';
  courseId: string;
  /** When mode is 'lecture' */
  lectureId?: string;
  /** When mode is 'assignment' */
  assignmentId?: string;
  mode: SessionMode;
}

export interface AudioChunkEvent {
  type: 'audio.chunk';
  pcm16_base64: string;
  sampleRate: number;
}

export interface UserTextEvent {
  type: 'user.text';
  text: string;
}

export interface InterruptEvent {
  type: 'interrupt';
}

export interface SessionStopEvent {
  type: 'session.stop';
}

export type ClientEvent =
  | SessionStartEvent
  | AudioChunkEvent
  | UserTextEvent
  | InterruptEvent
  | SessionStopEvent;

// Server -> Client events
export interface AssignmentInfo {
  id: string;
  name: string;
}

export interface CourseInfo {
  id: string;
  name: string;
  lectures: LectureInfo[];
  assignments: AssignmentInfo[];
}

export interface LectureInfo {
  id: string;
  name: string;
  slideCount: number;
}

export interface SessionReadyEvent {
  type: 'session.ready';
  courses: CourseInfo[];
}

export interface SttPartialEvent {
  type: 'stt.partial';
  text: string;
}

export interface SttFinalEvent {
  type: 'stt.final';
  text: string;
}

export interface Citation {
  slide: number;
  excerpt: string;
}

export interface RagCitationsEvent {
  type: 'rag.citations';
  citations: Citation[];
}

export interface LlmTokenEvent {
  type: 'llm.token';
  token: string;
}

export interface TtsAudioEvent {
  type: 'tts.audio';
  audio_base64: string;
  isLast: boolean;
}

export interface TtsFallbackEvent {
  type: 'tts.fallback';
  text: string;
}

export type TutorState = 'listening' | 'thinking' | 'speaking';

export interface TutorStateEvent {
  type: 'tutor.state';
  state: TutorState;
}

export interface ErrorEvent {
  type: 'error';
  message: string;
}

export type ServerEvent =
  | SessionReadyEvent
  | SttPartialEvent
  | SttFinalEvent
  | RagCitationsEvent
  | LlmTokenEvent
  | TtsAudioEvent
  | TtsFallbackEvent
  | TutorStateEvent
  | ErrorEvent;

// ── Domain types ──

export interface Slide {
  slideNumber: number;
  text: string;
}

export interface Lecture {
  courseId: string;
  lectureId: string;
  slides: Slide[];
}

export interface SlideChunk {
  courseId: string;
  lectureId: string;
  slideNumber: number;
  text: string;
  embedding?: number[];
}
