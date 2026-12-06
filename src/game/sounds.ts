// Sound system: Web Audio synth SFX + ElevenLabs sample loops/SFX.
import cozy from '@/assets/music/cozy.mp3.asset.json';
import rainy from '@/assets/music/rainy.mp3.asset.json';
import night from '@/assets/music/night.mp3.asset.json';
import upbeat from '@/assets/music/upbeat.mp3.asset.json';
import morning from '@/assets/music/morning.mp3.asset.json';
import dj from '@/assets/music/dj.mp3.asset.json';
import sunset from '@/assets/music/sunset.mp3.asset.json';
import coffee from '@/assets/music/coffee.mp3.asset.json';
import bombSfx from '@/assets/sfx/bomb.mp3.asset.json';
import fuseSfx from '@/assets/sfx/fuse.mp3.asset.json';

export type SoundType =
  | 'sizzle' | 'splash' | 'crumble' | 'dissolve' | 'grow' | 'float' | 'thud'
  | 'lineClear' | 'combo' | 'gameOver' | 'drop' | 'select' | 'highScore' | 'bomb' | 'fuse';

export type LoFiMusicType = 'cozy' | 'rainy' | 'night' | 'upbeat' | 'morning' | 'dj' | 'sunset' | 'coffee';

interface LoFiPreset { id: LoFiMusicType; label: string; description: string; url: string }

export const LOFI_MUSIC_PRESETS: LoFiPreset[] = [
  { id: 'cozy', label: 'Cozy Study', description: 'Warm pads, soft bass, relaxed beat', url: cozy.url },
  { id: 'rainy', label: 'Rainy Window', description: 'Softer beat, misty chords, more vinyl rain', url: rainy.url },
  { id: 'night', label: 'Night Drive', description: 'Darker bass, wider pads, late-night pulse', url: night.url },
  { id: 'upbeat', label: 'Upbeat Study', description: 'Brighter chords, tighter groove, more movement', url: upbeat.url },
  { id: 'morning', label: 'Morning Sunshine', description: 'Bright Rhodes, jazzy guitar, optimistic boom-bap', url: morning.url },
  { id: 'dj', label: 'Night DJ', description: 'Deep house pulse, neon after-hours groove', url: dj.url },
  { id: 'sunset', label: 'Sunset Drive', description: 'Warm synthwave pads, golden-hour nostalgia', url: sunset.url },
  { id: 'coffee', label: 'Coffee Shop Jazz', description: 'Brushed drums, upright bass, mellow saxophone', url: coffee.url },
];
const trackUrl = (m: LoFiMusicType) => (LOFI_MUSIC_PRESETS.find((p) => p.id === m) ?? LOFI_MUSIC_PRESETS[0]).url;

// ---------- Synth SFX ----------
let audioContext: AudioContext | null = null;
function ctx(): AudioContext {
  audioContext ??= new (window.AudioContext || (window as any).webkitAudioContext)();
  if (audioContext.state === 'suspended') audioContext.resume();
  return audioContext;
}

