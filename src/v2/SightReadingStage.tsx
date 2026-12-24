import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MidiNoteEvent, Note } from '../types';
import { Clef } from '../types';
import type { UseMidiReturn } from '../hooks/useMidi';
import { keyUsesFlats, midiToNote } from '../utils/midiNoteMap';
import { playMetronomeTick } from './audioSynth';
import { buildScaleMidiPool, generatePhrase, V2_KEY_OPTIONS } from './phraseGenerator';
import { PhraseStaffDisplay } from './PhraseStaffDisplay';
import type { PhraseNoteStatus } from './PhraseStaffDisplay';
import type { V2SightReadingSettings } from './types';

interface SightReadingStageProps {
  midi: UseMidiReturn;
  settings: V2SightReadingSettings;
  onUpdateSettings: (patch: Partial<V2SightReadingSettings>) => void;
  showOnScreenKeyboard: boolean;
  onRecordAttempt: (isCorrect: boolean) => void;
}

export const SightReadingStage: React.FC<SightReadingStageProps> = ({
  midi,
  settings,
  onUpdateSettings,
  showOnScreenKeyboard,
  onRecordAttempt,
}) => {
  const [phrase, setPhrase] = useState(() => generatePhrase(settings));
  const [activeIndex, setActiveIndex] = useState(0);
  const [statuses, setStatuses] = useState<PhraseNoteStatus[]>(() => new Array(8).fill('pending'));
  const [countInBeat, setCountInBeat] = useState<number | null>(
    settings.timingMode === 'pulse' ? 1 : null,
  );
  const [wrongPlayedNote, setWrongPlayedNote] = useState<Note | null>(null);
  const [phrasesCompleted, setPhrasesCompleted] = useState(0);
  const [cleanStreak, setCleanStreak] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');

  // Mutable ref mirrors for clean beat-tick and MIDI closures without stale state
  const phraseRef = useRef(phrase);
  const activeIndexRef = useRef(activeIndex);
  const statusesRef = useRef(statuses);
  const countInRef = useRef(countInBeat);
  const beatAnsweredRef = useRef(false);
  const settingsRef = useRef(settings);

  useEffect(() => {
    phraseRef.current = phrase;
    activeIndexRef.current = activeIndex;
    statusesRef.current = statuses;
    countInRef.current = countInBeat;
    settingsRef.current = settings;
  });

  const loadNextPhrase = useCallback(
    (nextSettings: V2SightReadingSettings, currentStatuses?: PhraseNoteStatus[]) => {
      let effectiveBpm = nextSettings.bpm;

      if (currentStatuses && nextSettings.timingMode === 'pulse' && nextSettings.autoTempo) {
        const hits = currentStatuses.filter(s => s === 'correct').length;
        if (hits >= 7) {
          const nextClean = cleanStreak + 1;
          if (nextClean >= 2) {
            effectiveBpm = Math.min(120, nextSettings.bpm + 3);
            setCleanStreak(0);
            if (effectiveBpm !== nextSettings.bpm) {
              onUpdateSettings({ bpm: effectiveBpm });
              setStatusMessage(`Nice flow! Tempo nudged to ${effectiveBpm} BPM`);
            }
          } else {
            setCleanStreak(nextClean);
          }
        } else if (hits <= 4) {
          setCleanStreak(0);
          effectiveBpm = Math.max(40, nextSettings.bpm - 3);
          if (effectiveBpm !== nextSettings.bpm) {
            onUpdateSettings({ bpm: effectiveBpm });
            setStatusMessage(`Easing tempo to ${effectiveBpm} BPM so you can read ahead`);
          }
        } else {
          setCleanStreak(0);
        }
      }

      const fresh = generatePhrase({ ...nextSettings, bpm: effectiveBpm });
      const freshStatuses: PhraseNoteStatus[] = new Array(fresh.notes.length).fill('pending');
      phraseRef.current = fresh;
      statusesRef.current = freshStatuses;
      activeIndexRef.current = 0;
      beatAnsweredRef.current = false;

      setPhrase(fresh);
      setStatuses(freshStatuses);
      setActiveIndex(0);
      setWrongPlayedNote(null);

      if (nextSettings.timingMode === 'pulse') {
        // 2-beat quick lookahead between phrases (4-beat on very first phrase)
        countInRef.current = 3;
        setCountInBeat(3);
      } else {
        countInRef.current = null;
        setCountInBeat(null);
      }
    },
    [cleanStreak, onUpdateSettings],
  );

  // Pulse clock: handles count-in read-ahead beats and steady quarter-note beat progression
  useEffect(() => {
    if (settings.timingMode !== 'pulse') return;

    const beatMs = Math.round((60 / settings.bpm) * 1000);
    // Play initial tick on phrase/tempo start
    playMetronomeTick(true, countInRef.current !== null);

    const intervalId = window.setInterval(() => {
      const ci = countInRef.current;
      if (ci !== null) {
        if (ci < 4) {
          const nextCi = ci + 1;
          countInRef.current = nextCi;
          setCountInBeat(nextCi);
          playMetronomeTick(false, true);
        } else {
          // Count-in finished -> Beat 1 of Bar 1 starts now!
          countInRef.current = null;
          activeIndexRef.current = 0;
          beatAnsweredRef.current = false;
          setCountInBeat(null);
          setActiveIndex(0);
          playMetronomeTick(true, false);
        }
        return;
      }

      // Finalize previous beat before advancing cursor: if unanswered, mark missed & keep moving!
      const idx = activeIndexRef.current;
      const curPhrase = phraseRef.current;
      const nextStatuses = [...statusesRef.current];

      if (!beatAnsweredRef.current && nextStatuses[idx] === 'pending') {
        nextStatuses[idx] = 'missed';
        statusesRef.current = nextStatuses;
        setStatuses(nextStatuses);
        onRecordAttempt(false);
      }

      const nextIdx = idx + 1;
      if (nextIdx >= curPhrase.notes.length) {
        setPhrasesCompleted(p => p + 1);
        loadNextPhrase(settingsRef.current, nextStatuses);
        playMetronomeTick(true, true);
      } else {
        activeIndexRef.current = nextIdx;
        beatAnsweredRef.current = false;
        setActiveIndex(nextIdx);
        setWrongPlayedNote(null);
        playMetronomeTick(nextIdx % 4 === 0, false);
      }
    }, beatMs);

    return () => window.clearInterval(intervalId);
  }, [
    settings.timingMode,
    settings.bpm,
    settings.clef,
    settings.keyRoot,
    settings.keyMode,
    settings.includeAccidentals,
    loadNextPhrase,
    onRecordAttempt,
  ]);

  const handlePlayedMidi = useCallback(
    (midiNumber: number) => {
      const s = settingsRef.current;
      // Ignore accidental presses during count-in read-ahead
      if (s.timingMode === 'pulse' && countInRef.current !== null) return;

      const curPhrase = phraseRef.current;
      const idx = activeIndexRef.current;
      const target = curPhrase.notes[idx];
      if (!target) return;

      if (s.timingMode === 'pulse') {
        if (beatAnsweredRef.current) return; // Already answered this beat
        beatAnsweredRef.current = true;

        const isCorrect = midiNumber === target.midiNumber;
        const nextStatuses = [...statusesRef.current];
        nextStatuses[idx] = isCorrect ? 'correct' : 'missed';
        statusesRef.current = nextStatuses;
        setStatuses(nextStatuses);
        onRecordAttempt(isCorrect);

        if (!isCorrect) {
          const preferFlats = keyUsesFlats(s.keyRoot, s.keyMode);
          const noteClef = s.clef === Clef.GRAND ? (midiNumber >= 60 ? Clef.TREBLE : Clef.BASS) : s.clef;
          setWrongPlayedNote(midiToNote(midiNumber, noteClef, preferFlats, s.keyRoot, s.keyMode));
        } else {
          setWrongPlayedNote(null);
        }
        return;
      }

      // Wait mode: advance immediately on right note, show ghost note on wrong note
      const isCorrect = midiNumber === target.midiNumber;
      onRecordAttempt(isCorrect);

      if (isCorrect) {
        const nextStatuses = [...statusesRef.current];
        nextStatuses[idx] = 'correct';
        statusesRef.current = nextStatuses;
        setStatuses(nextStatuses);
        setWrongPlayedNote(null);

        const nextIdx = idx + 1;
        if (nextIdx >= curPhrase.notes.length) {
          setPhrasesCompleted(p => p + 1);
          loadNextPhrase(s, nextStatuses);
        } else {
          activeIndexRef.current = nextIdx;
          setActiveIndex(nextIdx);
        }
      } else {
        const preferFlats = keyUsesFlats(s.keyRoot, s.keyMode);
        const noteClef = s.clef === Clef.GRAND ? (midiNumber >= 60 ? Clef.TREBLE : Clef.BASS) : s.clef;
        setWrongPlayedNote(midiToNote(midiNumber, noteClef, preferFlats, s.keyRoot, s.keyMode));
      }
    },
    [loadNextPhrase, onRecordAttempt],
  );

  useEffect(() => {
    const unsub = midi.onNote((event: MidiNoteEvent) => {
      handlePlayedMidi(event.noteNumber);
    });
    return () => unsub();
  }, [midi, handlePlayedMidi]);

  const applySettingPatch = (patch: Partial<V2SightReadingSettings>) => {
    const merged = { ...settings, ...patch };
    onUpdateSettings(patch);
    const fresh = generatePhrase(merged);
    const freshStatuses: PhraseNoteStatus[] = new Array(fresh.notes.length).fill('pending');
    phraseRef.current = fresh;
    statusesRef.current = freshStatuses;
    activeIndexRef.current = 0;
    beatAnsweredRef.current = false;
    countInRef.current = merged.timingMode === 'pulse' ? 1 : null;

    setPhrase(fresh);
    setStatuses(freshStatuses);
    setActiveIndex(0);
    setWrongPlayedNote(null);
    setCountInBeat(merged.timingMode === 'pulse' ? 1 : null);
  };

  const keyboardNotes = useMemo(() => {
    const preferFlats = keyUsesFlats(settings.keyRoot, settings.keyMode);
    const midis = buildScaleMidiPool(
      settings.keyRoot,
      settings.keyMode,
      settings.clef,
      settings.includeAccidentals,
    );
    return midis
      .map(m => {
        const c = settings.clef === Clef.GRAND ? (m >= 60 ? Clef.TREBLE : Clef.BASS) : settings.clef;
        return midiToNote(m, c, preferFlats, settings.keyRoot, settings.keyMode);
      })
      .filter((n): n is Note => n !== null);
  }, [settings.keyRoot, settings.keyMode, settings.clef, settings.includeAccidentals]);

  return (
    <div className="space-y-4">
      {/* Compact inline Sight Reading controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {/* Timing toggle */}
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            <button
              onClick={() => applySettingPatch({ timingMode: 'pulse' })}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                settings.timingMode === 'pulse' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pulse ({settings.bpm} BPM)
            </button>
            <button
              onClick={() => applySettingPatch({ timingMode: 'wait' })}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                settings.timingMode === 'wait' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Wait Mode
            </button>
          </div>

          {settings.timingMode === 'pulse' && (
            <div className="inline-flex items-center gap-1">
              <button
                onClick={() => onUpdateSettings({ bpm: Math.max(40, settings.bpm - 4) })}
                className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
                title="Slower"
              >
                −
              </button>
              <button
                onClick={() => onUpdateSettings({ bpm: Math.min(120, settings.bpm + 4) })}
                className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
                title="Faster"
              >
                +
              </button>
            </div>
          )}

          {/* Clef quick pills */}
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {[Clef.TREBLE, Clef.BASS, Clef.GRAND].map(c => (
              <button
                key={c}
                onClick={() => applySettingPatch({ clef: c })}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                  settings.clef === c ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c.charAt(0) + c.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          {/* Key selector */}
          <select
            aria-label="Key signature"
            value={`${settings.keyRoot}:${settings.keyMode}`}
            onChange={e => {
              const found = V2_KEY_OPTIONS.find(k => `${k.root}:${k.mode}` === e.target.value);
              if (found) applySettingPatch({ keyRoot: found.root, keyMode: found.mode });
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
          >
            {V2_KEY_OPTIONS.map(k => (
              <option key={k.label} value={`${k.root}:${k.mode}`}>
                Key: {k.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => onUpdateSettings({ showWordHints: !settings.showWordHints })}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.showWordHints
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-white border-slate-200 text-slate-500'
            }`}
          >
            Word Hints {settings.showWordHints ? 'On' : 'Off'}
          </button>
        </div>

        <div className="text-xs font-semibold text-slate-600">
          Phrases: <span className="text-emerald-600">{phrasesCompleted}</span>
        </div>
      </div>

      {statusMessage && (
        <div className="text-center text-xs font-medium text-blue-600">{statusMessage}</div>
      )}

      <PhraseStaffDisplay
        phrase={phrase}
        activeIndex={activeIndex}
        statuses={statuses}
        clef={settings.clef}
        keyRoot={settings.keyRoot}
        keyMode={settings.keyMode}
        showWordHints={settings.showWordHints}
        showAnswer={settings.showAnswer}
        countInBeat={countInBeat}
        wrongPlayedNote={wrongPlayedNote}
      />

      {showOnScreenKeyboard && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs text-slate-400 uppercase tracking-wide mb-2 text-center">
            On-screen keyboard (exact octave)
          </p>
          <div className="flex flex-wrap gap-1.5 justify-center">
            {keyboardNotes.map(note => (
              <button
                key={note.midiNumber}
                onClick={() => handlePlayedMidi(note.midiNumber)}
                className="px-2.5 py-2 bg-slate-50 border border-slate-300 hover:border-blue-500 hover:bg-blue-50 rounded-md font-semibold text-slate-800 text-xs transition"
              >
                {note.name}
                {note.isSharp ? '♯' : note.isFlat ? '♭' : ''}
                <span className="text-[10px] text-slate-400 ml-0.5">{note.octave}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
