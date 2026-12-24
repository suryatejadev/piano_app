import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MidiConnectionStatus } from '../components/MidiConnectionStatus';
import type { UseMidiReturn } from '../hooks/useMidi';
import type { SessionRecord } from '../lib/statsService';
import { Clef, KeyMode } from '../types';
import {
  ensureRunningAudioContext,
  installGlobalAudioUnlockListeners,
  playSectionChime,
  unlockMobileAudio,
} from './audioSynth';
import { ChordsStage } from './ChordsStage';
import { EarStage } from './EarStage';
import { ScalesStage } from './ScalesStage';
import { SightReadingStage } from './SightReadingStage';
import type {
  StageStats,
  V2WorkoutSettings,
  WorkoutDurationMinutes,
  WorkoutSectionId,
} from './types';

interface SectionMeta {
  id: WorkoutSectionId;
  label: string;
  shortDesc: string;
  weight: number; // relative time share when all sections enabled
}

const WORKOUT_SECTIONS: SectionMeta[] = [
  {
    id: 'scales',
    label: 'Scales',
    shortDesc: '2-Octave Major & Minor · Modes · Chord Scales',
    weight: 0.2,
  },
  {
    id: 'sight-reading',
    label: 'Sight Reading',
    shortDesc: 'Stationary 2-bar musical words & optional beat',
    weight: 0.35,
  },
  {
    id: 'chords',
    label: 'Chords & Improv',
    shortDesc: 'Triads first · Cheatsheet · 7ths & Progressions',
    weight: 0.3,
  },
  {
    id: 'ear-training',
    label: 'Ear Training',
    shortDesc: 'Home-note relative pitch on MIDI piano',
    weight: 0.15,
  },
];

const DURATION_OPTIONS: WorkoutDurationMinutes[] = [10, 15, 30];

const createDefaultSettings = (showKeys: boolean): V2WorkoutSettings => ({
  showOnScreenKeyboard: showKeys,
  sightReading: {
    clef: Clef.TREBLE,
    keyRoot: 'C',
    keyMode: KeyMode.MAJOR,
    includeAccidentals: false,
    metronomeEnabled: false,
    bpm: 60,
    showWordHints: true,
    showAnswer: false,
  },
  chords: {
    includeSeventhChords: false,
    includeInversions: false,
    includeRomanNumerals: false,
    includeProgressions: false,
    includeAccidentals: false,
  },
  scales: {
    includeMajor: true,
    includeMinor: true,
    includeModes: false,
    includeChordScales: false,
    includeAccidentals: false,
  },
  ear: {
    includeThreeNoteCells: false,
    includeAccidentals: false,
  },
});

