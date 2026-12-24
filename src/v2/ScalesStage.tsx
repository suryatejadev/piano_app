import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MidiNoteEvent } from '../types';
import type { UseMidiReturn } from '../hooks/useMidi';
import { CheatsheetModal } from './CheatsheetModal';
import type { V2ScalesSettings } from './types';

const NATURAL_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const ACCIDENTAL_ROOTS = ['Db', 'Eb', 'F#', 'Ab', 'Bb'];
const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const CHROMATIC_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

type LinearScaleKind =
  | 'major'
  | 'minor'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'locrian';

const LINEAR_INTERVALS: Record<LinearScaleKind, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
};

const LINEAR_LABELS: Record<LinearScaleKind, { name: string; hint: string }> = {
  major: { name: 'Major Scale', hint: '2 Hands · 2 Octaves Up & Down' },
  minor: { name: 'Natural Minor Scale', hint: '2 Hands · 2 Octaves Up & Down' },
  dorian: { name: 'Dorian Mode', hint: 'Minor with natural 6 · 2 Octaves Up & Down' },
  phrygian: { name: 'Phrygian Mode', hint: 'Minor with ♭2 · 2 Octaves Up & Down' },
  lydian: { name: 'Lydian Mode', hint: 'Major with ♯4 · 2 Octaves Up & Down' },
  mixolydian: { name: 'Mixolydian Mode', hint: 'Major with ♭7 · 2 Octaves Up & Down' },
  locrian: { name: 'Locrian Mode', hint: 'Minor with ♭2 & ♭5 · 2 Octaves Up & Down' },
};

interface ChordScaleStep {
  numeral: string;
  pitchClasses: number[]; // 3-note triad
}

interface ScalePrompt {
  title: string;
  subtitle: string;
  kind: 'linear2Oct' | 'chordScale';
  // For 2-octave linear scales (29 steps: 15 up + 14 down)
  expectedPitchClasses: number[];
  // For diatonic chord scales (15 triads: 8 up + 7 down)
  chordSteps: ChordScaleStep[];
  ascLength: number;
}

function rootToPitchClass(root: string): number {
  const s = CHROMATIC_SHARP.indexOf(root);
  if (s !== -1) return s;
  return Math.max(0, CHROMATIC_FLAT.indexOf(root));
}

function buildTwoOctavePitchClasses(rootPc: number, intervals: number[]): { pcs: number[]; ascLength: number } {
  const oct1 = intervals.map(semi => (rootPc + semi) % 12);
  const oct2 = intervals.map(semi => (rootPc + semi) % 12);
  const ascending = [...oct1, ...oct2, rootPc]; // 7 + 7 + 1 = 15 notes ascending
  const descending = [...ascending].reverse().slice(1); // 14 notes descending
  return { pcs: [...ascending, ...descending], ascLength: ascending.length };
}

function buildDiatonicChordScale(rootPc: number, isMinor: boolean): { steps: ChordScaleStep[]; ascLength: number } {
  const scaleIntervals = isMinor ? LINEAR_INTERVALS.minor : LINEAR_INTERVALS.major;
  const numerals = isMinor
    ? ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII']
    : ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];

  const ascending: ChordScaleStep[] = scaleIntervals.map((_, degIdx) => {
    const r = (rootPc + scaleIntervals[degIdx]) % 12;
    const third = (rootPc + scaleIntervals[(degIdx + 2) % 7]) % 12;
    const fifth = (rootPc + scaleIntervals[(degIdx + 4) % 7]) % 12;
    return { numeral: numerals[degIdx], pitchClasses: [r, third, fifth] };
  });
  // Top octave tonic triad
  ascending.push({ numeral: numerals[0], pitchClasses: ascending[0].pitchClasses });

  const descending = [...ascending].reverse().slice(1);
  return { steps: [...ascending, ...descending], ascLength: ascending.length };
}

