import express from 'express';
import http from 'http';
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
