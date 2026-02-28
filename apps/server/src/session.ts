import type { WebSocket } from 'ws';
import type {
  ClientEvent,
  ServerEvent,
  Citation,
  TutorState,
  SessionMode,
} from '@studybuddy/shared';
import { LectureStore } from './services/lectureStore.js';
import { VectorIndex } from './services/vectorIndex.js';
import { streamLlmResponse } from './services/llm.js';
import { streamTts } from './services/tts.js';
import { createSttProvider, type SttProvider } from './services/stt.js';

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

export class Session {
  private courseId: string | null = null;
  private lectureId: string | null = null;
  private assignmentId: string | null = null;
  private mode: SessionMode = 'lecture';
  private sttProvider: SttProvider | null = null;
  private currentAbort: AbortController | null = null;
  private state: TutorState = 'listening';
  private conversationHistory: ConversationMessage[] = [];
  private isProcessing = false;

  constructor(
    private ws: WebSocket,
    private lectureStore: LectureStore,
    private vectorIndex: VectorIndex,
  ) {
    this.ws.on('message', (data: Buffer | string) => {
      try {
        const event: ClientEvent = JSON.parse(data.toString());
        this.handleEvent(event);
      } catch (err) {
        this.sendError('Invalid message format');
      }
    });

    this.ws.on('close', () => {
      this.cleanup();
    });

    // Send course list on connect
    this.send({
      type: 'session.ready',
      courses: this.lectureStore.getCourses(),
    });
  }

  private handleEvent(event: ClientEvent) {
    switch (event.type) {
      case 'session.start':
        this.handleSessionStart(event.courseId, event.mode, event.lectureId, event.assignmentId);
        break;
      case 'audio.chunk':
        this.handleAudioChunk(event.pcm16_base64, event.sampleRate);
        break;
      case 'user.text':
        this.handleUserText(event.text);
        break;
      case 'interrupt':
        this.handleInterrupt();
        break;
      case 'session.stop':
        this.handleSessionStop();
        break;
    }
  }

  private handleSessionStart(courseId: string, mode: SessionMode, lectureId?: string, assignmentId?: string) {
    this.courseId = courseId;
    this.mode = mode;
    this.lectureId = mode === 'lecture' ? (lectureId ?? null) : null;
    this.assignmentId = mode === 'assignment' ? (assignmentId ?? null) : null;
    this.conversationHistory = [];
    this.setState('listening');
    const target = mode === 'lecture' ? `lecture ${this.lectureId}` : `assignment ${this.assignmentId}`;
    console.log(`[session] Started: ${courseId}/${target}`);

    // Create STT provider
    this.sttProvider?.close();
    this.sttProvider = createSttProvider({
      onPartial: (text) => {
        this.send({ type: 'stt.partial', text });
      },
      onFinal: (text) => {
        this.send({ type: 'stt.final', text });
        if (text.trim()) {
          this.processQuery(text.trim());
        }
      },
      onError: (err) => {
        console.error('[session] STT error:', err.message);
        this.sendError(`STT error: ${err.message}`);
      },
    });
  }

  private handleAudioChunk(pcm16Base64: string, _sampleRate: number) {
    // Don't feed mic to STT while the tutor is speaking — avoids transcribing
    // the speaker (echo) as the user's next message.
    if (this.state === 'speaking') {
      return;
    }
    if (!this.sttProvider) {
      return;
    }
    const buffer = Buffer.from(pcm16Base64, 'base64');
    this.sttProvider.sendAudio(buffer);
  }

  private handleUserText(text: string) {
    if (!text.trim()) return;
    this.send({ type: 'stt.final', text });
    this.processQuery(text.trim());
  }

  private handleInterrupt() {
    console.log('[session] Interrupt received');
    if (this.currentAbort) {
      this.currentAbort.abort();
      this.currentAbort = null;
    }
    this.isProcessing = false;
    this.setState('listening');
  }

  private handleSessionStop() {
    this.cleanup();
    this.courseId = null;
    this.lectureId = null;
    this.setState('listening');
  }

