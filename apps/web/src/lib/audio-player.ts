/**
 * Audio player that queues MP3 chunks and plays them sequentially.
 * Supports immediate stop (for barge-in).
 */

export class AudioPlayer {
  private audioContext: AudioContext | null = null;
  private queue: ArrayBuffer[] = [];
  private playing = false;
  private currentSource: AudioBufferSourceNode | null = null;
  private stopped = false;

  constructor() {}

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

      if (!this.playing) {
        this.playNext();
      }
    } catch (err) {
      console.error('[audio] Failed to decode chunk:', err);
    }
  }

  /** Immediately stop all playback and clear the queue */
  stop() {
    this.stopped = true;
    this.queue = [];
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch {}
      this.currentSource = null;
    }
    this.playing = false;
  }

  /** Reset so new audio can be played after a stop */
  reset() {
    this.stopped = false;
    this.queue = [];
    this.playing = false;
  }

  get isPlaying() {
    return this.playing;
  }

  private async playNext() {
    if (this.stopped) {
      this.playing = false;
      return;
    }

    if (this.queue.length === 0) {
      this.playing = false;
      return;
    }

    this.playing = true;
    const chunk = this.queue.shift()!;

    try {
      const ctx = this.getContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const audioBuffer = await ctx.decodeAudioData(chunk.slice(0)); // slice to avoid detached buffer
      if (this.stopped) {
        this.playing = false;
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      this.currentSource = source;

      return new Promise<void>((resolve) => {
        source.onended = () => {
          this.currentSource = null;
          resolve();
          // Play next chunk
          this.playNext();
        };
        source.start(0);
      });
    } catch (err) {
      console.error('[audio] Playback error:', err);
      this.playing = false;
      // Try next chunk
      this.playNext();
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
