import { Clef, KeyMode } from '../types';
import type { Note } from '../types';
import { keyUsesFlats, midiToNote } from '../utils/midiNoteMap';
import type { GeneratedPhrase, V2SightReadingSettings } from './types';

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_TO_PC: Record<string, number> = {
  Cb: 11, Db: 1, Eb: 3, Fb: 4, Gb: 6, Ab: 8, Bb: 10,
};

const MAJOR_INTERVALS = [0, 2, 4, 5, 7, 9, 11];
const MINOR_INTERVALS = [0, 2, 3, 5, 7, 8, 10];

interface WordTemplate {
  id: string;
  label: string;
  offsets: [number, number, number, number]; // scale-degree offsets from word anchor
  category: 'steps' | 'turn' | 'triad' | 'leap';
}

/**
 * Curated 4-note visual/musical "words" so the eye learns to read shapes & chunks
 * (steps, turns, line/space triads, and interval leaps with stepwise recovery)
 */
const WORD_VOCABULARY: WordTemplate[] = [
  { id: 'steps-up', label: 'Steps ↑', offsets: [0, 1, 2, 3], category: 'steps' },
  { id: 'steps-down', label: 'Steps ↓', offsets: [0, -1, -2, -3], category: 'steps' },
  { id: 'arch-turn', label: 'Arch Turn', offsets: [0, 1, 2, 1], category: 'turn' },
  { id: 'valley-turn', label: 'Valley Turn', offsets: [0, -1, -2, -1], category: 'turn' },
  { id: 'neighbor', label: 'Neighbor', offsets: [0, 1, 0, -1], category: 'turn' },
  { id: 'triad-up', label: 'Triad Skip ↑', offsets: [0, 2, 4, 2], category: 'triad' },
  { id: 'triad-down', label: 'Triad Skip ↓', offsets: [0, -2, -4, -2], category: 'triad' },
  { id: 'broken-3rds', label: 'Broken 3rds', offsets: [0, 2, 1, 3], category: 'triad' },
  { id: 'leap-5th', label: '5th + Steps ↓', offsets: [0, 4, 3, 2], category: 'leap' },
  { id: 'leap-4th', label: '4th + Steps ↓', offsets: [0, 3, 2, 1], category: 'leap' },
];

export function rootToPitchClass(root: string): number {
  const sharpIdx = SHARP_NAMES.indexOf(root);
  if (sharpIdx !== -1) return sharpIdx;
  return FLAT_TO_PC[root] ?? 0;
}

function getClefRange(clef: Clef): { min: number; max: number } {
  switch (clef) {
    case Clef.BASS:
      return { min: 43, max: 60 }; // G2 to C4
    case Clef.GRAND:
      return { min: 45, max: 76 }; // A2 to E5
    case Clef.TREBLE:
    case Clef.ALTO:
    default:
      return { min: 57, max: 76 }; // A3 to E5 (comfortable treble + 1 ledger line)
  }
}

