let sharedAudioCtx: AudioContext | null = null;
let keepAliveOsc: OscillatorNode | null = null;
let htmlAudioUnlocked = false;
let globalListenersAttached = false;

// Tiny silent WAV data URI to switch iOS WebKit from ringer/ambient to media playback channel
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function setPlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as unknown as { audioSession?: { type: string } };
  if (nav.audioSession) {
    try {
      nav.audioSession.type = 'playback';
    } catch {
      // Ignore if unsupported
    }
  }
}

function startSilentKeepAlive(ctx: AudioContext): void {
  if (keepAliveOsc) return;
  try {
    // Ultra-quiet sub-audible keep-alive prevents mobile Safari from suspending AudioContext
    // during several minutes of MIDI-only playing
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 20;
    gain.gain.value = 0.00001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    keepAliveOsc = osc;
  } catch {
    // Ignore errors
  }
}

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    setPlaybackAudioSession();
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Call inside any touch/click/key handler to unlock iOS/Android audio reliably.
 */
export function unlockMobileAudio(): void {
  setPlaybackAudioSession();

  if (!htmlAudioUnlocked && typeof Audio !== 'undefined') {
    try {
      const a = new Audio(SILENT_WAV_DATA_URI);
      a.volume = 0.01;
      void a.play().then(() => {
        htmlAudioUnlocked = true;
      }).catch(() => {});
    } catch {
      // Ignore
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  // Play a 1-frame silent buffer to prime iOS WebKit audio hardware
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore
  }

  startSilentKeepAlive(ctx);
}

export function installGlobalAudioUnlockListeners(): void {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  const handler = () => {
    unlockMobileAudio();
  };

  window.addEventListener('touchstart', handler, { passive: true });
  window.addEventListener('touchend', handler, { passive: true });
  window.addEventListener('pointerdown', handler, { passive: true });
  window.addEventListener('keydown', handler, { passive: true });
}

export function isAudioReady(): boolean {
  return sharedAudioCtx !== null && sharedAudioCtx.state === 'running';
}

export async function ensureRunningAudioContext(): Promise<AudioContext | null> {
  setPlaybackAudioSession();
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return ctx;
    }
  }
  startSilentKeepAlive(ctx);
  return ctx;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Synthesizes a bright, clear piano tone tuned to project well on phone speakers
 * (strong 2nd/3rd/4th harmonics so middle-octave notes cut through clearly).
 */
export function schedulePianoTone(
  ctx: AudioContext,
  midi: number,
  startTime: number,
  duration = 0.7,
  volume = 0.55,
): void {
  const freq = midiToFreq(midi);

  const masterGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(6000, freq * 9), startTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 3), startTime + duration);

  // Fundamental + upper harmonics for clear phone-speaker projection
  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startTime);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, startTime);

  const osc3 = ctx.createOscillator();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3, startTime);

  const osc4 = ctx.createOscillator();
  osc4.type = 'sine';
  osc4.frequency.setValueAtTime(freq * 4, startTime);

  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  const g3 = ctx.createGain();
  const g4 = ctx.createGain();
  g1.gain.value = 0.5;
  g2.gain.value = 0.35;
  g3.gain.value = 0.18;
  g4.gain.value = 0.08;

  // Crisp piano attack + natural decay
  masterGain.gain.setValueAtTime(0.0001, startTime);
  masterGain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
  masterGain.gain.exponentialRampToValueAtTime(volume * 0.5, startTime + Math.min(0.22, duration * 0.45));
  masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc1.connect(g1);
  osc2.connect(g2);
  osc3.connect(g3);
  osc4.connect(g4);
  g1.connect(filter);
  g2.connect(filter);
  g3.connect(filter);
  g4.connect(filter);
  filter.connect(masterGain);
  masterGain.connect(ctx.destination);

  osc1.start(startTime);
  osc2.start(startTime);
  osc3.start(startTime);
  osc4.start(startTime);

  const stopAt = startTime + duration + 0.04;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  osc3.stop(stopAt);
  osc4.stop(stopAt);
}

/**
 * Crisp, loud woodblock metronome click clearly audible on phone speakers
 */
export function playMetronomeTick(accent = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime + 0.005;
  const osc = ctx.createOscillator();
  const clickFilter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  const baseFreq = accent ? 1320 : 960;
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.055);

  clickFilter.type = 'bandpass';
  clickFilter.frequency.value = baseFreq;
  clickFilter.Q.value = 2.0;

  const peak = accent ? 0.65 : 0.45;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

  osc.connect(clickFilter);
  clickFilter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);
}

/**
 * Gentle chime played when Workout Mode transitions to the next section
 */
export function playSectionChime(final = false): void {
  void ensureRunningAudioContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;
    const notes = final ? [60, 64, 67, 72] : [60, 67, 72];
    notes.forEach((midi, idx) => {
      schedulePianoTone(ctx, midi, now + idx * 0.12, 0.6, 0.45);
    });
  });
}
