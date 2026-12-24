import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MidiNoteEvent } from '../types';
import type { UseMidiReturn } from '../hooks/useMidi';
import { CheatsheetModal } from './CheatsheetModal';
import type { V2ChordsSettings } from './types';

const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const CHROMATIC_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NATURAL_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const ACCIDENTAL_ROOTS = ['Db', 'Eb', 'F#', 'Ab', 'Bb'];
const FLAT_PREF_ROOTS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db']);

type ChordQuality = 'major' | 'minor' | 'dom7' | 'maj7' | 'min7';
type InversionType = 'any' | 'root' | 'first' | 'second';

interface ChordStep {
  label: string;
  pitchClasses: number[]; // [root, 3rd, 5th, (7th)]
  inversion: InversionType;
  expectedBassPc?: number;
}

interface ChordPrompt {
  id: string;
  headline: string;
  subline: string;
  revealHint: string;
  steps: ChordStep[];
}

function rootToPc(root: string): number {
  const s = CHROMATIC_SHARP.indexOf(root);
  if (s !== -1) return s;
  return Math.max(0, CHROMATIC_FLAT.indexOf(root));
}

function pcToName(pc: number, useFlats: boolean): string {
  const idx = ((pc % 12) + 12) % 12;
  return useFlats ? CHROMATIC_FLAT[idx] : CHROMATIC_SHARP[idx];
}

function buildChordPcs(rootPc: number, quality: ChordQuality): number[] {
  switch (quality) {
    case 'major':
      return [rootPc, (rootPc + 4) % 12, (rootPc + 7) % 12];
    case 'minor':
      return [rootPc, (rootPc + 3) % 12, (rootPc + 7) % 12];
    case 'dom7':
      return [rootPc, (rootPc + 4) % 12, (rootPc + 7) % 12, (rootPc + 10) % 12];
    case 'maj7':
      return [rootPc, (rootPc + 4) % 12, (rootPc + 7) % 12, (rootPc + 11) % 12];
    case 'min7':
      return [rootPc, (rootPc + 3) % 12, (rootPc + 7) % 12, (rootPc + 10) % 12];
  }
}

function chordDisplayName(root: string, quality: ChordQuality): string {
  switch (quality) {
    case 'major':
      return `${root} major`;
    case 'minor':
      return `${root} minor`;
    case 'dom7':
      return `${root}7`;
    case 'maj7':
      return `${root}maj7`;
    case 'min7':
      return `${root}m7`;
  }
}

function generateChordPrompt(settings: V2ChordsSettings, prevId?: string): ChordPrompt {
  for (let attempt = 0; attempt < 15; attempt++) {
    const prompt = generateChordPromptInner(settings);
    if (prompt.id !== prevId || attempt === 14) return prompt;
  }
  return generateChordPromptInner(settings);
}