  private async processQuery(query: string) {
    if (!this.courseId) {
      this.sendError('No course selected. Start a session first.');
      return;
    }
    if (this.mode === 'lecture' && !this.lectureId) {
      this.sendError('No lecture selected. Start a session first.');
      return;
    }
    if (this.mode === 'assignment' && !this.assignmentId) {
      this.sendError('No assignment selected. Start a session first.');
      return;
    }

    // Cancel any in-progress generation
    if (this.currentAbort) {
      this.currentAbort.abort();
    }

    this.isProcessing = true;
    this.currentAbort = new AbortController();
    const { signal } = this.currentAbort;

    this.setState('thinking');
    // Remember this question even if we get interrupted (so next answer has full context)
    this.conversationHistory.push({ role: 'user', content: query });

    try {
      let slideContext = '';
      let assignmentContext = '';
      const citations: Citation[] = [];

      if (this.mode === 'lecture' && this.lectureId) {
        // 1a. Lecture: RAG retrieval and slide context
        const ragCitations = await this.vectorIndex.query(
          query,
          this.courseId,
          this.lectureId,
        );
        citations.push(...ragCitations);
        if (signal.aborted) return;
        this.send({ type: 'rag.citations', citations });
        const slideNumbers = citations.map(c => c.slide);
        slideContext = this.vectorIndex.getSlideTexts(
          this.courseId!,
          this.lectureId!,
          slideNumbers,
        );
      } else if (this.mode === 'assignment' && this.assignmentId) {
        // 1b. Assignment: load full assignment content (no RAG)
        const content = this.lectureStore.getAssignmentContent(this.courseId!, this.assignmentId!);
        if (!content) {
          this.sendError('Assignment content not found.');
          return;
        }
        assignmentContext = content;
        this.send({
          type: 'rag.citations',
          citations: [{ slide: 0, excerpt: `Assignment: ${this.assignmentId}` }],
        });
      }

      if (signal.aborted) return;

      // 2. Stream LLM response (full session history; current user message already at end, so pass rest to avoid duplicate)
      let fullResponse = '';
      const llmResult = await streamLlmResponse({
        mode: this.mode,
        slideContext,
        assignmentContext,
        userQuery: query,
        conversationHistory: this.conversationHistory.slice(0, -1),
        signal,
        onToken: (token) => {
          if (signal.aborted) return;
          fullResponse += token;
          this.send({ type: 'llm.token', token });
        },
      });

      if (signal.aborted) return;

      fullResponse = llmResult;

      // Save assistant reply to history (user was already pushed at start)
      this.conversationHistory.push({ role: 'assistant', content: fullResponse });

      // 3. Stream TTS — buffer small chunks into ~32KB pieces
      //    so the browser can decode complete MP3 frames without jitter
      this.setState('speaking');

      const TTS_BUFFER_SIZE = 32 * 1024; // 32KB minimum before sending
      let ttsBuffer = Buffer.alloc(0);

      await streamTts({
        text: fullResponse,
        signal,
        onFallback: (text) => {
          if (!signal.aborted) this.send({ type: 'tts.fallback', text });
        },
        onAudioChunk: (chunk, isLast) => {
          if (signal.aborted) return;

          if (chunk.length > 0) {
            ttsBuffer = Buffer.concat([ttsBuffer, chunk]);
          }

          if (isLast) {
            // Flush whatever remains
            if (ttsBuffer.length > 0) {
              this.send({
                type: 'tts.audio',
                audio_base64: ttsBuffer.toString('base64'),
                isLast: true,
              });
            } else {
              this.send({ type: 'tts.audio', audio_base64: '', isLast: true });
            }
            ttsBuffer = Buffer.alloc(0);
          } else if (ttsBuffer.length >= TTS_BUFFER_SIZE) {
            // Send buffered chunk
            this.send({
              type: 'tts.audio',
              audio_base64: ttsBuffer.toString('base64'),
              isLast: false,
            });
            ttsBuffer = Buffer.alloc(0);
          }
        },
      });

      if (!signal.aborted) {
        this.setState('listening');
      }
    } catch (err: any) {
      if (err.name === 'AbortError' || signal.aborted) {
        console.log('[session] Query processing aborted');
        // Mark this turn as interrupted so next answer has full context
        this.conversationHistory.push({ role: 'assistant', content: '[Interrupted]' });
        return;
      }
      console.error('[session] Query processing error:', err);
      this.sendError(`Error: ${err.message}`);
      this.setState('listening');
    } finally {
      if (this.currentAbort?.signal === signal) {
        this.currentAbort = null;
      }
      this.isProcessing = false;
    }
  }

  private setState(state: TutorState) {
    this.state = state;
    // When tutor starts speaking, flush STT buffer so we don't transcribe echo
    if (state === 'speaking') {
      this.sttProvider?.flush?.();
    }
    this.send({ type: 'tutor.state', state });
  }

  private send(event: ServerEvent) {
    if (this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(event));
    }
  }

  private sendError(message: string) {
    this.send({ type: 'error', message });
  }

  private cleanup() {
    if (this.currentAbort) {
      this.currentAbort.abort();
      this.currentAbort = null;
    }
    this.sttProvider?.close();
    this.sttProvider = null;
  }
}