function tone(freq: number, type: OscillatorType, dur: number, vol = 0.3, attack = 0.01, decay = 0.1) {
  const c = ctx(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
  o.type = type; o.frequency.value = freq;
  o.connect(g); g.connect(c.destination);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.linearRampToValueAtTime(vol * 0.7, t + attack + decay);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.start(t); o.stop(t + dur);
}

/** Exponential pitch sweep with a gain envelope of [time, value, 'lin'|'exp'] points. */
function sweep(from: number, to: number, sweepDur: number, stopAt: number, env: [number, number, 'lin' | 'exp'][]) {
  const c = ctx(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
  o.type = 'sine'; o.connect(g); g.connect(c.destination);
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + sweepDur);
  env.forEach(([at, v, k], i) =>
    i === 0 ? g.gain.setValueAtTime(v, t + at)
    : k === 'lin' ? g.gain.linearRampToValueAtTime(v, t + at) : g.gain.exponentialRampToValueAtTime(v, t + at));
  o.start(t); o.stop(t + stopAt);
}

function noise(dur: number, vol = 0.2) {
  const c = ctx(), buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 2000;
  src.connect(f); f.connect(g); g.connect(c.destination);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.start(t); src.stop(t + dur);
}

const later = (ms: number, fn: () => void) => setTimeout(fn, ms);

// Sample SFX pools so rapid triggers don't cut each other off.
function pool(url: string) {
  const els: HTMLAudioElement[] = [];
  if (typeof window !== 'undefined') for (let i = 0; i < 3; i++) {
    try { const a = new Audio(url); a.preload = 'auto'; a.crossOrigin = 'anonymous'; els.push(a); } catch {}
  }
  let idx = 0;
  return (volume: number) => {
    if (!els.length) return;
    const a = els[idx]; idx = (idx + 1) % els.length;
    try { a.currentTime = 0; a.volume = volume; void a.play(); } catch {}
  };
}
const bombPlayer = pool(bombSfx.url);
const fusePlayer = pool(fuseSfx.url);

const SFX: Record<SoundType, () => void> = {
  drop: () => { tone(150, 'sine', 0.15, 0.4, 0.005, 0.05); tone(80, 'sine', 0.2, 0.3, 0.01, 0.1); },
  lineClear: () => {
    sweep(400, 1200, 0.2, 0.4, [[0, 0.3, 'lin'], [0.1, 0.4, 'lin'], [0.4, 0.001, 'exp']]);
    later(100, () => { tone(800, 'sine', 0.1, 0.2, 0.01, 0.05); tone(1000, 'sine', 0.1, 0.15, 0.01, 0.05); });
  },
  combo: () => [523, 659, 784, 1047].forEach((f, i) => later(i * 60, () => {
    tone(f, 'sine', 0.2, 0.35, 0.01, 0.08); tone(f * 2, 'sine', 0.15, 0.15, 0.01, 0.05);
  })),
  sizzle: () => { noise(0.3, 0.15); tone(200, 'sawtooth', 0.2, 0.1, 0.01, 0.1); },
  splash: () => { noise(0.25, 0.2); sweep(600, 100, 0.2, 0.25, [[0, 0.2, 'lin'], [0.2, 0.001, 'exp']]); },
  dissolve: () => {
    for (let i = 0; i < 4; i++) later(i * 50, () => tone(200 + Math.random() * 300, 'sine', 0.08, 0.15, 0.01, 0.03));
    noise(0.3, 0.1);
  },
  grow: () => sweep(200, 400, 0.3, 0.35, [[0, 0.15, 'lin'], [0.15, 0.25, 'lin'], [0.35, 0.001, 'exp']]),
  float: () => { tone(800, 'sine', 0.3, 0.15, 0.05, 0.1); tone(1200, 'sine', 0.25, 0.1, 0.08, 0.1); },
  crumble: () => { noise(0.2, 0.2); tone(100, 'sine', 0.15, 0.2, 0.01, 0.05); },
  thud: () => { tone(60, 'sine', 0.2, 0.4, 0.01, 0.05); tone(40, 'sine', 0.25, 0.3, 0.02, 0.1); },
  gameOver: () => {
    [400, 350, 300, 200].forEach((f, i) => later(i * 150, () => tone(f, 'sine', 0.4, 0.3, 0.02, 0.2)));
    for (let i = 0; i < 3; i++) later(600 + i * 150, () => tone(150, 'square', 0.1, 0.15, 0.01, 0.05));
  },
  select: () => { tone(600, 'sine', 0.08, 0.2, 0.005, 0.03); tone(900, 'sine', 0.06, 0.1, 0.01, 0.02); },
  highScore: () => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => later(i * 80, () => {
      tone(f, 'sine', 0.3, 0.35, 0.01, 0.1); tone(f * 1.5, 'triangle', 0.2, 0.15, 0.02, 0.08);
    }));
    for (let i = 0; i < 6; i++) later(400 + i * 50, () => tone(1500 + Math.random() * 1000, 'sine', 0.1, 0.1, 0.01, 0.05));
  },
  bomb: () => bombPlayer(0.75),
  fuse: () => fusePlayer(0.45),
};

// ---------- Settings ----------
const STORAGE_KEY = 'elemental-blast-sound-settings';
let sfxEnabled = true;
let musicEnabled = true;
let musicVolume = 0.24;
let musicType: LoFiMusicType = 'cozy';
try {
  const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  if (s) ({ sfxEnabled = true, musicEnabled = true, musicVolume = 0.24, musicType = 'cozy' } = s);
} catch {}
const save = () => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ sfxEnabled, musicEnabled, musicVolume, musicType })); } catch {}
};

export function setSfxEnabled(enabled: boolean): void { sfxEnabled = enabled; save(); }
export function isSfxEnabled(): boolean { return sfxEnabled; }
export function setMusicEnabled(enabled: boolean): void { musicEnabled = enabled; save(); if (!enabled) stopMusic(); }
export function isMusicEnabled(): boolean { return musicEnabled; }
export function setMusicVolume(volume: number): void {
  musicVolume = Math.max(0, Math.min(1, volume));
  save();
  if (current) current.volume = targetVolume();
}
export function getMusicVolume(): number { return musicVolume; }
export function getMusicType(): LoFiMusicType { return musicType; }
export function getMusicTypeOptions(): LoFiPreset[] { return LOFI_MUSIC_PRESETS; }
export function setMusicType(type: LoFiMusicType): void {
  musicType = type;
  save();
  if (playing) current ? crossfade(type) : startTrack(type);
}
export const setSoundEnabled = setSfxEnabled;
export const isSoundEnabled = isSfxEnabled;