function generateScalePrompt(settings: V2ScalesSettings, prevTitle?: string): ScalePrompt {
  const roots = [...NATURAL_ROOTS];
  if (settings.includeAccidentals) roots.push(...ACCIDENTAL_ROOTS);

  type Choice =
    | { type: 'linear'; scaleKind: LinearScaleKind }
    | { type: 'chordScale'; isMinor: boolean };

  const choices: Choice[] = [];
  if (settings.includeMajor) choices.push({ type: 'linear', scaleKind: 'major' });
  if (settings.includeMinor) choices.push({ type: 'linear', scaleKind: 'minor' });
  if (settings.includeModes) {
    (['dorian', 'mixolydian', 'lydian', 'phrygian', 'locrian'] as LinearScaleKind[]).forEach(m =>
      choices.push({ type: 'linear', scaleKind: m }),
    );
  }
  if (settings.includeChordScales) {
    choices.push({ type: 'chordScale', isMinor: false });
    if (settings.includeMinor) choices.push({ type: 'chordScale', isMinor: true });
  }

  if (choices.length === 0) {
    choices.push({ type: 'linear', scaleKind: 'major' });
  }

  for (let attempt = 0; attempt < 15; attempt++) {
    const root = roots[Math.floor(Math.random() * roots.length)];
    const rootPc = rootToPitchClass(root);
    const choice = choices[Math.floor(Math.random() * choices.length)];

    if (choice.type === 'chordScale') {
      const title = `${root} ${choice.isMinor ? 'Minor' : 'Major'} — Chord Scale`;
      if (title === prevTitle && (roots.length > 1 || choices.length > 1) && attempt < 14) continue;
      const { steps, ascLength } = buildDiatonicChordScale(rootPc, choice.isMinor);
      return {
        title,
        subtitle: '2 Hands Diatonic Triads · Up & Down 1 Octave',
        kind: 'chordScale',
        expectedPitchClasses: [],
        chordSteps: steps,
        ascLength,
      };
    }

    const meta = LINEAR_LABELS[choice.scaleKind];
    const title = `${root} ${meta.name}`;
    if (title === prevTitle && (roots.length > 1 || choices.length > 1) && attempt < 14) continue;
    const { pcs, ascLength } = buildTwoOctavePitchClasses(rootPc, LINEAR_INTERVALS[choice.scaleKind]);
    return {
      title,
      subtitle: meta.hint,
      kind: 'linear2Oct',
      expectedPitchClasses: pcs,
      chordSteps: [],
      ascLength,
    };
  }

  const fallback = buildTwoOctavePitchClasses(0, LINEAR_INTERVALS.major);
  return {
    title: 'C Major Scale',
    subtitle: '2 Hands · 2 Octaves Up & Down',
    kind: 'linear2Oct',
    expectedPitchClasses: fallback.pcs,
    chordSteps: [],
    ascLength: fallback.ascLength,
  };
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
    // Ensure at least one scale drill stays enabled
    if (!merged.includeMajor && !merged.includeMinor && !merged.includeModes && !merged.includeChordScales) {
      return;
    }
    onUpdateSettings(patch);
    nextScale(merged);
  };

  const totalSteps =
    prompt.kind === 'chordScale' ? prompt.chordSteps.length : prompt.expectedPitchClasses.length;
  const progressPct = totalSteps > 0 ? Math.round((stepIndex / totalSteps) * 100) : 0;

  return (
    <div className="space-y-4">
      <CheatsheetModal
        open={cheatsheetOpen}
        onClose={() => setCheatsheetOpen(false)}
        initialTab="modes"
      />

      {/* Compact Scales & Modes Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => toggleSetting({ includeMajor: !settings.includeMajor })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeMajor
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Major (2 Oct)
          </button>
          <button
            onClick={() => toggleSetting({ includeMinor: !settings.includeMinor })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeMinor
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Minor (2 Oct)
          </button>
          <button
            onClick={() => toggleSetting({ includeModes: !settings.includeModes })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeModes
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Modes
          </button>
          <button
            onClick={() => toggleSetting({ includeChordScales: !settings.includeChordScales })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeChordScales
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Chord Scales
          </button>
          <button
            onClick={() => toggleSetting({ includeAccidentals: !settings.includeAccidentals })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeAccidentals
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Sharp/Flat Keys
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
              {stepIndex < 7
                ? '↑ Octave 1 Ascending'
                : stepIndex < 14
                  ? '↑ Octave 2 Ascending'
                  : stepIndex === 14
                    ? '★ Top Note (2nd Octave Root)'
                    : stepIndex < 22
                      ? '↓ Octave 2 Descending'
                      : '↓ Octave 1 Descending'}{' '}
              · Note {stepIndex + 1} of {totalSteps}
            </div>

            {/* 2-Octave Step Dots (octave landmarks slightly wider) */}
            <div className="flex flex-wrap justify-center gap-1.5 max-w-xl mx-auto mb-6">
              {prompt.expectedPitchClasses.map((_, idx) => {
                const isDone = idx < stepIndex;
                const isCurrent = idx === stepIndex;
                const isLandmark = idx === 0 || idx === 7 || idx === 14 || idx === 21 || idx === 28;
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
