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

function load(): Promise<GGWaveModule> {
  loading ??= import('ggwave').then((mod) => {
    const factory = ((mod as { default?: unknown }).default ?? mod) as GGWaveFactory;
    return factory();
  });
  return loading;
}

export interface Modem {
  readonly sampleRate: number;
  /** Audio samples (mono, float32) for one frame of at most 140 bytes. */
  encode(bytes: Uint8Array, volume?: number): Float32Array;
  /** Feed captured samples; returns a frame's bytes once one has been fully heard. */
  decode(samples: Float32Array): Uint8Array | null;
  free(): void;
}

/** Audible "fast" ggwave protocol (tech.md). Its tones start near 1.9 kHz, far from alert tones. */
export async function createModem(sampleRate = 48000): Promise<Modem> {
  const gg = await load();
  gg.disableLog();
  const parameters = gg.getDefaultParameters();
  parameters.sampleRateInp = sampleRate;
  parameters.sampleRateOut = sampleRate;
  const instance = gg.init(parameters);
  const protocol = gg.ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST;
  return {
    sampleRate,
    encode(bytes, volume = 25) {
      if (bytes.length === 0 || bytes.length > 140) throw new Error('ggwave frames carry 1–140 bytes');
      const raw = gg.encode(instance, bytes, protocol, volume);
      const copy = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength).slice();
      return new Float32Array(copy.buffer, 0, Math.floor(copy.byteLength / 4));
    },
    decode(samples) {
      const bytes = new Int8Array(samples.buffer.slice(samples.byteOffset, samples.byteOffset + samples.byteLength));
      const result = gg.decode(instance, bytes);
      if (!result || result.length === 0) return null;
      return new Uint8Array(result.buffer, result.byteOffset, result.length).slice();
    },
    free() {
      gg.free(instance);
    },
  };
}
