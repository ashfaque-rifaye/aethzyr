// ggwave modem: bytes to audio samples and back. The WASM module loads lazily, so it stays out
// of the first page load. No DOM here: the UI feeds it microphone samples and plays its output.

interface GGWaveParameters {
  sampleRateInp: number;
  sampleRateOut: number;
  sampleRate: number;
  samplesPerFrame: number;
  payloadLength: number;
}

interface GGWaveModule {
  getDefaultParameters(): GGWaveParameters;
  init(parameters: GGWaveParameters): number;
  free(instance: number): void;
  encode(instance: number, data: Uint8Array, protocol: unknown, volume: number): Int8Array;
  decode(instance: number, data: Int8Array): Int8Array;
  disableLog(): void;
  ProtocolId: Record<string, unknown>;
}

type GGWaveFactory = () => Promise<GGWaveModule>;

let loading: Promise<GGWaveModule> | null = null;

/** ggwave's error correction mis-corrects about 5% of frames under 16 bytes, so we never send them. */
export const MIN_FRAME_BYTES = 16;
export const MAX_FRAME_BYTES = 140;

export type GGWave = GGWaveModule;

export function loadGGWave(): Promise<GGWaveModule> {
  return load();
}

function load(): Promise<GGWaveModule> {
  loading ??= import('ggwave').then((mod) => {
    const factory = ((mod as { default?: unknown }).default ?? mod) as GGWaveFactory;
    return factory();
  });
  return loading;
}

/**
 * ggwave only reports a message after it has heard about a second of audio past the end marker.
 * Decoding an exact waveform in one call can therefore return nothing, and a reused decoder then
 * emits the message during the next one. So every transmission carries silence before and after
 * it, and decoding always runs in microphone-sized chunks.
 */
export const LEAD_IN_SECONDS = 0.25;
export const TAIL_SECONDS = 1.5;
export const CHUNK_SAMPLES = 1024;

export interface Modem {
  readonly sampleRate: number;
  /** Audio samples (mono, float32) for one frame of at most 140 bytes, with lead-in and tail silence. */
  encode(bytes: Uint8Array, volume?: number): Float32Array;
  /** Feed one chunk of live audio (about 1,024 samples); returns a frame's bytes once one has been fully heard. */
  decode(chunk: Float32Array): Uint8Array | null;
  /** Decode a whole recording, chunk by chunk, as a microphone would deliver it. */
  decodeAll(samples: Float32Array): Uint8Array[];
  free(): void;
}

/** Audible "fast" ggwave protocol (tech.md). Its tones start near 1.9 kHz, far from alert tones. */
export async function createModem(sampleRate = 48000): Promise<Modem> {
  return modemFrom(await load(), sampleRate);
}

/** A new modem instance from an already loaded module (synchronous, for swapping decoders). */
export function modemFrom(gg: GGWaveModule, sampleRate = 48000): Modem {
  gg.disableLog();
  const parameters = gg.getDefaultParameters();
  parameters.sampleRateInp = sampleRate;
  parameters.sampleRateOut = sampleRate;
  const instance = gg.init(parameters);
  const protocol = gg.ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST;
  const decode = (chunk: Float32Array): Uint8Array | null => {
    const bytes = new Int8Array(chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength));
    const result = gg.decode(instance, bytes);
    if (!result || result.length === 0) return null;
    return new Uint8Array(result.buffer, result.byteOffset, result.length).slice();
  };
  return {
    sampleRate,
    encode(bytes, volume = 25) {
      if (bytes.length < MIN_FRAME_BYTES || bytes.length > MAX_FRAME_BYTES) {
        throw new Error(`Sound frames carry ${MIN_FRAME_BYTES}–${MAX_FRAME_BYTES} bytes (got ${bytes.length})`);
      }
      const raw = gg.encode(instance, bytes, protocol, volume);
      const copy = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength).slice();
      const wave = new Float32Array(copy.buffer, 0, Math.floor(copy.byteLength / 4));
      const lead = Math.round(sampleRate * LEAD_IN_SECONDS);
      const out = new Float32Array(lead + wave.length + Math.round(sampleRate * TAIL_SECONDS));
      out.set(wave, lead);
      return out;
    },
    decode,
    decodeAll(samples) {
      const heard: Uint8Array[] = [];
      for (let i = 0; i < samples.length; i += CHUNK_SAMPLES) {
        const out = decode(samples.slice(i, i + CHUNK_SAMPLES));
        if (out) heard.push(out);
      }
      return heard;
    },
    free() {
      gg.free(instance);
    },
  };
}
