import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MidiNoteEvent } from '../types';
import type { UseMidiReturn } from '../hooks/useMidi';
import {
  ensureRunningAudioContext,
  isAudioReady,
  schedulePianoTone,
  unlockMobileAudio,
} from './audioSynth';
import type { V2EarSettings } from './types';

const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const MAJOR_SCALE_SEMIS = [0, 2, 4, 5, 7, 9, 11];

const HOME_ROOTS: Array<{ name: string; midi: number }> = [
  { name: 'C4', midi: 60 },
  { name: 'F4', midi: 65 },
  { name: 'G4', midi: 67 },
  { name: 'D4', midi: 62 },
];

interface EarPrompt {
  homeName: string;
  homeMidi: number;
  targetMidis: number[]; // 2 or 3 notes starting from or anchored to homeMidi
}

function createEarPrompt(
  settings: V2EarSettings,
  solvedCount: number,
  fixedHome?: { name: string; midi: number },
): EarPrompt {
  // Keep same home key for 5 exercises in a row so relative pitch builds strongly!
  const home = fixedHome ?? HOME_ROOTS[Math.floor(Math.random() * HOME_ROOTS.length)];
  const maxStepSpan = solvedCount < 3 ? 4 : solvedCount < 7 ? 7 : 11;

  const candidateOffsets = settings.includeAccidentals
    ? Array.from({ length: maxStepSpan + 1 }, (_, i) => i)
    : MAJOR_SCALE_SEMIS.filter(s => s <= maxStepSpan);

  const nonZero = candidateOffsets.filter(s => s > 0);
  const secondSemi = nonZero[Math.floor(Math.random() * nonZero.length)] ?? 2;

  if (!settings.includeThreeNoteCells) {
    // 2-note cell: Home -> Target
    return {
      homeName: home.name,
      homeMidi: home.midi,
      targetMidis: [home.midi, home.midi + secondSemi],
    };
  }

  // 3-note musical cell: Home -> Target 1 -> Target 2 (stepwise or triad neighbor)
  const thirdPool = candidateOffsets.filter(s => s !== secondSemi && Math.abs(s - secondSemi) <= 4);
  const thirdSemi =
    thirdPool.length > 0
      ? thirdPool[Math.floor(Math.random() * thirdPool.length)]
      : 0;

  return {
    homeName: home.name,
    homeMidi: home.midi,
    targetMidis: [home.midi, home.midi + secondSemi, home.midi + thirdSemi],
  };
}

interface EarStageProps {
  midi: UseMidiReturn;
  settings: V2EarSettings;
  onUpdateSettings: (patch: Partial<V2EarSettings>) => void;
  showOnScreenKeyboard: boolean;
  onRecordAttempt: (isCorrect: boolean) => void;
}

