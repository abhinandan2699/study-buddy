/**
 * WebSocket client for StudyBuddy realtime protocol.
 * Handles connection, reconnection, and typed message dispatch.
 */

// Inline the types to avoid workspace dependency issues with Next.js
export interface AssignmentInfo {
  id: string;
  name: string;
}

export interface CourseInfo {
  id: string;
  name: string;
  lectures: LectureInfo[];
  assignments?: AssignmentInfo[];
}

export interface LectureInfo {
  id: string;
  name: string;
  slideCount: number;
}

export type SessionMode = 'lecture' | 'assignment';

export interface Citation {
  slide: number;
  excerpt: string;
}

export type TutorState = 'listening' | 'thinking' | 'speaking';

// Server events
export type ServerEvent =
  | { type: 'session.ready'; courses: CourseInfo[] }
  | { type: 'stt.partial'; text: string }
  | { type: 'stt.final'; text: string }
  | { type: 'rag.citations'; citations: Citation[] }
  | { type: 'llm.token'; token: string }
  | { type: 'tts.audio'; audio_base64: string; isLast: boolean }
  | { type: 'tts.fallback'; text: string }
  | { type: 'tutor.state'; state: TutorState }
  | { type: 'error'; message: string };

export type WsEventHandler = (event: ServerEvent) => void;

export class WsClient {
  private ws: WebSocket | null = null;
  private handlers = new Set<WsEventHandler>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private url: string;
  private _connected = false;

  constructor(url?: string) {
    this.url = url || `ws://localhost:3001/ws`;
  }

  get connected() {
    return this._connected;
  }

  connect() {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        console.log('[ws] Connected');
        this._connected = true;
      };

      this.ws.onmessage = (e) => {
        try {
          const event: ServerEvent = JSON.parse(e.data as string);
          for (const handler of this.handlers) {
            handler(event);
          }
        } catch (err) {
          console.error('[ws] Parse error:', err);
        }
      };

      this.ws.onclose = () => {
        console.log('[ws] Disconnected');
        this._connected = false;
        this.scheduleReconnect();
      };

      this.ws.onerror = (err) => {
        console.error('[ws] Error:', err);
      };
    } catch (err) {
      console.error('[ws] Connection failed:', err);
      this.scheduleReconnect();
    }
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this._connected = false;
  }

  onEvent(handler: WsEventHandler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  send(event: Record<string, unknown>) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(event));
    }
  }

  sessionStart(courseId: string, mode: SessionMode, lectureId?: string, assignmentId?: string) {
    this.send({ type: 'session.start', courseId, mode, lectureId, assignmentId });
  }

  sendAudioChunk(pcm16Base64: string, sampleRate: number) {
    this.send({ type: 'audio.chunk', pcm16_base64: pcm16Base64, sampleRate });
  }

  sendText(text: string) {
    this.send({ type: 'user.text', text });
  }

  sendInterrupt() {
    this.send({ type: 'interrupt' });
  }

  sessionStop() {
    this.send({ type: 'session.stop' });
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 2000);
  }
}