function generateChordPromptInner(settings: V2ChordsSettings): ChordPrompt {
  const roots = [...NATURAL_ROOTS];
  if (settings.includeAccidentals) roots.push(...ACCIDENTAL_ROOTS);
  const root = roots[Math.floor(Math.random() * roots.length)];
  const rootPc = rootToPc(root);
  const useFlats = FLAT_PREF_ROOTS.has(root);

  const modes: Array<'single' | 'roman' | 'progression'> = ['single', 'single'];
  if (settings.includeRomanNumerals) modes.push('roman');
  if (settings.includeProgressions) modes.push('progression');
  const chosenMode = modes[Math.floor(Math.random() * modes.length)];

  if (chosenMode === 'progression') {
    const isPop = Math.random() < 0.45;
    if (isPop) {
      // I -> V -> vi -> IV in chosen major key
      const iPc = rootPc;
      const vPc = (rootPc + 7) % 12;
      const viPc = (rootPc + 9) % 12;
      const ivPc = (rootPc + 5) % 12;
      const steps: ChordStep[] = [
        { label: pcToName(iPc, useFlats), pitchClasses: buildChordPcs(iPc, 'major'), inversion: 'any' },
        { label: pcToName(vPc, useFlats), pitchClasses: buildChordPcs(vPc, 'major'), inversion: 'any' },
        { label: `${pcToName(viPc, useFlats)}m`, pitchClasses: buildChordPcs(viPc, 'minor'), inversion: 'any' },
        { label: pcToName(ivPc, useFlats), pitchClasses: buildChordPcs(ivPc, 'major'), inversion: 'any' },
      ];
      return {
        id: `prog-pop-${root}`,
        headline: `I – V – vi – IV in ${root}`,
        subline: 'Use smooth voice leading (closest inversion)',
        revealHint: steps.map(s => s.label).join(' → '),
        steps,
      };
    }

    // ii -> V7 -> I in chosen major key
    const iiPc = (rootPc + 2) % 12;
    const vPc = (rootPc + 7) % 12;
    const vQual: ChordQuality = settings.includeSeventhChords ? 'dom7' : 'major';
    const iiQual: ChordQuality = settings.includeSeventhChords ? 'min7' : 'minor';
    const iQual: ChordQuality = settings.includeSeventhChords ? 'maj7' : 'major';
    const steps: ChordStep[] = [
      {
        label: chordDisplayName(pcToName(iiPc, useFlats), iiQual),
        pitchClasses: buildChordPcs(iiPc, iiQual),
        inversion: 'any',
      },
      {
        label: chordDisplayName(pcToName(vPc, useFlats), vQual),
        pitchClasses: buildChordPcs(vPc, vQual),
        inversion: 'any',
      },
      {
        label: chordDisplayName(root, iQual),
        pitchClasses: buildChordPcs(rootPc, iQual),
        inversion: 'any',
      },
    ];
    return {
      id: `prog-251-${root}-${vQual}`,
      headline: `ii – V – I in ${root}`,
      subline: 'Play each chord cleanly to advance',
      revealHint: steps.map(s => s.label).join(' → '),
      steps,
    };
  }

  if (chosenMode === 'roman') {
    // Active recall of diatonic harmony in key!
    const degrees: Array<{ numeral: string; semi: number; quality: ChordQuality }> = [
      { numeral: 'ii', semi: 2, quality: 'minor' },
      { numeral: 'iii', semi: 4, quality: 'minor' },
      { numeral: 'IV', semi: 5, quality: 'major' },
      { numeral: 'V', semi: 7, quality: settings.includeSeventhChords ? 'dom7' : 'major' },
      { numeral: 'vi', semi: 9, quality: 'minor' },
    ];
    const deg = degrees[Math.floor(Math.random() * degrees.length)];
    const targetPc = (rootPc + deg.semi) % 12;
    const targetRoot = pcToName(targetPc, useFlats);
    const chordName = chordDisplayName(targetRoot, deg.quality);
    const pcs = buildChordPcs(targetPc, deg.quality);
    const noteNames = pcs.map(p => pcToName(p, FLAT_PREF_ROOTS.has(targetRoot))).join(' – ');

    return {
      id: `roman-${deg.numeral}-${root}`,
      headline: `${deg.numeral}${deg.quality === 'dom7' ? '7' : ''} chord in ${root} major`,
      subline: 'Recall the diatonic chord and play its tones',
      revealHint: `${chordName} (${noteNames})`,
      steps: [{ label: chordName, pitchClasses: pcs, inversion: 'any' }],
    };
  }

  // Single chord (with optional inversion requirement)
  const qualities: ChordQuality[] = ['major', 'minor'];
  if (settings.includeSeventhChords) {
    qualities.push('dom7', 'maj7', 'min7');
  }
  const quality = qualities[Math.floor(Math.random() * qualities.length)];
  const pcs = buildChordPcs(rootPc, quality);
  const name = chordDisplayName(root, quality);

  let inversion: InversionType = 'any';
  let expectedBassPc: number | undefined;
  let invText = 'Any voicing / inversion';

  if (settings.includeInversions && pcs.length === 3 && Math.random() < 0.55) {
    const invOptions: Array<{ inv: InversionType; idx: number; label: string }> = [
      { inv: 'root', idx: 0, label: 'Root Position' },
      { inv: 'first', idx: 1, label: `1st Inversion (${pcToName(pcs[1], useFlats)} on bottom)` },
      { inv: 'second', idx: 2, label: `2nd Inversion (${pcToName(pcs[2], useFlats)} on bottom)` },
    ];
    const chosen = invOptions[Math.floor(Math.random() * invOptions.length)];
    inversion = chosen.inv;
    expectedBassPc = pcs[chosen.idx];
    invText = chosen.label;
  }

  const noteNames = pcs.map(p => pcToName(p, useFlats)).join(' – ');

  return {
    id: `chord-${name}-${inversion}`,
    headline: name,
    subline: invText,
    revealHint: `${name}: ${noteNames}`,
    steps: [{ label: name, pitchClasses: pcs, inversion, expectedBassPc }],
  };
}

interface ChordsStageProps {
  midi: UseMidiReturn;
  settings: V2ChordsSettings;
  onUpdateSettings: (patch: Partial<V2ChordsSettings>) => void;
  showOnScreenKeyboard: boolean;
  onRecordAttempt: (isCorrect: boolean) => void;
}

