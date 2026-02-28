/**
 * Microphone capture using Web Audio API.
 * Captures PCM16 mono audio and sends chunks via callback.
 */

export type AudioChunkCallback = (pcm16Base64: string, sampleRate: number) => void;

const TARGET_SAMPLE_RATE = 16000;

export class MicCapture {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private active = false;

  async start(onChunk: AudioChunkCallback): Promise<void> {
    if (this.active) return;

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: TARGET_SAMPLE_RATE,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      this.audioContext = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });

      // Use ScriptProcessorNode for broader compatibility (AudioWorklet needs HTTPS)
      this.sourceNode = this.audioContext.createMediaStreamSource(this.mediaStream);

      const bufferSize = 4096;
      // eslint-disable-next-line deprecation/deprecation
      const processor = this.audioContext.createScriptProcessor(bufferSize, 1, 1);

      processor.onaudioprocess = (e) => {
        if (!this.active) return;
        const float32 = e.inputBuffer.getChannelData(0);
        const pcm16 = float32ToPcm16(float32);
        const base64 = bufferToBase64(pcm16);
        onChunk(base64, this.audioContext!.sampleRate);
      };

      this.sourceNode.connect(processor);
      processor.connect(this.audioContext.destination);

      this.active = true;
      console.log('[mic] Capture started at', this.audioContext.sampleRate, 'Hz');
    } catch (err) {
      this.cleanup();
      throw err;
    }
  }

  stop() {
    this.active = false;
    this.cleanup();
    console.log('[mic] Capture stopped');
  }

  get isActive() {
    return this.active;
  }

  private cleanup() {
    this.workletNode?.disconnect();
    this.sourceNode?.disconnect();
    this.audioContext?.close().catch(() => {});
    this.mediaStream?.getTracks().forEach(t => t.stop());
    this.audioContext = null;
    this.mediaStream = null;
    this.sourceNode = null;
    this.workletNode = null;
  }
}

function float32ToPcm16(float32: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
