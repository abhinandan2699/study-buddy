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
import { agentStreamResponse, streamLlmResponse, type ToolExecutors } from './services/llm.js';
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
      let fullResponse = '';

      if (this.mode === 'assignment' && this.assignmentId) {
        // ── Assignment mode: simple LLM streaming (no agent tools) ──
        const content = this.lectureStore.getAssignmentContent(this.courseId!, this.assignmentId!);
        if (!content) {
          this.sendError('Assignment content not found.');
          return;
        }
        this.send({
          type: 'rag.citations',
          citations: [{ slide: 0, excerpt: `Assignment: ${this.assignmentId}` }],
        });

        if (signal.aborted) return;

        fullResponse = await streamLlmResponse({
          mode: 'assignment',
          assignmentContext: content,
          userQuery: query,
          conversationHistory: this.conversationHistory.slice(0, -1),
          signal,
          onToken: (token) => {
            if (signal.aborted) return;
            this.send({ type: 'llm.token', token });
          },
        });
      } else {
        // ── Lecture mode: agent loop with tool calling ──
        const tools: ToolExecutors = {
          listCourses: () => {
            return { courses: this.lectureStore.getCourses() };
          },
          searchSlides: async (args) => {
            const citations = await this.vectorIndex.query(args.query, args.courseId, args.lectureId);
            const slideNumbers = citations.map(c => c.slide);
            const slideContext = this.vectorIndex.getSlideTexts(args.courseId, args.lectureId, slideNumbers);
            return { citations, slideContext, courseId: args.courseId, lectureId: args.lectureId };
          },
          getSlides: (args) => {
            const lecture = this.lectureStore.getLecture(args.courseId, args.lectureId);
            if (!lecture) return { error: `Lecture ${args.courseId}/${args.lectureId} not found` };
            return { slides: lecture.slides, slideCount: lecture.slides.length };
          },
          generateQuiz: async (args) => {
            const lecture = this.lectureStore.getLecture(args.courseId, args.lectureId);
            if (!lecture) return { error: `Lecture ${args.courseId}/${args.lectureId} not found` };
            const slideText = lecture.slides.map(s => `[Slide ${s.slideNumber}]\n${s.text}`).join('\n\n');
            const numQ = args.numQuestions || 3;
            let quizText = '';
            await streamLlmResponse({
              mode: 'lecture',
              slideContext: slideText,
              userQuery: `Generate exactly ${numQ} multiple-choice quiz questions based on these lecture slides. For each question, provide 4 options (A-D) and indicate the correct answer. Format as JSON array: [{"question":"...","options":["A)...","B)...","C)...","D)..."],"answer":"A"}]`,
              onToken: (t) => { quizText += t; },
            });
            // Extract JSON array — try parsing progressively to handle trailing text
            const startIdx = quizText.indexOf('[');
            if (startIdx !== -1) {
              const candidate = quizText.slice(startIdx);
              for (let end = candidate.lastIndexOf(']'); end >= 0; end = candidate.lastIndexOf(']', end - 1)) {
                try {
                  const parsed = JSON.parse(candidate.slice(0, end + 1));
                  return { quiz: parsed };
                } catch { /* try shorter substring */ }
              }
            }
            return { quiz: quizText };
          },
        };

        const agentResult = await agentStreamResponse({
          userQuery: query,
          courseId: this.courseId,
          lectureId: this.lectureId!,
          conversationHistory: this.conversationHistory.slice(0, -1),
          tools,
          signal,
          onToken: (token) => {
            if (signal.aborted) return;
            this.send({ type: 'llm.token', token });
          },
          onToolCall: (name, args) => {
            console.log(`[session] Agent calling tool: ${name}`);
          },
          onToolResult: (name, result) => {
            // Send citations to client when searchSlides returns
            if (name === 'searchSlides' && result?.citations) {
              this.send({ type: 'rag.citations', citations: result.citations });
            }
          },
        });

        fullResponse = agentResult.response;
      }

      if (signal.aborted) return;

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
