import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { WebSocketServer } from 'ws';
import { config, validateConfig } from './config.js';
import { LectureStore } from './services/lectureStore.js';
import { VectorIndex } from './services/vectorIndex.js';
import { Session } from './session.js';

async function main() {
  console.log('╔══════════════════════════════════════╗');
  console.log('║        StudyBuddy Server v0.1        ║');
  console.log('╚══════════════════════════════════════╝');

  // Validate config
  const warnings = validateConfig();

  // Initialize lecture store
  const lectureStore = new LectureStore(config.lectureRoot);
  await lectureStore.scan();

  // Build vector index
  const vectorIndex = new VectorIndex();
  const chunks = lectureStore.getAllSlideChunks();
  if (chunks.length > 0 && (config.openaiApiKey || config.azureOpenaiApiKey)) {
    await vectorIndex.buildIndex(chunks);
  } else {
    console.warn('[main] Skipping embedding index — no API key or no lectures');
  }

  // Express app
  const app = express();
  app.use(express.json());
  app.use((_req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (_req.method === 'OPTIONS') { res.sendStatus(200); return; }
    next();
  });

  app.get('/courses', (_req, res) => {
    res.json({ courses: lectureStore.getCourses() });
  });

  // Lecture slides + notes
  app.get('/courses/:courseId/lectures/:lectureId', (req, res) => {
    const { courseId, lectureId } = req.params;
    const lecture = lectureStore.getLecture(courseId, lectureId);
    if (!lecture) return res.status(404).json({ error: 'Lecture not found' });

    const notesPath = path.join(config.lectureRoot, courseId, 'lectures', lectureId, 'notes.md');
    const notes = fs.existsSync(notesPath) ? fs.readFileSync(notesPath, 'utf-8') : null;

    res.json({ courseId, lectureId, slides: lecture.slides, notes });
  });

  // Assignment list
  app.get('/courses/:courseId/assignments', (req, res) => {
    const { courseId } = req.params;
    const dir = path.join(config.lectureRoot, courseId, 'assignments');
    if (!fs.existsSync(dir)) return res.json({ assignments: [] });

    const assignments = fs.readdirSync(dir)
      .filter(f => f.endsWith('.md'))
      .sort()
      .map(f => ({ id: f.replace('.md', ''), filename: f }));

    res.json({ assignments });
  });

  // Assignment content
  app.get('/courses/:courseId/assignments/:assignmentId', (req, res) => {
    const { courseId, assignmentId } = req.params;
    const filePath = path.join(config.lectureRoot, courseId, 'assignments', `${assignmentId}.md`);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Assignment not found' });
    res.json({ content: fs.readFileSync(filePath, 'utf-8') });
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      courses: lectureStore.getCourses().length,
      totalSlides: chunks.length,
    });
  });

  // Rescan endpoint
  app.post('/rescan', async (_req, res) => {
    await lectureStore.scan();
    const newChunks = lectureStore.getAllSlideChunks();
    if (newChunks.length > 0 && (config.openaiApiKey || config.azureOpenaiApiKey)) {
      await vectorIndex.buildIndex(newChunks);
    }
    res.json({ courses: lectureStore.getCourses() });
  });

  // ═══════════════════════════════════════════════════════
  // Agent Tool Endpoints — called by Copilot Studio agent
  // ═══════════════════════════════════════════════════════

  /** List all available courses and their lectures */
  app.get('/actions/listCourses', (_req, res) => {
    console.log('[actions] listCourses called');
    res.json({ courses: lectureStore.getCourses() });
  });

  /** Search lecture slides using RAG vector search */
  app.post('/actions/searchSlides', async (req, res) => {
    const { courseId, lectureId, query } = req.body;
    console.log(`[actions] searchSlides: course=${courseId} lecture=${lectureId} query="${query}"`);

    if (!courseId || !lectureId || !query) {
      res.status(400).json({ error: 'Missing courseId, lectureId, or query' });
      return;
    }

    try {
      const citations = await vectorIndex.query(query, courseId, lectureId);
      const slideNumbers = citations.map(c => c.slide);
      const slideContext = vectorIndex.getSlideTexts(courseId, lectureId, slideNumbers);

      res.json({
        citations,
        slideContext,
        courseId,
        lectureId,
      });
    } catch (err: any) {
      console.error('[actions] searchSlides error:', err);
      res.status(500).json({ error: err.message });
    }
  });

  /** Get full slide content for a specific lecture */
  app.post('/actions/getSlides', (req, res) => {
    const { courseId, lectureId } = req.body;
    console.log(`[actions] getSlides: course=${courseId} lecture=${lectureId}`);

    if (!courseId || !lectureId) {
      res.status(400).json({ error: 'Missing courseId or lectureId' });
      return;
    }

    const lecture = lectureStore.getLecture(courseId, lectureId);
    if (!lecture) {
      res.status(404).json({ error: `Lecture ${courseId}/${lectureId} not found` });
      return;
    }

    res.json({
      courseId,
      lectureId,
      slides: lecture.slides,
      slideCount: lecture.slides.length,
    });
  });

  /** Generate quiz questions from lecture slides */
  app.post('/actions/generateQuiz', async (req, res) => {
    const { courseId, lectureId, numQuestions = 3 } = req.body;
    console.log(`[actions] generateQuiz: course=${courseId} lecture=${lectureId} n=${numQuestions}`);

    if (!courseId || !lectureId) {
      res.status(400).json({ error: 'Missing courseId or lectureId' });
      return;
    }

    const lecture = lectureStore.getLecture(courseId, lectureId);
    if (!lecture) {
      res.status(404).json({ error: `Lecture ${courseId}/${lectureId} not found` });
      return;
    }

    // Build slide text for LLM
    const slideText = lecture.slides
      .map(s => `[Slide ${s.slideNumber}]\n${s.text}`)
      .join('\n\n');

    try {
      const { streamLlmResponse } = await import('./services/llm.js');
      let quizText = '';
      await streamLlmResponse({
        mode: 'lecture',
        slideContext: slideText,
        userQuery: `Generate exactly ${numQuestions} multiple-choice quiz questions based on these lecture slides. For each question, provide 4 options (A-D) and indicate the correct answer. Format as JSON array: [{"question":"...","options":["A)...","B)...","C)...","D)..."],"answer":"A"}]`,
        onToken: (token) => { quizText += token; },
      });

      // Try to extract JSON array from the response
      const startIdx = quizText.indexOf('[');
      let parsed = null;
      if (startIdx !== -1) {
        const candidate = quizText.slice(startIdx);
        for (let end = candidate.lastIndexOf(']'); end >= 0; end = candidate.lastIndexOf(']', end - 1)) {
          try { parsed = JSON.parse(candidate.slice(0, end + 1)); break; } catch { /* try shorter */ }
        }
      }
      res.json({ quiz: parsed || quizText, courseId, lectureId });
    } catch (err: any) {
      console.error('[actions] generateQuiz error:', err);
      res.status(500).json({ error: err.message });
    }
  });

  const server = http.createServer(app);

  // WebSocket server
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    console.log('[ws] Client connected');
    new Session(ws, lectureStore, vectorIndex);

    ws.on('close', () => {
      console.log('[ws] Client disconnected');
    });
  });

  server.listen(config.port, () => {
    console.log(`[main] HTTP server on http://localhost:${config.port}`);
    console.log(`[main] WebSocket on ws://localhost:${config.port}/ws`);
    console.log(`[main] Lecture root: ${config.lectureRoot}`);
  });
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