interface CompletedBlockSummary {
  section: WorkoutSectionId;
  label: string;
  correct: number;
  wrong: number;
  durationSeconds: number;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatShortAllocation(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

interface WorkoutViewProps {
  midi: UseMidiReturn;
  onSessionComplete: (record: SessionRecord) => void;
  isGuest: boolean;
}

export const WorkoutView: React.FC<WorkoutViewProps> = ({
  midi,
  onSessionComplete,
  isGuest,
}) => {
  const [durationMinutes, setDurationMinutes] = useState<WorkoutDurationMinutes>(15);
  const [enabledSections, setEnabledSections] = useState<WorkoutSectionId[]>([
    'scales',
    'sight-reading',
    'chords',
    'ear-training',
  ]);
  const [settings, setSettings] = useState<V2WorkoutSettings>(() =>
    createDefaultSettings(isGuest || !midi.isConnected),
  );

  const [phase, setPhase] = useState<'setup' | 'running' | 'summary'>('setup');
  const [stageIndex, setStageIndex] = useState(0);
  const [stageElapsed, setStageElapsed] = useState(0);
  const [stageStats, setStageStats] = useState<StageStats>({ correct: 0, wrong: 0 });
  const [completedBlocks, setCompletedBlocks] = useState<CompletedBlockSummary[]>([]);

  // Compute exact per-section second allocations normalized across enabled sections
  const stagePlan = useMemo(() => {
    const activeMeta = WORKOUT_SECTIONS.filter(s => enabledSections.includes(s.id));
    const totalWeight = activeMeta.reduce((sum, s) => sum + s.weight, 0) || 1;
    const totalSeconds = durationMinutes * 60;

    const prelim = activeMeta.slice(0, -1).map(meta => ({
      ...meta,
      allocatedSeconds: Math.max(30, Math.round((meta.weight / totalWeight) * totalSeconds)),
    }));
    const usedSeconds = prelim.reduce((sum, item) => sum + item.allocatedSeconds, 0);
    const lastMeta = activeMeta[activeMeta.length - 1];
    if (!lastMeta) return [];

    return [
      ...prelim,
      {
        ...lastMeta,
        allocatedSeconds: Math.max(30, totalSeconds - usedSeconds),
      },
    ];
  }, [durationMinutes, enabledSections]);

  // Mutable refs for clean timer transitions without stale closures
  const stagePlanRef = useRef(stagePlan);
  const stageIndexRef = useRef(stageIndex);
  const stageElapsedRef = useRef(stageElapsed);
  const stageStatsRef = useRef(stageStats);
  const summaryEnteredAtRef = useRef(0);

  useEffect(() => {
    stagePlanRef.current = stagePlan;
    stageIndexRef.current = stageIndex;
    stageElapsedRef.current = stageElapsed;
    stageStatsRef.current = stageStats;
  });

  const toggleSectionChip = (id: WorkoutSectionId) => {
    setEnabledSections(prev => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev; // Always keep at least 1 section active
        return prev.filter(item => item !== id);
      }
      // Preserve canonical workout order: Scales -> Sight Reading -> Chords -> Ear
      const nextSet = new Set([...prev, id]);
      return WORKOUT_SECTIONS.map(s => s.id).filter(sId => nextSet.has(sId));
    });
  };

  useEffect(() => {
    installGlobalAudioUnlockListeners();
  }, []);

  const startWorkout = useCallback(() => {
    unlockMobileAudio();
    void ensureRunningAudioContext();
    stageIndexRef.current = 0;
    stageElapsedRef.current = 0;
    stageStatsRef.current = { correct: 0, wrong: 0 };
    setStageIndex(0);
    setStageElapsed(0);
    setStageStats({ correct: 0, wrong: 0 });
    setCompletedBlocks([]);
    setPhase('running');
  }, []);

  const commitCurrentStage = useCallback(
    (elapsed: number): CompletedBlockSummary | null => {
      const plan = stagePlanRef.current;
      const curMeta = plan[stageIndexRef.current];
      if (!curMeta) return null;

      const stats = stageStatsRef.current;
      if (elapsed > 0 || stats.correct > 0 || stats.wrong > 0) {
        onSessionComplete({
          section: curMeta.id,
          correct_count: stats.correct,
          wrong_count: stats.wrong,
          duration_seconds: Math.max(1, elapsed),
        });
      }

      return {
        section: curMeta.id,
        label: curMeta.label,
        correct: stats.correct,
        wrong: stats.wrong,
        durationSeconds: elapsed,
      };
    },
    [onSessionComplete],
  );

  const advanceToNextStageOrFinish = useCallback(
    (elapsedForCurrent: number) => {
      const summaryItem = commitCurrentStage(elapsedForCurrent);
      if (summaryItem) {
        setCompletedBlocks(prev => [...prev, summaryItem]);
      }

      const plan = stagePlanRef.current;
      const nextIdx = stageIndexRef.current + 1;

      if (nextIdx < plan.length) {
        playSectionChime(false);
        stageIndexRef.current = nextIdx;
        stageElapsedRef.current = 0;
        stageStatsRef.current = { correct: 0, wrong: 0 };
        setStageIndex(nextIdx);
        setStageElapsed(0);
        setStageStats({ correct: 0, wrong: 0 });
      } else {
        playSectionChime(true);
        summaryEnteredAtRef.current = Date.now();
        setPhase('summary');
      }
    },
    [commitCurrentStage],
  );

