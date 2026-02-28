import { config } from '../config.js';

export interface SttCallbacks {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (err: Error) => void;
}

/**
 * Base interface for STT providers.
 * Accepts PCM16 audio chunks, emits partial/final transcripts.
 */
export interface SttProvider {
  /** Send a PCM16 audio chunk */
  sendAudio(pcm16: Buffer): void;
  /** Signal end of audio / close connection */
  close(): void;
  /** Discard buffered audio without transcribing (e.g. when tutor starts speaking to avoid echo) */
  flush?: () => void;
  /** Whether this provider supports streaming */
  readonly isStreaming: boolean;
}

// ── Deepgram Streaming STT ──

class DeepgramStt implements SttProvider {
  readonly isStreaming = true;
  private ws: import('ws').WebSocket | null = null;
  private ready = false;
  private queue: Buffer[] = [];

  constructor(private callbacks: SttCallbacks, private sampleRate: number) {
    this.connect();
  }

  private async connect() {
    const { default: WebSocket } = await import('ws');
    const url = `wss://api.deepgram.com/v1/listen?encoding=linear16&sample_rate=${this.sampleRate}&channels=1&punctuate=true&interim_results=true&endpointing=300`;

    this.ws = new WebSocket(url, {
      headers: { Authorization: `Token ${config.deepgramApiKey}` },
    });

    this.ws.on('open', () => {
      this.ready = true;
      // Flush queued audio
      for (const chunk of this.queue) {
        this.ws!.send(chunk);
      }
      this.queue = [];
    });

    this.ws.on('message', (data: Buffer | string) => {
      try {
        const msg = JSON.parse(data.toString());
        const transcript = msg.channel?.alternatives?.[0]?.transcript || '';
        if (!transcript) return;

        if (msg.is_final) {
          this.callbacks.onFinal(transcript);
        } else {
          this.callbacks.onPartial(transcript);
        }
      } catch (err) {
        // Ignore parse errors
      }
    });

    this.ws.on('error', (err: Error) => {
      console.error('[stt:deepgram] WebSocket error:', err.message);
      this.callbacks.onError(err);
    });

    this.ws.on('close', () => {
      this.ready = false;
    });
  }

  sendAudio(pcm16: Buffer): void {
    if (this.ready && this.ws?.readyState === 1) {
      this.ws.send(pcm16);
    } else {
      this.queue.push(pcm16);
    }
  }

  close(): void {
    if (this.ws) {
      try {
        // Send close message per Deepgram protocol
        this.ws.send(JSON.stringify({ type: 'CloseStream' }));
      } catch {}
      setTimeout(() => {
        try { this.ws?.close(); } catch {}
      }, 500);
    }
  }
}

// ── Azure Speech STT (REST API, segmented) ──
// Accumulates audio in segments. Every ~3s, sends the segment to Azure Speech
// REST API for recognition, then clears the buffer and starts fresh.

class AzureSpeechStt implements SttProvider {
  readonly isStreaming = true;
  private audioBuffers: Buffer[] = [];
  private totalBytes = 0;
  private closed = false;
  private checkTimer: ReturnType<typeof setInterval> | null = null;
  private pendingTranscription = false;
  private readonly BYTES_PER_SECOND: number;

  // Silence detection
  private lastSpeechTime = 0;    // timestamp of last chunk with speech
  private hasSpeech = false;     // whether we've seen speech in current segment
  private readonly SILENCE_THRESHOLD = 500;   // RMS below this = silence
  private readonly SILENCE_DURATION_MS = 1500; // 1.5s of silence = end of utterance

  constructor(private callbacks: SttCallbacks, private sampleRate: number) {
    this.BYTES_PER_SECOND = this.sampleRate * 2; // 16-bit mono
    console.log('[stt:azure] Initialized, sample rate:', sampleRate);

    // Check every 300ms if user has stopped speaking
    this.checkTimer = setInterval(() => {
      if (this.pendingTranscription || this.totalBytes === 0) return;

      const now = Date.now();
      const silenceMs = now - this.lastSpeechTime;

      // Transcribe when: we have speech followed by enough silence
      if (this.hasSpeech && silenceMs >= this.SILENCE_DURATION_MS) {
        console.log(`[stt:azure] Silence detected (${silenceMs}ms), transcribing ${this.totalBytes} bytes...`);
        this.transcribeAndClear();
      }
    }, 300);
  }

