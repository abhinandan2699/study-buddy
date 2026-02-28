# StudyBuddy — Clemson Lecture-Aware Voice Tutor

A real-time voice tutor that answers questions about your lecture content using RAG (Retrieval-Augmented Generation), streaming STT, LLM, and TTS with full barge-in/interrupt support.

## Quick Start

### Prerequisites

- **Node.js** 18+ (recommend 20+)
- **npm** 9+
- API keys (see below)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and add your API keys:

| Key | Required? | Notes |
|-----|-----------|-------|
| `OPENAI_API_KEY` | Yes (if using OpenAI) | For embeddings + LLM |
| `DEEPGRAM_API_KEY` | Recommended | Streaming speech-to-text |
| `ELEVENLABS_API_KEY` | Optional | Voice output; text-only without it |
| `ELEVENLABS_VOICE_ID` | Optional | Defaults to a built-in voice |

### 3. Build shared types

```bash
npm run build:shared
```

### 4. Start the app

```bash
npm run dev
```

This starts:
- **Backend** at `http://localhost:3001` (WebSocket at `ws://localhost:3001/ws`)
- **Frontend** at `http://localhost:3000`

### 5. Use it

1. Open `http://localhost:3000`
2. Select a course and lecture from the dropdown
3. Click **Start Tutor**
4. Click the mic button or type a question
5. The tutor answers using voice + text with slide citations
6. **Interrupt anytime** by clicking the stop button or speaking

## Lecture Directory Structure

Place your lectures under the `lectures/` directory (or set `LECTURE_ROOT` in `.env`):

```
lectures/
  CPSC2120/
    Lecture01/
      slides.txt    # or slides.pdf
    Lecture02/
      slides.pdf
  STAT3090/
    Lecture01/
      slides.txt
```

### Text file format

Use `--- slide N ---` markers:

```
--- slide 1 ---
Title and content of slide 1...

--- slide 2 ---
Content of slide 2...
```

### PDF files

Each page is treated as one slide. Text is extracted automatically (best-effort).

## Architecture

```
studybuddy/
├── apps/
│   ├── server/          # Node.js + Express + WebSocket backend
│   │   └── src/
│   │       ├── index.ts          # Entry point
│   │       ├── config.ts         # Environment config
│   │       ├── session.ts        # WebSocket session handler
│   │       └── services/
│   │           ├── lectureStore.ts  # Scans & parses lectures
│   │           ├── embeddings.ts    # OpenAI embeddings
│   │           ├── vectorIndex.ts   # In-memory vector search
│   │           ├── llm.ts           # Streaming LLM
│   │           ├── tts.ts           # ElevenLabs TTS
│   │           └── stt.ts           # Deepgram/Whisper STT
│   └── web/             # Next.js frontend
│       └── src/
│           ├── app/page.tsx        # Main UI
│           └── lib/
│               ├── ws-client.ts    # WebSocket client
│               ├── mic-capture.ts  # Mic → PCM16
│               └── audio-player.ts # Audio queue + playback
├── packages/
│   └── shared/          # Shared TypeScript types
├── lectures/            # Sample lecture content
├── .env.example
└── README.md
```

## Realtime Protocol

WebSocket messages use JSON. See `packages/shared/src/index.ts` for full type definitions.

**Client → Server:**
- `session.start` — begin tutoring session for a course/lecture
- `audio.chunk` — streaming mic audio (PCM16 base64)
- `user.text` — typed question
- `interrupt` — cancel current response
- `session.stop` — end session

**Server → Client:**
- `session.ready` — available courses/lectures
- `stt.partial` / `stt.final` — speech transcription
- `rag.citations` — retrieved slide references
- `llm.token` — streaming LLM tokens
- `tts.audio` — audio chunks (MP3 base64)
- `tutor.state` — listening / thinking / speaking
- `error` — error message

## Troubleshooting

### "Microphone not working"
- Ensure you're on `localhost` (or HTTPS) — browsers require secure contexts for mic access
- Check browser permissions: click the lock icon in the address bar
- Try Chrome or Edge (best WebAudio support)

### "No courses found"
- Check that `LECTURE_ROOT` in `.env` points to a directory with the correct structure
- Click "Rescan Lectures" in the UI
- Check server logs for scan output

### "No voice output"
- Set `ELEVENLABS_API_KEY` in `.env`
- Without it, the tutor works in text-only mode

### "WebSocket connection failed"
- Make sure the server is running on port 3001
- Check for firewall/proxy issues
- Look at browser console for connection errors

### "Embeddings failed"
- Verify `OPENAI_API_KEY` is set and valid
- Check server logs for API errors
- The app caches embeddings in `.cache/embeddings.json` for faster restarts

## Tech Stack

- **Frontend:** Next.js 14, React 18, Web Audio API
- **Backend:** Node.js, Express, ws (WebSocket)
- **STT:** Deepgram (streaming) or Whisper (fallback)
- **LLM:** OpenAI GPT-4o-mini (or Azure OpenAI)
- **TTS:** ElevenLabs
- **RAG:** In-memory vector search with OpenAI embeddings