  const finishWorkoutEarly = useCallback(() => {
    const summaryItem = commitCurrentStage(stageElapsedRef.current);
    if (summaryItem && (summaryItem.durationSeconds > 0 || summaryItem.correct > 0 || summaryItem.wrong > 0)) {
      setCompletedBlocks(prev => [...prev, summaryItem]);
    }
    playSectionChime(true);
    summaryEnteredAtRef.current = Date.now();
    setPhase('summary');
  }, [commitCurrentStage]);

  // 1-second workout stage clock
  useEffect(() => {
    if (phase !== 'running') return;

    const timerId = window.setInterval(() => {
      const plan = stagePlanRef.current;
      const curStage = plan[stageIndexRef.current];
      if (!curStage) return;

      const nextElapsed = stageElapsedRef.current + 1;
      if (nextElapsed >= curStage.allocatedSeconds) {
        advanceToNextStageOrFinish(curStage.allocatedSeconds);
      } else {
        stageElapsedRef.current = nextElapsed;
        setStageElapsed(nextElapsed);
      }
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [phase, advanceToNextStageOrFinish]);

  // Hands-free MIDI start from Setup or Summary screen!
  useEffect(() => {
    if (phase === 'running') return;

    const unsub = midi.onNote(() => {
      if (phase === 'summary' && Date.now() - summaryEnteredAtRef.current < 2000) {
        return; // Prevent trailing note at end of workout from immediately restarting
      }
      startWorkout();
    });
    return () => unsub();
  }, [midi, phase, startWorkout]);

  const handleRecordAttempt = useCallback((isCorrect: boolean) => {
    setStageStats(prev => {
      const next = {
        correct: prev.correct + (isCorrect ? 1 : 0),
        wrong: prev.wrong + (isCorrect ? 0 : 1),
      };
      stageStatsRef.current = next;
      return next;
    });
  }, []);

  const currentStage = stagePlan[stageIndex] ?? stagePlan[0];
  const stageRemaining = currentStage ? Math.max(0, currentStage.allocatedSeconds - stageElapsed) : 0;

  const totalRemaining = useMemo(() => {
    if (phase !== 'running') return durationMinutes * 60;
    let rem = stageRemaining;
    for (let i = stageIndex + 1; i < stagePlan.length; i++) {
      rem += stagePlan[i].allocatedSeconds;
    }
    return rem;
  }, [phase, durationMinutes, stageRemaining, stageIndex, stagePlan]);

  /* ─── 1. SETUP SCREEN (1-TAP LAUNCHER) ─── */
  if (phase === 'setup') {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-gradient-to-br from-slate-50 to-slate-100 py-8 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <MidiConnectionStatus
            isSupported={midi.isSupported}
            isConnected={midi.isConnected}
            selectedDevice={midi.selectedDevice}
            devices={midi.devices}
            error={midi.error}
            onConnect={midi.connect}
            onDisconnect={midi.disconnect}
            onRefresh={midi.refreshDevices}
          />

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-8">
            <div className="text-center">
              <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
                Daily Piano Workout
              </h1>
              <p className="text-sm text-slate-500 mt-1.5">
                Pick your time, toggle any sections, and keep your hands on the keys.
              </p>
            </div>

            {/* Duration Pills: 10 / 15 / 30 min */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 text-center">
                1. Choose Duration
              </label>
              <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                {DURATION_OPTIONS.map(mins => {
                  const active = durationMinutes === mins;
                  return (
                    <button
                      key={mins}
                      onClick={() => setDurationMinutes(mins)}
                      className={`py-3.5 px-4 rounded-xl font-bold text-base border-2 transition ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {mins} min
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section Toggle Cards (all ON by default) */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  2. Included Sections (tap to remove/add)
                </label>
                {enabledSections.length < WORKOUT_SECTIONS.length && (
                  <button
                    onClick={() => setEnabledSections(WORKOUT_SECTIONS.map(s => s.id))}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Select All
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {WORKOUT_SECTIONS.map(sec => {
                  const isEnabled = enabledSections.includes(sec.id);
                  const planned = stagePlan.find(p => p.id === sec.id);
                  return (
                    <button
                      key={sec.id}
                      onClick={() => toggleSectionChip(sec.id)}
                      className={`text-left p-4 rounded-xl border-2 transition flex items-start justify-between gap-3 ${
                        isEnabled
                          ? 'bg-blue-50/50 border-blue-500 text-slate-900'
                          : 'bg-slate-50 border-slate-200 text-slate-400 opacity-65 hover:opacity-90'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-sm flex items-center gap-2">
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center text-[11px] font-bold ${
                              isEnabled ? 'bg-blue-600 text-white' : 'bg-slate-200 text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          {sec.label}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 ml-6">{sec.shortDesc}</div>
                      </div>
                      {isEnabled && planned && (
                        <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
                          {formatShortAllocation(planned.allocatedSeconds)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* On-screen keyboard + Phone Sound Check */}
            <div className="flex flex-wrap items-center justify-center gap-4">
              <label className="inline-flex items-center gap-2.5 cursor-pointer text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={settings.showOnScreenKeyboard}
                  onChange={e =>
                    setSettings(prev => ({ ...prev, showOnScreenKeyboard: e.target.checked }))
                  }
                  className="w-4 h-4 rounded accent-slate-900"
                />
                <span>Show on-screen keyboard</span>
              </label>

              <button
                onClick={() => {
                  unlockMobileAudio();
                  playSectionChime(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
              >
                🔊 Test Phone Sound
              </button>
            </div>

            {/* Single-Tap Start CTA */}
            <div className="text-center space-y-2">
              <button
                onClick={startWorkout}
                className="w-full py-4 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-lg shadow-md transition"
              >
                Start {durationMinutes}-Minute Workout
              </button>
              <p className="text-xs text-slate-400">
                🎹 Or press any key on your MIDI piano to start immediately
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ─── 2. SUMMARY SCREEN ─── */
  if (phase === 'summary') {
    const totalPracticedSecs = completedBlocks.reduce((s, b) => s + b.durationSeconds, 0);
    const totalCorrect = completedBlocks.reduce((s, b) => s + b.correct, 0);
    const totalWrong = completedBlocks.reduce((s, b) => s + b.wrong, 0);
    const overallAcc =
      totalCorrect + totalWrong > 0
        ? Math.round((totalCorrect / (totalCorrect + totalWrong)) * 100)
        : 100;

    return (
      <div className="min-h-[calc(100vh-64px)] bg-gradient-to-br from-slate-50 to-slate-100 py-10 px-4">
        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-6 text-center">
          <div className="text-5xl">🎉</div>
          <div>
            <h2 className="text-3xl font-extrabold text-slate-900">Workout Complete!</h2>
            <p className="text-sm text-slate-500 mt-1">
              Total time: <b>{formatClock(totalPracticedSecs)}</b> · Accuracy: <b>{overallAcc}%</b>
            </p>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl text-left">
            {completedBlocks.map((block, i) => {
              const attempts = block.correct + block.wrong;
              const acc = attempts > 0 ? Math.round((block.correct / attempts) * 100) : 100;
              return (
                <div key={i} className="flex items-center justify-between px-4 py-3 text-sm">
                  <div>
                    <span className="font-bold text-slate-800">{block.label}</span>
                    <span className="text-xs text-slate-400 ml-2">
                      ({formatClock(block.durationSeconds)})
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <span className="text-emerald-600">{block.correct} correct</span>
                    <span className="text-red-500">{block.wrong} missed</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{acc}%</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={startWorkout}
              className="flex-1 py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition"
            >
              Repeat Workout
            </button>
            <button
              onClick={() => setPhase('setup')}
              className="flex-1 py-3 px-5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold transition"
            >
              Back to Workout Setup
            </button>
          </div>
          <p className="text-xs text-slate-400">Press any MIDI key to start again</p>
        </div>
      </div>
    );
  }

  /* ─── 3. RUNNING WORKOUT VIEW ─── */
  return (
    <div className="min-h-[calc(100vh-64px)] bg-gradient-to-br from-slate-50 to-slate-100 py-6 px-4">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Unified Workout Progress Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Section Timeline Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {stagePlan.map((st, idx) => {
                const isDone = idx < stageIndex;
                const isCurrent = idx === stageIndex;
                return (
                  <div
                    key={st.id}
                    className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 transition ${
                      isCurrent
                        ? 'bg-blue-600 text-white shadow-sm'
                        : isDone
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <span>{isDone ? '✓' : `${idx + 1}.`}</span>
                    <span>{st.label}</span>
                    {isCurrent && (
                      <span className="ml-1 px-1.5 py-0.2 bg-blue-700 rounded text-[11px]">
                        {formatClock(stageRemaining)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right Controls: Total Time, Stage Score, On-screen keys, Skip/Finish */}
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              <span className="text-slate-500">
                Workout Left: <b className="text-slate-800">{formatClock(totalRemaining)}</b>
              </span>
              <span className="text-emerald-600">✓ {stageStats.correct}</span>
              <span className="text-red-500">✗ {stageStats.wrong}</span>

              <button
                onClick={() =>
                  setSettings(prev => ({
                    ...prev,
                    showOnScreenKeyboard: !prev.showOnScreenKeyboard,
                  }))
                }
                className={`px-2.5 py-1 rounded-md border transition ${
                  settings.showOnScreenKeyboard
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                Keys
              </button>

              {stageIndex < stagePlan.length - 1 && (
                <button
                  onClick={() => advanceToNextStageOrFinish(stageElapsed)}
                  className="px-3 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                >
                  Next Section →
                </button>
              )}

              <button
                onClick={finishWorkoutEarly}
                className="px-3 py-1 rounded-md bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition"
              >
                Finish
              </button>
            </div>
          </div>

          {/* Stage progress bar */}
          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-blue-600 h-1.5 transition-all duration-500"
              style={{
                width: currentStage
                  ? `${Math.min(100, (stageElapsed / currentStage.allocatedSeconds) * 100)}%`
                  : '0%',
              }}
            />
          </div>
        </div>

        {/* Active Stage Body */}
        {currentStage?.id === 'scales' && (
          <ScalesStage
            midi={midi}
            settings={settings.scales}
            onUpdateSettings={patch =>
              setSettings(prev => ({ ...prev, scales: { ...prev.scales, ...patch } }))
            }
            showOnScreenKeyboard={settings.showOnScreenKeyboard}
            onRecordAttempt={handleRecordAttempt}
          />
        )}

        {currentStage?.id === 'sight-reading' && (
          <SightReadingStage
            midi={midi}
            settings={settings.sightReading}
            onUpdateSettings={patch =>
              setSettings(prev => ({
                ...prev,
                sightReading: { ...prev.sightReading, ...patch },
              }))
            }
            showOnScreenKeyboard={settings.showOnScreenKeyboard}
            onRecordAttempt={handleRecordAttempt}
          />
        )}

        {currentStage?.id === 'chords' && (
          <ChordsStage
            midi={midi}
            settings={settings.chords}
            onUpdateSettings={patch =>
              setSettings(prev => ({ ...prev, chords: { ...prev.chords, ...patch } }))
            }
            showOnScreenKeyboard={settings.showOnScreenKeyboard}
            onRecordAttempt={handleRecordAttempt}
          />
        )}

        {currentStage?.id === 'ear-training' && (
          <EarStage
            midi={midi}
            settings={settings.ear}
            onUpdateSettings={patch =>
              setSettings(prev => ({ ...prev, ear: { ...prev.ear, ...patch } }))
            }
            showOnScreenKeyboard={settings.showOnScreenKeyboard}
            onRecordAttempt={handleRecordAttempt}
          />
        )}
      </div>
    </div>
  );
};
