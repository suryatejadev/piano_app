import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MidiNoteEvent } from '../types';
import type { UseMidiReturn } from '../hooks/useMidi';
import { CheatsheetModal } from './CheatsheetModal';
import type { V2ScalesSettings } from './types';

const NATURAL_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const CHROMATIC_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const ALL_KEYS_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

type ScaleIntervalId =
  | 'major'
  | 'minor'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian';

const SCALE_INTERVALS: Record<ScaleIntervalId, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
};

const MODE_OPTIONS: Array<{ id: ScaleIntervalId; label: string }> = [
  { id: 'dorian', label: 'Dorian' },
  { id: 'phrygian', label: 'Phrygian' },
  { id: 'lydian', label: 'Lydian' },
  { id: 'mixolydian', label: 'Mixolydian' },
  { id: 'aeolian', label: 'Aeolian' },
  { id: 'locrian', label: 'Locrian' },
];

interface ChordScaleStep {
  numeral: string;
  pitchClasses: number[]; // 3-note triad
}

interface ScalePrompt {
  title: string;
  subtitle: string;
  kind: 'linear1Oct' | 'linear2Oct' | 'chordScale';
  expectedPitchClasses: number[];
  chordSteps: ChordScaleStep[];
  ascLength: number;
}

function rootToPitchClass(root: string): number {
  const s = CHROMATIC_SHARP.indexOf(root);
  if (s !== -1) return s;
  return Math.max(0, CHROMATIC_FLAT.indexOf(root));
}

function buildLinearPitchClasses(
  rootPc: number,
  intervals: number[],
  octaves: 1 | 2,
): { pcs: number[]; ascLength: number } {
  const oneOct = intervals.map(semi => (rootPc + semi) % 12);
  const ascending =
    octaves === 1 ? [...oneOct, rootPc] : [...oneOct, ...oneOct, rootPc];
  const descending = [...ascending].reverse().slice(1);
  return { pcs: [...ascending, ...descending], ascLength: ascending.length };
}

function buildMajorChordScale(rootPc: number): { steps: ChordScaleStep[]; ascLength: number } {
  const scaleIntervals = SCALE_INTERVALS.major;
  const numerals = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];

  const ascending: ChordScaleStep[] = scaleIntervals.map((_, degIdx) => {
    const r = (rootPc + scaleIntervals[degIdx]) % 12;
    const third = (rootPc + scaleIntervals[(degIdx + 2) % 7]) % 12;
    const fifth = (rootPc + scaleIntervals[(degIdx + 4) % 7]) % 12;
    return { numeral: numerals[degIdx], pitchClasses: [r, third, fifth] };
  });
  ascending.push({ numeral: 'I', pitchClasses: ascending[0].pitchClasses });

  const descending = [...ascending].reverse().slice(1);
  return { steps: [...ascending, ...descending], ascLength: ascending.length };
}

type BucketId = 'oneOctAllKeys' | 'twoOctOneHand' | 'majorChordScales' | 'naturalModes';