// ---------- Music: looping tracks with crossfade ----------
const CROSSFADE_SEC = 3;
const targetVolume = () => Math.min(1, musicVolume * 2.6);
let playing = false;
let current: HTMLAudioElement | null = null;
let fadeRaf: number | null = null;
let crossfadeScheduled = false;
let detachLoop: (() => void) | null = null;
let visibilityHandler: (() => void) | null = null;

// One warm element per mood so switches start instantly.
const cache: Partial<Record<LoFiMusicType, HTMLAudioElement>> = {};
const newAudio = (m: LoFiMusicType) => {
  const a = new Audio(trackUrl(m)); a.preload = 'auto'; a.crossOrigin = 'anonymous'; return a;
};
function acquire(m: LoFiMusicType): HTMLAudioElement {
  const a = (cache[m] ??= newAudio(m));
  try { a.currentTime = 0; } catch {}
  return a;
}
if (typeof window !== 'undefined') {
  const warm = () => LOFI_MUSIC_PRESETS.forEach(({ id }) => { try { cache[id] ??= newAudio(id); cache[id]!.load(); } catch {} });
  'requestIdleCallback' in window ? (window as any).requestIdleCallback(warm, { timeout: 2000 }) : setTimeout(warm, 800);
}

function fade(a: HTMLAudioElement, from: number, to: number, ms: number, onDone?: () => void, trackRaf = false) {
  const start = performance.now();
  a.volume = from;
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / ms);
    try { a.volume = Math.max(0, Math.min(1, from + (to - from) * t)); } catch {}
    if (t < 1 && (!trackRaf || playing)) {
      const id = requestAnimationFrame(step); if (trackRaf) fadeRaf = id;
    } else onDone?.();
  };
  const id = requestAnimationFrame(step); if (trackRaf) fadeRaf = id;
}

function attachLoop(a: HTMLAudioElement, m: LoFiMusicType) {
  detachLoop?.();
  crossfadeScheduled = false;
  const onTime = () => {
    if (!playing || crossfadeScheduled) return;
    const d = a.duration;
    if (isFinite(d) && d > CROSSFADE_SEC * 2 && d - a.currentTime <= CROSSFADE_SEC) {
      crossfadeScheduled = true;
      crossfade(m);
    }
  };
  a.addEventListener('timeupdate', onTime);
  detachLoop = () => { a.removeEventListener('timeupdate', onTime); detachLoop = null; };
}

const whenReady = (a: HTMLAudioElement, fn: () => void) =>
  a.readyState >= 2 ? fn() : a.addEventListener('canplay', fn, { once: true });

function crossfade(to: LoFiMusicType) {
  const cached = acquire(to);
  // Same-mood loop can't play one element at two positions, so use a fresh one.
  const incoming = cached === current ? newAudio(to) : cached;
  const outgoing = current;
  incoming.volume = 0;
  incoming.loop = false;
  whenReady(incoming, () => {
    incoming.play().catch((e) => console.warn('Crossfade play blocked:', e));
    fade(incoming, 0, targetVolume(), CROSSFADE_SEC * 1000, undefined, true);
    if (outgoing) fade(outgoing, outgoing.volume, 0, CROSSFADE_SEC * 1000, () => { try { outgoing.pause(); } catch {} });
    current = incoming;
    attachLoop(incoming, to);
  });
}

function startTrack(m: LoFiMusicType) {
  try {
    const a = acquire(m);
    a.loop = false; // looping handled by crossfade
    a.volume = targetVolume();
    current = a;
    whenReady(a, () => a.play().catch((e) => console.warn('Music autoplay blocked:', e)));
    attachLoop(a, m);
  } catch (e) {
    console.warn('Failed to start lo-fi track:', e);
  }
}

export function startMusic(): void {
  if (!musicEnabled || playing) return;
  playing = true;
  startTrack(musicType);
  if (!visibilityHandler) {
    visibilityHandler = () => { if (document.hidden && playing) stopMusic(false); };
    document.addEventListener('visibilitychange', visibilityHandler);
  }
}

export function stopMusic(persistSetting = true): void {
  playing = false;
  detachLoop?.();
  if (fadeRaf !== null) { cancelAnimationFrame(fadeRaf); fadeRaf = null; }
  crossfadeScheduled = false;
  try { current?.pause(); } catch {}
  current = null;
  if (visibilityHandler && persistSetting) {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
  }
}

export function toggleMusic(): boolean {
  if (playing) { stopMusic(); setMusicEnabled(false); return false; }
  setMusicEnabled(true); startMusic(); return true;
}

export function getIsMusicPlaying(): boolean { return playing; }

export function playSound(type: SoundType): void {
  if (!sfxEnabled) return;
  try { SFX[type]?.(); } catch (e) { console.warn('Audio playback failed:', e); }
}
