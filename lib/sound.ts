import { useSyncExternalStore } from 'react';

/**
 * The page's sounds, all synthesised (no files to fetch). Off until the visitor
 * turns them on; every call is a no-op while they are off.
 */
const KEY = 'cl-sound';
const EVENT = 'sound:change';

let on: boolean | null = null;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function enabled(): boolean {
  if (on === null) {
    try {
      on = localStorage.getItem(KEY) === 'on';
    } catch {
      on = false;
    }
  }
  return on;
}

export function setSound(next: boolean): void {
  on = next;
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off');
  } catch {}
  if (next) blip(660);
  else {
    hold('charge', 0);
    hold('engine', 0);
  }
  window.dispatchEvent(new Event(EVENT));
}

export const useSound = () =>
  useSyncExternalStore(
    (callback) => {
      window.addEventListener(EVENT, callback);
      return () => window.removeEventListener(EVENT, callback);
    },
    enabled,
    () => false,
  );

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (!enabled()) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
  }
  // Browsers hold sound back until the visitor has touched the page.
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: master! };
}

let noise: AudioBuffer | null = null;
function noiseSource(a: AudioContext): AudioBufferSourceNode {
  if (!noise) {
    noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = a.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  return source;
}

/** A short tone: a key, a lock, a scan. */
export function blip(frequency = 880, seconds = 0.09, level = 0.25): void {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime;
  const osc = a.ctx.createOscillator();
  const gain = a.ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(frequency, t);
  osc.frequency.exponentialRampToValueAtTime(frequency * 1.35, t + seconds);
  gain.gain.setValueAtTime(level, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(a.out);
  osc.start(t);
  osc.stop(t + seconds);
}

export const keyTick = () => blip(1500 + Math.random() * 500, 0.025, 0.06);

/** Air moving: the folder, a jump. */
export function whoosh(rising = true): void {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime;
  const source = noiseSource(a.ctx);
  const filter = a.ctx.createBiquadFilter();
  const gain = a.ctx.createGain();
  filter.type = 'bandpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(rising ? 260 : 1600, t);
  filter.frequency.exponentialRampToValueAtTime(rising ? 1900 : 240, t + 0.4);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.4, t + 0.12);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  source.connect(filter).connect(gain).connect(a.out);
  source.start(t);
  source.stop(t + 0.6);
}

/** The nova. */
export function boom(): void {
  const a = audio();
  if (!a) return;
  const t = a.ctx.currentTime;
  const osc = a.ctx.createOscillator();
  const low = a.ctx.createGain();
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(28, t + 1.3);
  low.gain.setValueAtTime(1, t);
  low.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
  osc.connect(low).connect(a.out);
  osc.start(t);
  osc.stop(t + 1.9);
  const source = noiseSource(a.ctx);
  const filter = a.ctx.createBiquadFilter();
  const gain = a.ctx.createGain();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(5200, t);
  filter.frequency.exponentialRampToValueAtTime(90, t + 2);
  gain.gain.setValueAtTime(0.7, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
  source.connect(filter).connect(gain).connect(a.out);
  source.start(t);
  source.stop(t + 2.4);
}

/* ── Sounds that last as long as something does ───────────────────────────── */

type Held = 'charge' | 'engine';
const voices: Partial<Record<Held, { osc: OscillatorNode; sub: OscillatorNode; gain: GainNode }>> = {};

/** Sets how strong a lasting sound is, 0..1; 0 stops it. Called every frame. */
export function hold(kind: Held, level: number): void {
  const voice = voices[kind];
  if (level <= 0.01) {
    if (!voice || !ctx) return;
    const t = ctx.currentTime;
    voice.gain.gain.setTargetAtTime(0, t, 0.06);
    voice.osc.stop(t + 0.4);
    voice.sub.stop(t + 0.4);
    delete voices[kind];
    return;
  }
  const a = audio();
  if (!a) return;
  const base = kind === 'charge' ? 70 + level * level * 420 : 46 + level * 74;
  const loud = kind === 'charge' ? 0.05 + level * 0.3 : 0.05 + level * 0.16;
  const t = a.ctx.currentTime;
  if (voice) {
    voice.osc.frequency.setTargetAtTime(base, t, 0.05);
    voice.sub.frequency.setTargetAtTime(base * 1.505, t, 0.05);
    voice.gain.gain.setTargetAtTime(loud, t, 0.05);
    return;
  }
  const osc = a.ctx.createOscillator();
  const sub = a.ctx.createOscillator();
  const filter = a.ctx.createBiquadFilter();
  const gain = a.ctx.createGain();
  osc.type = 'sawtooth';
  sub.type = 'triangle';
  filter.type = 'lowpass';
  filter.frequency.value = kind === 'charge' ? 1400 : 420;
  gain.gain.value = 0;
  osc.connect(filter);
  sub.connect(filter);
  filter.connect(gain).connect(a.out);
  osc.start(t);
  sub.start(t);
  voices[kind] = { osc, sub, gain };
}