export function buildScaleMidiPool(
  keyRoot: string,
  keyMode: KeyMode,
  clef: Clef,
  includeAccidentals: boolean,
): number[] {
  const rootPc = rootToPitchClass(keyRoot);
  const intervals = keyMode === KeyMode.MAJOR ? MAJOR_INTERVALS : MINOR_INTERVALS;
  const scalePcs = new Set(intervals.map(semi => (rootPc + semi) % 12));
  const { min, max } = getClefRange(clef);

  const pool: number[] = [];
  for (let midi = min; midi <= max; midi++) {
    if (includeAccidentals || scalePcs.has(midi % 12)) {
      pool.push(midi);
    }
  }
  return pool;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function fitWordAnchor(
  poolLength: number,
  offsets: [number, number, number, number],
  preferredAnchor: number,
): number {
  const minOffset = Math.min(...offsets);
  const maxOffset = Math.max(...offsets);
  const minAnchor = Math.max(0, -minOffset);
  const maxAnchor = Math.min(poolLength - 1, poolLength - 1 - maxOffset);
  if (minAnchor > maxAnchor) {
    return Math.floor(poolLength / 2);
  }
  return clamp(preferredAnchor, minAnchor, maxAnchor);
}

function toStaffNote(
  midi: number,
  settings: V2SightReadingSettings,
  preferFlats: boolean,
): Note | null {
  const effectiveClef =
    settings.clef === Clef.GRAND
      ? midi >= 60
        ? Clef.TREBLE
        : Clef.BASS
      : settings.clef;
  return midiToNote(midi, effectiveClef, preferFlats, settings.keyRoot, settings.keyMode);
}

/**
 * Generates an 8-note stationary phrase composed of two 4-note musical "words":
 * Bar 1 (Word 1) | Bar 2 (Word 2)
 */
export function generatePhrase(settings: V2SightReadingSettings): GeneratedPhrase {
  // Build diatonic pool first so scale-degree offsets form true musical intervals (steps, triads, 5ths)
  const diatonicPool = buildScaleMidiPool(settings.keyRoot, settings.keyMode, settings.clef, false);
  const preferFlats = keyUsesFlats(settings.keyRoot, settings.keyMode);

  const pool = diatonicPool.length >= 6 ? diatonicPool : [60, 62, 64, 65, 67, 69, 71, 72];
  const centerIdx = Math.floor(pool.length / 2);

  // Choose Word 1 near the comfortable middle of the staff
  const word1 = pickRandom(WORD_VOCABULARY);
  const jitter = Math.floor(Math.random() * 5) - 2; // -2..+2
  const anchor1 = fitWordAnchor(pool.length, word1.offsets, centerIdx + jitter);
  const bar1Indices = word1.offsets.map(off => clamp(anchor1 + off, 0, pool.length - 1));
  const lastBar1Idx = bar1Indices[3];

  // Choose how Bar 2 relates musically to Bar 1:
  // 1) Sequence (repeat same visual shape shifted ±1 step)
  // 2) Answer / Resolution (stepwise or opposite contour resolving smoothly)
  // 3) Contrast word starting a step or skip from where Bar 1 ended
  const roll = Math.random();
  let word2: WordTemplate;
  let anchor2: number;
  let word2Label: string;

  if (roll < 0.35) {
    // Melodic sequence: same visual word shifted up or down by 1 scale degree
    word2 = word1;
    const stepShift = anchor1 <= centerIdx ? 1 : -1;
    anchor2 = fitWordAnchor(pool.length, word2.offsets, anchor1 + stepShift);
    word2Label = `Sequence (${stepShift > 0 ? '+1' : '-1'}): ${word2.label}`;
  } else if (roll < 0.75) {
    // Question & Answer: follow up with a stepwise or turn figure near Bar 1's ending
    const answerCandidates = WORD_VOCABULARY.filter(w =>
      word1.category === 'steps' ? w.category !== 'steps' : w.category === 'steps' || w.category === 'turn',
    );
    word2 = pickRandom(answerCandidates);
    const bridgeStep = lastBar1Idx > centerIdx ? -1 : 1;
    anchor2 = fitWordAnchor(pool.length, word2.offsets, lastBar1Idx + bridgeStep);
    word2Label = word2.label;
  } else {
    word2 = pickRandom(WORD_VOCABULARY);
    const step = Math.random() < 0.5 ? 1 : -1;
    anchor2 = fitWordAnchor(pool.length, word2.offsets, lastBar1Idx + step);
    word2Label = word2.label;
  }

  const bar2Indices = word2.offsets.map(off => clamp(anchor2 + off, 0, pool.length - 1));
  const allMidis = [...bar1Indices, ...bar2Indices].map(i => pool[i]);

  // Optional chromatic passing/neighbor accidental on 1 interior note if accidentals enabled
  if (settings.includeAccidentals && Math.random() < 0.55) {
    const targetSlot = Math.random() < 0.5 ? 2 : 6;
    const candidate = allMidis[targetSlot] + (Math.random() < 0.5 ? 1 : -1);
    const { min, max } = getClefRange(settings.clef);
    if (candidate >= min && candidate <= max) {
      allMidis[targetSlot] = candidate;
    }
  }

  const notes = allMidis
    .map(m => toStaffNote(m, settings, preferFlats))
    .filter((n): n is Note => n !== null);

  return {
    notes,
    words: [
      { label: word1.label, startIndex: 0, length: 4 },
      { label: word2Label, startIndex: 4, length: 4 },
    ],
  };
}

export const V2_KEY_OPTIONS: Array<{ label: string; root: string; mode: KeyMode }> = [
  { label: 'C', root: 'C', mode: KeyMode.MAJOR },
  { label: 'G', root: 'G', mode: KeyMode.MAJOR },
  { label: 'F', root: 'F', mode: KeyMode.MAJOR },
  { label: 'D', root: 'D', mode: KeyMode.MAJOR },
  { label: 'Bb', root: 'Bb', mode: KeyMode.MAJOR },
  { label: 'A', root: 'A', mode: KeyMode.MAJOR },
  { label: 'Eb', root: 'Eb', mode: KeyMode.MAJOR },
  { label: 'Am', root: 'A', mode: KeyMode.MINOR },
  { label: 'Dm', root: 'D', mode: KeyMode.MINOR },
  { label: 'Em', root: 'E', mode: KeyMode.MINOR },
  { label: 'Cm', root: 'C', mode: KeyMode.MINOR },
];
