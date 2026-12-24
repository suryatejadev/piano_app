let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export async function ensureRunningAudioContext(): Promise<AudioContext | null> {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return null;
    }
  }
  return ctx;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Synthesizes a warm electric/acoustic piano-like tone using layered harmonics
 * and a natural percussive ADSR envelope so intervals and melodies sound musical.
 */
export function schedulePianoTone(
  ctx: AudioContext,
  midi: number,
  startTime: number,
  duration = 0.65,
  volume = 0.22,
): void {
  const freq = midiToFreq(midi);

  const masterGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(4200, freq * 6.5), startTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(500, freq * 2.2), startTime + duration);

  // Fundamental (triangle for warmth) + 2nd & 3rd harmonics (sine for body/clarity)
  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startTime);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, startTime);

  const osc3 = ctx.createOscillator();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3, startTime);

  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  const g3 = ctx.createGain();
  g1.gain.value = 0.68;
  g2.gain.value = 0.24;
  g3.gain.value = 0.08;

  // Piano-style quick attack + natural decay
  masterGain.gain.setValueAtTime(0.0001, startTime);
  masterGain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
  masterGain.gain.exponentialRampToValueAtTime(volume * 0.45, startTime + Math.min(0.18, duration * 0.4));
  masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc1.connect(g1);
  osc2.connect(g2);
  osc3.connect(g3);
  g1.connect(filter);
  g2.connect(filter);
  g3.connect(filter);
  filter.connect(masterGain);
  masterGain.connect(ctx.destination);

  osc1.start(startTime);
  osc2.start(startTime);
  osc3.start(startTime);

  const stopAt = startTime + duration + 0.03;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  osc3.stop(stopAt);
}

/**
 * Woodblock-style metronome click
 */
export function playMetronomeTick(accent = false, countIn = false): void {
  void ensureRunningAudioContext().then(ctx => {
    if (!ctx) return;
    const now = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = countIn ? (accent ? 1150 : 920) : (accent ? 980 : 740);
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.6, now + 0.045);

    const peak = accent ? 0.2 : 0.11;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  });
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
      schedulePianoTone(ctx, midi, now + idx * 0.11, 0.55, 0.16);
    });
  });
}