function generateFromBucket(bucket: BucketId): ScalePrompt {
  switch (bucket) {
    case 'oneOctAllKeys': {
      const root = ALL_KEYS_ROOTS[Math.floor(Math.random() * ALL_KEYS_ROOTS.length)];
      const isMinor = Math.random() < 0.5;
      const rootPc = rootToPitchClass(root);
      const { pcs, ascLength } = buildLinearPitchClasses(
        rootPc,
        isMinor ? SCALE_INTERVALS.minor : SCALE_INTERVALS.major,
        1,
      );
      return {
        title: `${root} ${isMinor ? 'Minor' : 'Major'} — 1 Octave`,
        subtitle: 'Forward & Back · 1 Octave',
        kind: 'linear1Oct',
        expectedPitchClasses: pcs,
        chordSteps: [],
        ascLength,
      };
    }

    case 'twoOctOneHand': {
      const root = NATURAL_ROOTS[Math.floor(Math.random() * NATURAL_ROOTS.length)];
      const isMinor = Math.random() < 0.5;
      const rootPc = rootToPitchClass(root);
      const { pcs, ascLength } = buildLinearPitchClasses(
        rootPc,
        isMinor ? SCALE_INTERVALS.minor : SCALE_INTERVALS.major,
        2,
      );
      return {
        title: `${root} ${isMinor ? 'Minor' : 'Major'} — 2 Octaves`,
        subtitle: '1 Hand · 2 Octaves Forward & Back',
        kind: 'linear2Oct',
        expectedPitchClasses: pcs,
        chordSteps: [],
        ascLength,
      };
    }

    case 'majorChordScales': {
      const root = NATURAL_ROOTS[Math.floor(Math.random() * NATURAL_ROOTS.length)];
      const rootPc = rootToPitchClass(root);
      const { steps, ascLength } = buildMajorChordScale(rootPc);
      return {
        title: `${root} Major — Chord Scale`,
        subtitle: 'Diatonic Triads · 1 Octave Forward & Back',
        kind: 'chordScale',
        expectedPitchClasses: [],
        chordSteps: steps,
        ascLength,
      };
    }

    case 'naturalModes': {
      const root = NATURAL_ROOTS[Math.floor(Math.random() * NATURAL_ROOTS.length)];
      const mode = MODE_OPTIONS[Math.floor(Math.random() * MODE_OPTIONS.length)];
      const rootPc = rootToPitchClass(root);
      const { pcs, ascLength } = buildLinearPitchClasses(rootPc, SCALE_INTERVALS[mode.id], 1);
      return {
        title: `${root} ${mode.label}`,
        subtitle: 'Mode · 1 Octave Forward & Back',
        kind: 'linear1Oct',
        expectedPitchClasses: pcs,
        chordSteps: [],
        ascLength,
      };
    }
  }
}

function generateScalePrompt(settings: V2ScalesSettings, prevTitle?: string): ScalePrompt {
  const activeBuckets: BucketId[] = [];
  if (settings.oneOctAllKeys) activeBuckets.push('oneOctAllKeys');
  if (settings.twoOctOneHand) activeBuckets.push('twoOctOneHand');
  if (settings.majorChordScales) activeBuckets.push('majorChordScales');
  if (settings.naturalModes) activeBuckets.push('naturalModes');

  if (activeBuckets.length === 0) {
    activeBuckets.push('oneOctAllKeys');
  }

  for (let attempt = 0; attempt < 16; attempt++) {
    const bucket = activeBuckets[Math.floor(Math.random() * activeBuckets.length)];
    const candidate = generateFromBucket(bucket);
    if (candidate.title !== prevTitle || attempt === 15) {
      return candidate;
    }
  }

  return generateFromBucket(activeBuckets[0]);
}

interface ScalesStageProps {
  midi: UseMidiReturn;
  settings: V2ScalesSettings;
  onUpdateSettings: (patch: Partial<V2ScalesSettings>) => void;
  showOnScreenKeyboard: boolean;
  onRecordAttempt: (isCorrect: boolean) => void;
}

