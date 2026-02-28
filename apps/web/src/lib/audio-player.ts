/**
 * Audio player that queues MP3 chunks and plays them seamlessly.
 * Uses precise AudioContext scheduling to eliminate gaps between chunks.
 * Supports immediate stop (for barge-in).
 */

export class AudioPlayer {
  private audioContext: AudioContext | null = null;
  private queue: ArrayBuffer[] = [];
  private playing = false;
  private currentSources: AudioBufferSourceNode[] = [];
  private stopped = false;
  private nextStartTime = 0;
  private drainRunning = false;
  private onPlaybackComplete: (() => void) | null = null;

  constructor(onPlaybackComplete?: () => void) {
    this.onPlaybackComplete = onPlaybackComplete ?? null;
  }

  /** Set callback to run when all enqueued audio has finished playing */
  setOnPlaybackComplete(cb: (() => void) | null) {
    this.onPlaybackComplete = cb;
  }

  private getContext(): AudioContext {
    if (!this.audioContext) {
      this.audioContext = new AudioContext();
    }
    return this.audioContext;
  }

  /** Enqueue an MP3 chunk for playback */
  async enqueue(mp3Base64: string) {
    if (this.stopped) return;
    if (!mp3Base64) return;

    try {
      const binary = atob(mp3Base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      this.queue.push(bytes.buffer);

      if (!this.drainRunning) {
        this.drainQueue();
      }
    } catch (err) {
      console.error('[audio] Failed to decode chunk:', err);
    }
  }

  /** Immediately stop all playback and clear the queue */
  stop() {
    this.stopped = true;
    this.queue = [];
    for (const source of this.currentSources) {
      try {
        source.stop();
      } catch {}
    }
    this.currentSources = [];
    this.playing = false;
    this.drainRunning = false;
    this.nextStartTime = 0;
  }

  /** Reset so new audio can be played after a stop */
  reset() {
    this.stopped = false;
    this.queue = [];
    this.playing = false;
    this.drainRunning = false;
    this.nextStartTime = 0;
  }

  get isPlaying() {
    return this.playing;
  }

  /**
   * Drain the queue: decode and schedule each chunk at precise times
   * so they play back-to-back with no gaps.
   */
  private async drainQueue() {
    if (this.drainRunning) return;
    this.drainRunning = true;
    this.playing = true;

    const ctx = this.getContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    while (this.queue.length > 0) {
      if (this.stopped) break;

      const chunk = this.queue.shift()!;

      try {
        const audioBuffer = await ctx.decodeAudioData(chunk.slice(0));
        if (this.stopped) break;

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(ctx.destination);

        // Schedule at precise time — no gap between chunks
        const now = ctx.currentTime;
        const startAt = Math.max(this.nextStartTime, now);
        source.start(startAt);
        this.nextStartTime = startAt + audioBuffer.duration;

        this.currentSources.push(source);

        // Clean up finished sources
        source.onended = () => {
          const idx = this.currentSources.indexOf(source);
          if (idx !== -1) this.currentSources.splice(idx, 1);
          if (this.currentSources.length === 0 && this.queue.length === 0) {
            this.playing = false;
            this.onPlaybackComplete?.();
          }
        };
      } catch (err) {
        console.error('[audio] Decode error:', err);
        // Skip bad chunk, continue with next
      }
    }

    this.drainRunning = false;

    // If no sources were played (e.g. all chunks failed decode), signal completion
    if (this.currentSources.length === 0 && this.queue.length === 0) {
      this.playing = false;
      this.onPlaybackComplete?.();
    }

    // If more chunks arrived while we were decoding, drain again
    if (this.queue.length > 0 && !this.stopped) {
      this.drainQueue();
    }
  }

  /** Resume AudioContext (needed after user gesture) */
  async ensureResumed() {
    const ctx = this.getContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }
}
