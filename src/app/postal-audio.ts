export type PostalCue = "paper" | "open" | "seal" | "type" | "send" | "receive" | "bell" | "reveal";
export type PostalAudioPreference = Readonly<{ enabled: boolean; volume: number }>;

export const POSTAL_AUDIO_KEY = "santa:postal-audio:v1";
export const DEFAULT_POSTAL_AUDIO: PostalAudioPreference = { enabled: false, volume: 0.32 };

export function readPostalAudioPreference(raw: string | null): PostalAudioPreference {
  if (!raw) return DEFAULT_POSTAL_AUDIO;
  try {
    const data: unknown = JSON.parse(raw);
    if (data === null || typeof data !== "object") return DEFAULT_POSTAL_AUDIO;
    const { enabled, volume } = data as Partial<PostalAudioPreference>;
    return {
      enabled: enabled === true,
      volume: typeof volume === "number" && Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : DEFAULT_POSTAL_AUDIO.volume,
    };
  } catch {
    return DEFAULT_POSTAL_AUDIO;
  }
}

type Voice = { source: AudioScheduledSourceNode; nodes: AudioNode[] };
type Engine = { context: AudioContext; bus: GainNode; paper?: AudioBuffer; voices: Set<Voice> };
const voiceLimit = 14;
const gainLimit = 0.3;
const minimumDelay: Record<PostalCue, number> = {
  paper: 140, open: 190, seal: 300, type: 80, send: 400, receive: 1100, bell: 350, reveal: 1600,
};
let preferred = DEFAULT_POSTAL_AUDIO;
let engine: Engine | undefined;
let resume: Promise<boolean> | undefined;
let lastTime = -Infinity;
const lastCue = new Map<PostalCue, number>();

export function isPostalCue(value: unknown): value is PostalCue {
  return typeof value === "string" && Object.hasOwn(minimumDelay, value);
}

function release(current: Engine, voice: Voice) {
  current.voices.delete(voice);
  for (const node of voice.nodes) node.disconnect();
}

export function silencePostalSound() {
  const current = engine;
  if (!current) return;
  const now = current.context.currentTime;
  current.bus.gain.cancelScheduledValues(now);
  current.bus.gain.setValueAtTime(0, now);
  for (const voice of current.voices) {
    voice.source.onended = null;
    try { voice.source.stop(); } catch { /* It may have stopped just before suspension. */ }
    release(current, voice);
  }
  lastCue.clear();
  lastTime = -Infinity;
  if (current.context.state === "running") void current.context.suspend().catch(() => undefined);
}

export function setPostalAudioPreference(next: PostalAudioPreference) {
  preferred = next;
  if (!next.enabled || next.volume === 0) {
    silencePostalSound();
  } else if (engine?.context.state === "running") {
    engine.bus.gain.setTargetAtTime(next.volume * gainLimit, engine.context.currentTime, 0.02);
  }
}

export function hasPostalAudio() {
  return typeof window !== "undefined" &&
    typeof (window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) === "function";
}

function audible() {
  return preferred.enabled && preferred.volume > 0 && typeof document !== "undefined" &&
    document.visibilityState === "visible" && document.hasFocus();
}

/** Call only in response to a trusted gesture; never constructs audio on mount. */
export function activatePostalSound(): Promise<boolean> {
  if (!audible() || !hasPostalAudio()) return Promise.resolve(false);
  if (resume) return resume;
  try {
    if (!engine || engine.context.state === "closed") {
      const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!;
      const context = new Audio({ latencyHint: "interactive" });
      const bus = context.createGain();
      bus.gain.value = 0;
      bus.connect(context.destination);
      engine = { context, bus, voices: new Set() };
    }
    const current = engine;
    const allow = () => {
      if (!audible() || current.context.state !== "running") {
        silencePostalSound();
        return false;
      }
      const now = current.context.currentTime;
      current.bus.gain.cancelScheduledValues(now);
      current.bus.gain.setValueAtTime(preferred.volume * gainLimit, now);
      return true;
    };
    if (current.context.state === "running") return Promise.resolve(allow());
    resume = current.context.resume().then(allow, () => false).finally(() => { resume = undefined; });
    return resume;
  } catch {
    return Promise.resolve(false);
  }
}