export const ScalesStage: React.FC<ScalesStageProps> = ({
  midi,
  settings,
  onUpdateSettings,
  showOnScreenKeyboard,
  onRecordAttempt,
}) => {
  const [prompt, setPrompt] = useState<ScalePrompt>(() => generateScalePrompt(settings));
  const [stepIndex, setStepIndex] = useState(0);
  const [triadEnteredCount, setTriadEnteredCount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);

  const promptRef = useRef(prompt);
  const stepIndexRef = useRef(stepIndex);
  const settingsRef = useRef(settings);

  // Smart 2-hand MIDI tolerance refs: absorbs the second hand's octave/chord notes smoothly
  const lastMatchedNoteRef = useRef<{ pc: number; time: number }>({ pc: -1, time: 0 });
  const triadCollectorRef = useRef<Set<number>>(new Set());
  const lastCompletedTriadRef = useRef<{ pcs: Set<number>; time: number }>({
    pcs: new Set(),
    time: 0,
  });

  useEffect(() => {
    promptRef.current = prompt;
    stepIndexRef.current = stepIndex;
    settingsRef.current = settings;
  });

  const nextScale = useCallback((customSettings?: V2ScalesSettings) => {
    const s = customSettings ?? settingsRef.current;
    const fresh = generateScalePrompt(s, promptRef.current.title);
    promptRef.current = fresh;
    stepIndexRef.current = 0;
    lastMatchedNoteRef.current = { pc: -1, time: 0 };
    triadCollectorRef.current = new Set();
    lastCompletedTriadRef.current = { pcs: new Set(), time: 0 };

    setPrompt(fresh);
    setStepIndex(0);
    setTriadEnteredCount(0);
    setWrongFlash(false);
  }, []);

  const handleInputPitchClass = useCallback(
    (pc: number, fromMidiHardware: boolean) => {
      const now = Date.now();
      const cur = promptRef.current;
      const idx = stepIndexRef.current;

      if (cur.kind === 'chordScale') {
        const curChord = cur.chordSteps[idx];
        if (!curChord) return;

        if (curChord.pitchClasses.includes(pc)) {
          setWrongFlash(false);
          triadCollectorRef.current.add(pc);
          setTriadEnteredCount(triadCollectorRef.current.size);

          if (triadCollectorRef.current.size >= curChord.pitchClasses.length) {
            lastCompletedTriadRef.current = {
              pcs: new Set(curChord.pitchClasses),
              time: now,
            };
            triadCollectorRef.current = new Set();
            setTriadEnteredCount(0);

            const nextIdx = idx + 1;
            if (nextIdx >= cur.chordSteps.length) {
              setCompletedCount(c => c + 1);
              onRecordAttempt(true);
              nextScale();
            } else {
              stepIndexRef.current = nextIdx;
              setStepIndex(nextIdx);
            }
          }
          return;
        }

        // Absorb second hand's trailing triad fingers within 350ms
        if (
          fromMidiHardware &&
          lastCompletedTriadRef.current.pcs.has(pc) &&
          now - lastCompletedTriadRef.current.time < 350
        ) {
          return;
        }

        triadCollectorRef.current = new Set();
        setTriadEnteredCount(0);
        setWrongFlash(true);
        onRecordAttempt(false);
        return;
      }

      // 2-Octave Linear Scale (Major / Minor / Mode)
      const expectedPc = cur.expectedPitchClasses[idx];
      if (pc === expectedPc) {
        lastMatchedNoteRef.current = { pc, time: now };
        setWrongFlash(false);
        const nextIdx = idx + 1;
        if (nextIdx >= cur.expectedPitchClasses.length) {
          setCompletedCount(c => c + 1);
          onRecordAttempt(true);
          nextScale();
        } else {
          stepIndexRef.current = nextIdx;
          setStepIndex(nextIdx);
        }
        return;
      }

      // Smart 2-hand octave tolerance: absorb second hand hitting same note within 350ms
      if (
        fromMidiHardware &&
        pc === lastMatchedNoteRef.current.pc &&
        now - lastMatchedNoteRef.current.time < 350
      ) {
        return;
      }

      setWrongFlash(true);
      onRecordAttempt(false);
    },
    [nextScale, onRecordAttempt],
  );

  useEffect(() => {
    const unsub = midi.onNote((event: MidiNoteEvent) => {
      // C1 (MIDI 24) shortcut skips to next scale hands-free
      if (event.noteNumber === 24) {
        nextScale();
        return;
      }
      handleInputPitchClass(event.noteNumber % 12, true);
    });
    return () => unsub();
  }, [midi, handleInputPitchClass, nextScale]);

  const toggleSetting = (patch: Partial<V2ScalesSettings>) => {
    const merged = { ...settings, ...patch };
    // Ensure at least one of the 4 practice buckets stays enabled
    if (
      !merged.oneOctAllKeys &&
      !merged.twoOctOneHand &&
      !merged.majorChordScales &&
      !merged.naturalModes
    ) {
      return;
    }
    onUpdateSettings(patch);
    nextScale(merged);
  };

  const totalSteps =
    prompt.kind === 'chordScale' ? prompt.chordSteps.length : prompt.expectedPitchClasses.length;
  const progressPct = totalSteps > 0 ? Math.round((stepIndex / totalSteps) * 100) : 0;

  const getLinearDirectionLabel = () => {
    if (prompt.kind === 'linear1Oct') {
      if (stepIndex < 7) return '↑ Ascending';
      if (stepIndex === 7) return '★ Top Note';
      return '↓ Descending';
    }
    if (stepIndex < 7) return '↑ Octave 1 Ascending';
    if (stepIndex < 14) return '↑ Octave 2 Ascending';
    if (stepIndex === 14) return '★ Top Note (2nd Octave)';
    if (stepIndex < 22) return '↓ Octave 2 Descending';
    return '↓ Octave 1 Descending';
  };

  return (
    <div className="space-y-4">
      <CheatsheetModal
        open={cheatsheetOpen}
        onClose={() => setCheatsheetOpen(false)}
        initialTab="modes"
      />

      {/* 4 Exact Scale Practice Buckets */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => toggleSetting({ oneOctAllKeys: !settings.oneOctAllKeys })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.oneOctAllKeys
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            1-Oct Maj/Min (All Keys)
          </button>
          <button
            onClick={() => toggleSetting({ twoOctOneHand: !settings.twoOctOneHand })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.twoOctOneHand
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            2-Oct Maj/Min (1 Hand)
          </button>
          <button
            onClick={() => toggleSetting({ majorChordScales: !settings.majorChordScales })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.majorChordScales
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Major Chord Scales (1 Oct)
          </button>
          <button
            onClick={() => toggleSetting({ naturalModes: !settings.naturalModes })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.naturalModes
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Natural Modes (1 Oct)
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <button
            onClick={() => setCheatsheetOpen(true)}
            className="px-2.5 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition"
          >
            📖 Cheatsheet
          </button>
          <span>
            Done: <span className="text-emerald-600">{completedCount}</span>
          </span>
          <button
            onClick={() => nextScale()}
            className="px-3 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            Skip
          </button>
        </div>
      </div>

      {/* Main Scale Prompt Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm text-center">
        <div className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-1.5">
          {prompt.subtitle}
        </div>
        <div className="text-3xl sm:text-4xl font-bold text-slate-900 mb-2">{prompt.title}</div>

        {prompt.kind === 'chordScale' ? (
          <>
            <div className="text-sm text-slate-500 mb-5">
              {stepIndex < prompt.ascLength ? '↑ Ascending' : '↓ Descending'} · Play triad{' '}
              <b className="text-blue-700">{prompt.chordSteps[stepIndex]?.numeral}</b> ({triadEnteredCount}/3 tones)
            </div>
            <div className="flex flex-wrap justify-center gap-1.5 mb-6">
              {prompt.chordSteps.map((st, idx) => {
                const isDone = idx < stepIndex;
                const isCurrent = idx === stepIndex;
                return (
                  <div
                    key={idx}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      isDone
                        ? 'bg-emerald-100 text-emerald-700'
                        : isCurrent
                          ? wrongFlash
                            ? 'bg-red-500 text-white scale-105'
                            : 'bg-blue-600 text-white scale-105 shadow-xs'
                          : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {st.numeral}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className="text-sm text-slate-500 mb-5">
              {getLinearDirectionLabel()} · Note {stepIndex + 1} of {totalSteps}
            </div>

            {/* Step Dots (octave landmarks slightly wider) */}
            <div className="flex flex-wrap justify-center gap-1.5 max-w-xl mx-auto mb-6">
              {prompt.expectedPitchClasses.map((_, idx) => {
                const isDone = idx < stepIndex;
                const isCurrent = idx === stepIndex;
                const isLandmark =
                  prompt.kind === 'linear1Oct'
                    ? idx === 0 || idx === 7 || idx === 14
                    : idx === 0 || idx === 7 || idx === 14 || idx === 21 || idx === 28;
                return (
                  <div
                    key={idx}
                    className={`h-2.5 rounded-full transition-all ${
                      isLandmark ? 'w-4' : 'w-2.5'
                    } ${
                      isDone
                        ? 'bg-emerald-500'
                        : isCurrent
                          ? wrongFlash
                            ? 'bg-red-500 scale-125'
                            : 'bg-blue-600 scale-125'
                          : isLandmark
                            ? 'bg-slate-300'
                            : 'bg-slate-200'
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}

        <div className="w-full max-w-lg mx-auto bg-slate-100 rounded-full h-2 overflow-hidden">
          <div
            className="bg-emerald-500 h-2 transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {showOnScreenKeyboard && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2 text-center">
            On-screen keyboard
          </p>
          <div className="flex flex-wrap gap-1.5 justify-center">
            {CHROMATIC_SHARP.map((label, pc) => (
              <button
                key={label}
                onClick={() => handleInputPitchClass(pc, false)}
                className="px-3 py-2 bg-slate-50 border border-slate-300 hover:border-blue-500 hover:bg-blue-50 rounded-md font-semibold text-slate-800 text-xs transition"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
