import { config } from '../config.js';

export interface TtsStreamOptions {
  text: string;
  signal?: AbortSignal;
  onAudioChunk: (chunk: Buffer, isLast: boolean) => void;
  /** Called when TTS is skipped (e.g. no key or API error) so client can use browser TTS */
  onFallback?: (text: string) => void;
}

/**
 * Stream TTS from ElevenLabs. Sends audio chunks as they arrive.
 * Returns when complete or aborted.
 */
export async function streamTts(opts: TtsStreamOptions): Promise<void> {
  const { text, signal, onAudioChunk, onFallback } = opts;

  if (!config.elevenlabsApiKey) {
    console.log('[tts] No ElevenLabs key — skipping TTS');
    if (text.trim()) onFallback?.(text);
    onAudioChunk(Buffer.alloc(0), true);
    return;
  }

  if (!text.trim()) {
    onAudioChunk(Buffer.alloc(0), true);
    return;
  }

  const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';

  const doFetch = (voiceId: string) =>
    fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': config.elevenlabsApiKey,
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_turbo_v2_5',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
        output_format: 'mp3_44100_128',
      }),
      signal,
    });

  let response = await doFetch(config.elevenlabsVoiceId);

  // If configured voice not found (404), retry with default voice once
  if (response.status === 404) {
    const errJson = await response.json().catch(() => ({}));
    if (errJson.detail?.code === 'voice_not_found' && config.elevenlabsVoiceId !== DEFAULT_VOICE_ID) {
      console.warn(`[tts] Voice ${config.elevenlabsVoiceId} not found, using default voice`);
      response = await doFetch(DEFAULT_VOICE_ID);
    }
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => 'unknown');
    console.warn(`[tts] ElevenLabs error ${response.status}: ${errText}`);
    // Non-fatal: skip TTS, let client use browser TTS fallback
    onFallback?.(text);
    onAudioChunk(Buffer.alloc(0), true);
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('No response body from ElevenLabs');
  }

  try {
    while (true) {
      if (signal?.aborted) break;
      const { done, value } = await reader.read();
      if (done) {
        onAudioChunk(Buffer.alloc(0), true);
        break;
      }
      if (value) {
        onAudioChunk(Buffer.from(value), false);
      }
    }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      console.log('[tts] Stream aborted');
    } else {
      throw err;
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Non-streaming TTS: generate full audio then send in chunks.
 * Used as a simpler fallback.
 */
export async function generateTtsChunked(opts: TtsStreamOptions): Promise<void> {
  // Just use the streaming version — it handles everything
  return streamTts(opts);
}