export const EarStage: React.FC<EarStageProps> = ({
  midi,
  settings,
  onUpdateSettings,
  showOnScreenKeyboard,
  onRecordAttempt,
}) => {
  const [solvedCount, setSolvedCount] = useState(0);
  const [prompt, setPrompt] = useState<EarPrompt>(() => createEarPrompt(settings, 0, HOME_ROOTS[0]));
  const [matchedCount, setMatchedCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(() => isAudioReady());
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' | 'info' }>({
    text: '',
    tone: 'info',
  });

  const promptRef = useRef(prompt);
  const matchedRef = useRef(matchedCount);
  const solvedRef = useRef(solvedCount);
  const settingsRef = useRef(settings);
  const lastMatchedNoteRef = useRef<{ pc: number; time: number }>({ pc: -1, time: 0 });

  useEffect(() => {
    promptRef.current = prompt;
    matchedRef.current = matchedCount;
    solvedRef.current = solvedCount;
    settingsRef.current = settings;
  });

  const playPromptAudio = useCallback(async (targetPrompt: EarPrompt) => {
    const ctx = await ensureRunningAudioContext();
    if (!ctx || ctx.state !== 'running') {
      setAudioUnlocked(false);
      return;
    }

    setAudioUnlocked(true);
    setIsPlaying(true);
    const start = ctx.currentTime + 0.06;
    const spacing = 0.62;

    targetPrompt.targetMidis.forEach((m, idx) => {
      schedulePianoTone(ctx, m, start + idx * spacing, 0.68, 0.6);
    });

    window.setTimeout(() => {
      setIsPlaying(false);
    }, targetPrompt.targetMidis.length * spacing * 1000 + 180);
  }, []);

  // Auto-play initial phrase when Ear stage mounts
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void playPromptAudio(promptRef.current);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [playPromptAudio]);

  const advanceExercise = useCallback(
    (nextSettings?: V2EarSettings) => {
      const s = nextSettings ?? settingsRef.current;
      const nextSolved = solvedRef.current;
      const rotateHome = nextSolved > 0 && nextSolved % 5 === 0;
      const fixedHome = rotateHome
        ? undefined
        : { name: promptRef.current.homeName, midi: promptRef.current.homeMidi };

      const fresh = createEarPrompt(s, nextSolved, fixedHome);
      promptRef.current = fresh;
      matchedRef.current = 0;
      setPrompt(fresh);
      setMatchedCount(0);
      setFeedback({
        text: rotateHome ? `New Home Note: ${fresh.homeName}! Listening...` : '',
        tone: 'info',
      });
      void playPromptAudio(fresh);
    },
    [playPromptAudio],
  );

  const handleNoteInput = useCallback(
    (midiOrPc: number, isFullMidi: boolean) => {
      // C1 (MIDI 24) replays the phrase hands-free!
      if (isFullMidi && midiOrPc === 24) {
        void playPromptAudio(promptRef.current);
        return;
      }

      const cur = promptRef.current;
      const idx = matchedRef.current;
      const expectedMidi = cur.targetMidis[idx];
      if (expectedMidi === undefined) return;

      const playedPc = ((midiOrPc % 12) + 12) % 12;
      const expectedPc = expectedMidi % 12;
      const now = Date.now();

      if (playedPc === expectedPc) {
        lastMatchedNoteRef.current = { pc: playedPc, time: now };
        const nextIdx = idx + 1;
        if (nextIdx >= cur.targetMidis.length) {
          const updatedSolved = solvedRef.current + 1;
          solvedRef.current = updatedSolved;
          setSolvedCount(updatedSolved);
          onRecordAttempt(true);
          const names = cur.targetMidis.map(m => CHROMATIC_SHARP[m % 12]).join(' → ');
          setFeedback({ text: `Spot on! (${names})`, tone: 'ok' });

          window.setTimeout(() => {
            advanceExercise();
          }, 550);
        } else {
          matchedRef.current = nextIdx;
          setMatchedCount(nextIdx);
          setFeedback({ text: `Good (${nextIdx}/${cur.targetMidis.length})`, tone: 'info' });
        }
      } else {
        if (
          isFullMidi &&
          playedPc === lastMatchedNoteRef.current.pc &&
          now - lastMatchedNoteRef.current.time < 300
        ) {
          return;
        }
        matchedRef.current = 0;
        setMatchedCount(0);
        onRecordAttempt(false);
        setFeedback({
          text: `Missed — start again from Home Note ${cur.homeName} (tap Replay or press C1)`,
          tone: 'err',
        });
      }
    },
    [advanceExercise, onRecordAttempt, playPromptAudio],
  );

  useEffect(() => {
    const unsub = midi.onNote((event: MidiNoteEvent) => {
      handleNoteInput(event.noteNumber, true);
    });
    return () => unsub();
  }, [midi, handleNoteInput]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        void playPromptAudio(promptRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playPromptAudio]);

  const toggleSetting = (patch: Partial<V2EarSettings>) => {
    const merged = { ...settings, ...patch };
    onUpdateSettings(patch);
    advanceExercise(merged);
  };

  return (
    <div className="space-y-4">
      {/* Compact Ear Training Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => toggleSetting({ includeThreeNoteCells: !settings.includeThreeNoteCells })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeThreeNoteCells
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            {settings.includeThreeNoteCells ? '3-Note Phrases' : '2-Note Intervals'}
          </button>
          <button
            onClick={() => toggleSetting({ includeAccidentals: !settings.includeAccidentals })}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.includeAccidentals
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Chromatic Notes
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
          <span>
            Solved: <span className="text-emerald-600">{solvedCount}</span>
          </span>
          <button
            onClick={() => {
              unlockMobileAudio();
              void playPromptAudio(prompt);
            }}
            disabled={isPlaying}
            className="px-3 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white transition disabled:opacity-50"
          >
            {isPlaying ? 'Playing...' : '🔊 Replay (Space / C1)'}
          </button>
          <button
            onClick={() => {
              unlockMobileAudio();
              advanceExercise();
            }}
            className="px-3 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            Skip
          </button>
        </div>
      </div>

      {!audioUnlocked && (
        <button
          onClick={() => {
            unlockMobileAudio();
            void playPromptAudio(prompt);
          }}
          className="w-full py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-sm shadow-md transition"
        >
          🔊 Tap Screen Once to Enable Phone Audio &amp; Play Exercise
        </button>
      )}

      {/* Main Call & Response Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-sm text-center">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold mb-4">
          🎹 Home Note (Note 1): {prompt.homeName}
        </div>

        <div className="text-3xl font-bold text-slate-900 mb-2">
          Hear &amp; Play Back on Your Piano
        </div>
        <div className="text-sm text-slate-500 mb-6">
          First note is always <b>{prompt.homeName}</b>. Play all {prompt.targetMidis.length} notes in order.
        </div>

        {/* Visual note slots */}
        <div className="flex justify-center gap-3 mb-6">
          {prompt.targetMidis.map((_, idx) => {
            const done = idx < matchedCount;
            const active = idx === matchedCount;
            return (
              <div
                key={idx}
                className={`w-16 h-16 rounded-xl border-2 flex flex-col items-center justify-center font-bold transition ${
                  done
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                    : active
                      ? 'bg-blue-50 border-blue-500 text-blue-700 scale-105'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <span className="text-xs uppercase">Note {idx + 1}</span>
                <span className="text-lg">
                  {idx === 0 ? prompt.homeName.replace(/\d/, '') : done ? '✓' : '?'}
                </span>
              </div>
            );
          })}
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
                onClick={() => handleNoteInput(60 + pc, false)}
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
