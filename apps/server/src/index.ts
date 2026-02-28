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

  // Express app (for health check and CORS)
  const app = express();
  app.use((_req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', '*');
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