  sendAudio(pcm16: Buffer): void {
    if (this.closed) return;
    this.audioBuffers.push(pcm16);
    this.totalBytes += pcm16.length;

    // Calculate RMS energy to detect speech vs silence
    const rms = this.calculateRms(pcm16);
    if (rms > this.SILENCE_THRESHOLD) {
      this.lastSpeechTime = Date.now();
      if (!this.hasSpeech) {
        this.hasSpeech = true;
        this.callbacks.onPartial('...');
      }
    }
  }

  /** Discard buffered audio so we don't transcribe tutor's own voice (echo) */
  flush(): void {
    if (this.pendingTranscription) return;
    this.audioBuffers = [];
    this.totalBytes = 0;
    this.hasSpeech = false;
    this.lastSpeechTime = 0;
  }

  private calculateRms(pcm16: Buffer): number {
    let sum = 0;
    const samples = pcm16.length / 2;
    for (let i = 0; i < pcm16.length; i += 2) {
      const sample = pcm16.readInt16LE(i);
      sum += sample * sample;
    }
    return Math.sqrt(sum / samples);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    console.log(`[stt:azure] Closing with ${this.totalBytes} bytes buffered`);
    if (this.checkTimer) {
      clearInterval(this.checkTimer);
      this.checkTimer = null;
    }
    if (this.totalBytes > 0) {
      this.transcribeAndClear(true);
    }
  }

  private async transcribeAndClear(_isFinal = false) {
    if (this.audioBuffers.length === 0) return;
    this.pendingTranscription = true;

    // Take current buffers and reset
    const combined = Buffer.concat(this.audioBuffers);
    this.audioBuffers = [];
    this.totalBytes = 0;
    this.hasSpeech = false;

    const durationSec = (combined.length / this.BYTES_PER_SECOND).toFixed(1);
    console.log(`[stt:azure] Sending ${combined.length} bytes (${durationSec}s) to Azure...`);

    const wav = createWavBuffer(combined, this.sampleRate);

    try {
      const url = `https://${config.azureSpeechRegion}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': config.azureSpeechKey,
          'Content-Type': `audio/wav; codecs=audio/pcm; samplerate=${this.sampleRate}`,
          'Accept': 'application/json',
        },
        body: wav as unknown as BodyInit,
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error(`[stt:azure] API error ${response.status}: ${errText}`);
        this.callbacks.onError(new Error(`Azure Speech API ${response.status}: ${errText}`));
        return;
      }

      const result = await response.json() as any;
      console.log('[stt:azure] Recognition status:', result.RecognitionStatus);

      if (result.RecognitionStatus === 'Success') {
        const text = result.NBest?.[0]?.Display || result.DisplayText || '';
        console.log('[stt:azure] Recognized:', text);
        if (text) {
          // Always emit as final so it triggers the query pipeline
          this.callbacks.onFinal(text);
        }
      } else if (result.RecognitionStatus === 'NoMatch') {
        console.log('[stt:azure] No speech detected in segment');
      } else if (result.RecognitionStatus === 'InitialSilenceTimeout') {
        console.log('[stt:azure] Silence timeout');
      } else {
        console.warn('[stt:azure] Unexpected status:', result.RecognitionStatus);
      }
    } catch (err: any) {
      console.error('[stt:azure] Transcription failed:', err.message);
      this.callbacks.onError(err);
    } finally {
      this.pendingTranscription = false;
    }
  }
}

/** Create a WAV file buffer from raw PCM16 data */
function createWavBuffer(pcm16: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  const dataSize = pcm16.length;
  const fileSize = 36 + dataSize;

  header.write('RIFF', 0);
  header.writeUInt32LE(fileSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);       // PCM chunk size
  header.writeUInt16LE(1, 20);        // PCM format
  header.writeUInt16LE(1, 22);        // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // byte rate
  header.writeUInt16LE(2, 32);        // block align
  header.writeUInt16LE(16, 34);       // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcm16]);
}

// ── Factory ──

export function createSttProvider(callbacks: SttCallbacks, sampleRate = 16000): SttProvider {
  if (config.sttProvider === 'deepgram' && config.deepgramApiKey) {
    console.log('[stt] Using Deepgram streaming STT');
    return new DeepgramStt(callbacks, sampleRate);
  }

  if (config.sttProvider === 'azure' && config.azureSpeechKey) {
    console.log('[stt] Using Azure Speech STT');
    return new AzureSpeechStt(callbacks, sampleRate);
  }

  console.warn('[stt] No STT provider configured — voice input disabled. Use typed input instead.');
  // Return a no-op provider that just discards audio
  return {
    isStreaming: false,
    sendAudio() {},
    close() {},
  };
}