function noiseBuffer(current: Engine) {
  if (current.paper) return current.paper;
  const rate = current.context.sampleRate;
  const buffer = current.context.createBuffer(1, Math.floor(rate * .28), rate);
  const data = buffer.getChannelData(0);
  let random = 0x12db73bc;
  for (let i = 0; i < data.length; i++) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    data[i] = random / 0x80000000 - 1;
  }
  current.paper = buffer;
  return buffer;
}

function play(current: Engine, source: AudioScheduledSourceNode, via: AudioNode[], start: number, duration: number, level: number) {
  if (current.voices.size >= voiceLimit) return;
  const envelope = current.context.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(level, start + Math.min(.018, duration / 3));
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  const nodes = [source, ...via, envelope];
  nodes.forEach((node, index) => node.connect(nodes[index + 1] ?? current.bus));
  const voice = { source, nodes };
  current.voices.add(voice);
  source.onended = () => release(current, voice);
  try {
    source.start(start);
    source.stop(start + duration + .01);
  } catch {
    release(current, voice);
  }
}

function paper(current: Engine, at: number, duration: number, center: number, level: number, shift = 0) {
  if (current.voices.size >= voiceLimit) return;
  const source = current.context.createBufferSource();
  source.buffer = noiseBuffer(current);
  const band = current.context.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = .8;
  band.frequency.setValueAtTime(center, at);
  if (shift) band.frequency.exponentialRampToValueAtTime(center + shift, at + duration);
  play(current, source, [band], at, duration, level);
}

function tone(current: Engine, at: number, duration: number, frequency: number, level: number, end = frequency, triangle = false) {
  if (current.voices.size >= voiceLimit) return;
  const source = current.context.createOscillator();
  source.type = triangle ? "triangle" : "sine";
  source.frequency.setValueAtTime(frequency, at);
  if (end !== frequency) source.frequency.exponentialRampToValueAtTime(end, at + duration);
  play(current, source, [], at, duration, level);
}

function bell(current: Engine, at: number, frequency: number, level: number) {
  tone(current, at, .31, frequency, level);
  tone(current, at, .13, frequency * 2.31, level * .25);
}

/** Short local cues only. No auto-resume, queue, media requests, or page-load audio. */
export function postalCue(cue: PostalCue) {
  const current = engine;
  if (!current || current.context.state !== "running" || !audible() || current.voices.size >= voiceLimit) return;
  const wall = performance.now();
  if (wall - lastTime < 42 || wall - (lastCue.get(cue) ?? -Infinity) < minimumDelay[cue]) return;
  lastTime = wall;
  lastCue.set(cue, wall);
  const at = current.context.currentTime + .005;
  try {
    switch (cue) {
      case "paper": paper(current, at, .19, 2300, .19, -1100); break;
      case "open":
        paper(current, at, .16, 1700, .16, 760);
        paper(current, at + .082, .21, 2900, .14, -1100);
        break;
      case "seal":
        tone(current, at, .085, 160, .16, 72, true);
        paper(current, at + .008, .09, 2900, .23, -1150);
        break;
      case "type":
        paper(current, at, .043, 3500, .19, -1200);
        tone(current, at + .021, .04, 214, .065, 150);
        break;
      case "send":
        paper(current, at, .24, 2300, .18, -1750);
        tone(current, at + .08, .18, 315, .095, 645);
        break;
      case "receive":
        paper(current, at, .09, 1200, .14, 450);
        bell(current, at + .045, 784, .12);
        break;
      case "bell": bell(current, at, 659.25, .15); break;
      case "reveal": [523.25, 659.25, 783.99, 1046.5].forEach((note, i) =>
        bell(current, at + i * .088, note, .15 - i * .016));
    }
  } catch { /* Sound is decoration; never interrupt the interaction. */ }
}