export const ChordsStage: React.FC<ChordsStageProps> = ({
  midi,
  settings,
  onUpdateSettings,
  showOnScreenKeyboard,
  onRecordAttempt,
}) => {
  const [prompt, setPrompt] = useState<ChordPrompt>(() => generateChordPrompt(settings));
  const [stepIdx, setStepIdx] = useState(0);
  const [enteredCount, setEnteredCount] = useState(0);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' | 'info' }>({
    text: '',
    tone: 'info',
  });
  const [completedChords, setCompletedChords] = useState(0);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);

  // Spaced-repetition short-term retry queue for missed/slow cards (>4.5s)
  const retryQueueRef = useRef<Array<{ card: ChordPrompt; dueIn: number }>>([]);
  const cardShownAtRef = useRef<number>(0);
  const enteredMidisRef = useRef<number[]>([]);
  const lastCompletedChordRef = useRef<{ pcs: Set<number>; time: number }>({
    pcs: new Set(),
    time: 0,
  });

  const promptRef = useRef(prompt);
  const stepIdxRef = useRef(stepIdx);
  const settingsRef = useRef(settings);

  useEffect(() => {
    promptRef.current = prompt;
    stepIdxRef.current = stepIdx;
    settingsRef.current = settings;
  });

  useEffect(() => {
    cardShownAtRef.current = Date.now();
  }, [prompt]);

  const pickNextPrompt = useCallback((customSettings?: V2ChordsSettings) => {
    const s = customSettings ?? settingsRef.current;

    // Decrement retry queue counters and pull any card whose dueIn reached 0
    retryQueueRef.current = retryQueueRef.current.map(item => ({
      ...item,
      dueIn: item.dueIn - 1,
    }));
    const readyIdx = retryQueueRef.current.findIndex(item => item.dueIn <= 0);
    let next: ChordPrompt;
    if (readyIdx !== -1 && !customSettings) {
      next = retryQueueRef.current[readyIdx].card;
      retryQueueRef.current.splice(readyIdx, 1);
    } else {
      next = generateChordPrompt(s, promptRef.current.id);
    }

    enteredMidisRef.current = [];
    stepIdxRef.current = 0;
    promptRef.current = next;
    setPrompt(next);
    setStepIdx(0);
    setEnteredCount(0);
    setFeedback({ text: '', tone: 'info' });
  }, []);

  const scheduleWeakCardRetry = (card: ChordPrompt) => {
    if (!retryQueueRef.current.some(item => item.card.id === card.id)) {
      retryQueueRef.current.push({ card, dueIn: 3 });
    }
  };

  const registerMidiNote = useCallback(
    (midiNumber: number, isMidiHardware: boolean) => {
      // C1 skip shortcut
      if (isMidiHardware && midiNumber === 24) {
        pickNextPrompt();
        return;
      }

      const curPrompt = promptRef.current;
      const curStep = curPrompt.steps[stepIdxRef.current];
      if (!curStep) return;

      const pc = ((midiNumber % 12) + 12) % 12;
      const now = Date.now();

      if (!curStep.pitchClasses.includes(pc)) {
        // Absorb trailing second-hand chord fingers within 350ms after completing previous step
        if (
          isMidiHardware &&
          lastCompletedChordRef.current.pcs.has(pc) &&
          now - lastCompletedChordRef.current.time < 350
        ) {
          return;
        }
        enteredMidisRef.current = [];
        setEnteredCount(0);
        onRecordAttempt(false);
        scheduleWeakCardRetry(curPrompt);
        setFeedback({
          text: `Not in chord (${CHROMATIC_SHARP[pc]}) · Answer: ${curPrompt.revealHint}`,
          tone: 'err',
        });
        return;
      }

      // Add note if its pitch class isn't already collected for this chord strike
      const existingPcs = new Set(enteredMidisRef.current.map(m => m % 12));
      if (!existingPcs.has(pc)) {
        enteredMidisRef.current.push(midiNumber);
      }

      const uniqueCount = new Set(enteredMidisRef.current.map(m => m % 12)).size;
      setEnteredCount(uniqueCount);

      if (uniqueCount < curStep.pitchClasses.length) {
        setFeedback({
          text: `${uniqueCount}/${curStep.pitchClasses.length} chord tones`,
          tone: 'info',
        });
        return;
      }

      // Check inversion bass note if MIDI hardware was used and a specific inversion was requested
      if (isMidiHardware && curStep.expectedBassPc !== undefined) {
        const lowestMidi = Math.min(...enteredMidisRef.current);
        const lowestPc = lowestMidi % 12;
        if (lowestPc !== curStep.expectedBassPc) {
          enteredMidisRef.current = [];
          setEnteredCount(0);
          onRecordAttempt(false);
          scheduleWeakCardRetry(curPrompt);
          setFeedback({
            text: `Right notes, wrong inversion! Put ${CHROMATIC_SHARP[curStep.expectedBassPc]} at the bottom.`,
            tone: 'err',
          });
          return;
        }
      }

      // Current chord step succeeded!
      lastCompletedChordRef.current = {
        pcs: new Set(curStep.pitchClasses),
        time: now,
      };
      enteredMidisRef.current = [];
      setEnteredCount(0);

      if (stepIdxRef.current < curPrompt.steps.length - 1) {
        const nextStep = stepIdxRef.current + 1;
        stepIdxRef.current = nextStep;
        setStepIdx(nextStep);
        setFeedback({
          text: `Good! Next: ${curPrompt.steps[nextStep].label}`,
          tone: 'ok',
        });
        return;
      }

      // Whole card completed! Check response latency for active-recall SRS
      const responseMs = Date.now() - cardShownAtRef.current;
      if (responseMs > 5000 && curPrompt.steps.length === 1) {
        scheduleWeakCardRetry(curPrompt);
      }

      onRecordAttempt(true);
      setCompletedChords(c => c + 1);
      setFeedback({ text: `Correct! (${curPrompt.revealHint})`, tone: 'ok' });

      window.setTimeout(() => {
        pickNextPrompt();
      }, 380);
    },
    [onRecordAttempt, pickNextPrompt],
  );

  useEffect(() => {
    const unsub = midi.onNote((event: MidiNoteEvent) => {
      registerMidiNote(event.noteNumber, true);
    });
    return () => unsub();
  }, [midi, registerMidiNote]);

  const toggleSetting = (patch: Partial<V2ChordsSettings>) => {
    const merged = { ...settings, ...patch };
    onUpdateSettings(patch);
    pickNextPrompt(merged);
  };

  return (
    <div className="space-y-4">
      <CheatsheetModal
        open={cheatsheetOpen}
        onClose={() => setCheatsheetOpen(false)}
        initialTab="chords"
      />

      {/* Inline Chords & Improv Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Add:
          </span>
          <button
            onClick={() => toggleSetting({ includeInversions: !settings.includeInversions })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeInversions
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Inversions
          </button>
          <button
            onClick={() => toggleSetting({ includeProgressions: !settings.includeProgressions })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeProgressions
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Progressions
          </button>
          <button
            onClick={() => toggleSetting({ includeRomanNumerals: !settings.includeRomanNumerals })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeRomanNumerals
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Roman Numerals
          </button>
          <button
            onClick={() => toggleSetting({ includeSeventhChords: !settings.includeSeventhChords })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeSeventhChords
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            7th Chords
          </button>
          <button
            onClick={() => toggleSetting({ includeAccidentals: !settings.includeAccidentals })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeAccidentals
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            All 12 Keys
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
            Solved: <span className="text-emerald-600">{completedChords}</span>
          </span>
          <button
            onClick={() => pickNextPrompt()}
            className="px-3 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            Next
          </button>
        </div>
      </div>

      {/* Main Prompt Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-sm text-center">
        <div className="text-4xl font-bold text-slate-900 mb-2">{prompt.headline}</div>
        <div className="text-sm text-slate-500 mb-6">{prompt.subline}</div>

        {/* Progression step pills when playing ii-V-I or I-V-vi-IV */}
        {prompt.steps.length > 1 && (
          <div className="flex flex-wrap justify-center gap-2 mb-6">
            {prompt.steps.map((st, i) => (
              <div
                key={i}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  i < stepIdx
                    ? 'bg-emerald-100 text-emerald-700'
                    : i === stepIdx
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-400'
                }`}
              >
                Step {i + 1}: {st.label}
              </div>
            ))}
          </div>
        )}

        {/* Chord-tone slots */}
        <div className="flex justify-center gap-2 mb-5">
          {prompt.steps[stepIdx]?.pitchClasses.map((_, idx) => (
            <div
              key={idx}
              className={`w-8 h-2.5 rounded-full transition ${
                idx < enteredCount ? 'bg-blue-600' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        <div className="min-h-[24px] text-sm font-semibold">
          {feedback.text && (
            <span
              className={
                feedback.tone === 'ok'
                  ? 'text-emerald-600'
                  : feedback.tone === 'err'
                    ? 'text-red-600'
                    : 'text-slate-600'
              }
            >
              {feedback.text}
            </span>
          )}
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
                onClick={() => registerMidiNote(60 + pc, false)}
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
