import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MidiNoteEvent } from '../types';
import type { UseMidiReturn } from '../hooks/useMidi';
import type { V2ScalesSettings } from './types';

const NATURAL_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const ACCIDENTAL_ROOTS = ['Db', 'Eb', 'F#', 'Ab', 'Bb'];
const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const CHROMATIC_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

type ScaleKind = 'major' | 'minor' | 'majorPent' | 'minorPent';

const SCALE_INTERVALS: Record<ScaleKind, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  majorPent: [0, 2, 4, 7, 9],
  minorPent: [0, 3, 5, 7, 10],
};

const SCALE_LABELS: Record<ScaleKind, string> = {
  major: 'Major Scale',
  minor: 'Natural Minor Scale',
  majorPent: 'Major Pentatonic',
  minorPent: 'Minor Pentatonic',
};

interface ScalePrompt {
  title: string;
  root: string;
  expectedPitchClasses: number[];
  ascLength: number;
}

function rootToPitchClass(root: string): number {
  const s = CHROMATIC_SHARP.indexOf(root);
  if (s !== -1) return s;
  return Math.max(0, CHROMATIC_FLAT.indexOf(root));
}

function generateScalePrompt(settings: V2ScalesSettings, prevTitle?: string): ScalePrompt {
  const roots = [...NATURAL_ROOTS];
  if (settings.includeAccidentals) roots.push(...ACCIDENTAL_ROOTS);

  const kinds: ScaleKind[] = ['major'];
  if (settings.includeMinor) kinds.push('minor');
  if (settings.includePentatonic) {
    kinds.push('majorPent');
    if (settings.includeMinor) kinds.push('minorPent');
  }

  for (let attempt = 0; attempt < 15; attempt++) {
    const root = roots[Math.floor(Math.random() * roots.length)];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const title = `${root} ${SCALE_LABELS[kind]}`;
    if (title === prevTitle && (roots.length > 1 || kinds.length > 1) && attempt < 14) continue;

    const rootPc = rootToPitchClass(root);
    const intervals = SCALE_INTERVALS[kind];
    const ascending = [...intervals.map(semi => (rootPc + semi) % 12), rootPc];
    const descending = [...ascending].reverse().slice(1);
    return {
      title,
      root,
      expectedPitchClasses: [...ascending, ...descending],
      ascLength: ascending.length,
    };
  }

  return {
    title: 'C Major Scale',
    root: 'C',
    expectedPitchClasses: [0, 2, 4, 5, 7, 9, 11, 0, 11, 9, 7, 5, 4, 2, 0],
    ascLength: 8,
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
  const [completedCount, setCompletedCount] = useState(0);
  const [wrongFlash, setWrongFlash] = useState(false);

  const promptRef = useRef(prompt);
  const stepIndexRef = useRef(stepIndex);
  const settingsRef = useRef(settings);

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
    setPrompt(fresh);
    setStepIndex(0);
    setWrongFlash(false);
  }, []);

  const handleInputPitchClass = useCallback(
    (pc: number) => {
      const cur = promptRef.current;
      const idx = stepIndexRef.current;
      const expectedPc = cur.expectedPitchClasses[idx];

      if (pc === expectedPc) {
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
      } else {
        setWrongFlash(true);
        onRecordAttempt(false);
      }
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
      handleInputPitchClass(event.noteNumber % 12);
    });
    return () => unsub();
  }, [midi, handleInputPitchClass, nextScale]);

  const toggleSetting = (patch: Partial<V2ScalesSettings>) => {
    const merged = { ...settings, ...patch };
    onUpdateSettings(patch);
    nextScale(merged);
  };

  const progressPct =
    prompt.expectedPitchClasses.length > 0
      ? Math.round((stepIndex / prompt.expectedPitchClasses.length) * 100)
      : 0;

  return (
    <div className="space-y-4">
      {/* Compact Warmup Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => toggleSetting({ includeMinor: !settings.includeMinor })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeMinor
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Minor Scales
          </button>
          <button
            onClick={() => toggleSetting({ includePentatonic: !settings.includePentatonic })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includePentatonic
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Pentatonic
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

        <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
          <span>
            Completed: <span className="text-emerald-600">{completedCount}</span>
          </span>
          <button
            onClick={() => nextScale()}
            className="px-3 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            Skip (or C1)
          </button>
        </div>
      </div>

      {/* Main Scale Prompt Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-sm text-center">
        <div className="text-xs uppercase tracking-wider font-semibold text-slate-400 mb-2">
          Warmup · Ascending &amp; Descending
        </div>
        <div className="text-4xl font-bold text-slate-900 mb-3">{prompt.title}</div>
        <div className="text-sm text-slate-500 mb-6">
          {stepIndex < prompt.ascLength ? '↑ Ascending' : '↓ Descending'} · Step {stepIndex + 1} of{' '}
          {prompt.expectedPitchClasses.length}
        </div>

        {/* Step dots (no note names shown — pure active recall!) */}
        <div className="flex flex-wrap justify-center gap-2 mb-6">
          {prompt.expectedPitchClasses.map((_, idx) => {
            const isDone = idx < stepIndex;
            const isCurrent = idx === stepIndex;
            const isPeak = idx === prompt.ascLength - 1;
            return (
              <div
                key={idx}
                className={`h-3 rounded-full transition-all ${
                  isPeak ? 'w-5' : 'w-3'
                } ${
                  isDone
                    ? 'bg-emerald-500'
                    : isCurrent
                      ? wrongFlash
                        ? 'bg-red-500 scale-125'
                        : 'bg-blue-600 scale-125'
                      : 'bg-slate-200'
                }`}
              />
            );
          })}
        </div>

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
                onClick={() => handleInputPitchClass(pc)}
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
