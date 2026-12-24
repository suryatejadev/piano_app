import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MidiNoteEvent, Note } from '../types';
import { Clef } from '../types';
import type { UseMidiReturn } from '../hooks/useMidi';
import { keyUsesFlats, midiToNote } from '../utils/midiNoteMap';
import { playMetronomeTick, unlockMobileAudio } from './audioSynth';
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
  const [metronomeBeat, setMetronomeBeat] = useState<number | null>(null);
  const [wrongPlayedNote, setWrongPlayedNote] = useState<Note | null>(null);
  const [phrasesCompleted, setPhrasesCompleted] = useState(0);

  const phraseRef = useRef(phrase);
  const activeIndexRef = useRef(activeIndex);
  const statusesRef = useRef(statuses);
  const settingsRef = useRef(settings);

  useEffect(() => {
    phraseRef.current = phrase;
    activeIndexRef.current = activeIndex;
    statusesRef.current = statuses;
    settingsRef.current = settings;
  });

  const loadNextPhrase = useCallback((nextSettings: V2SightReadingSettings) => {
    const fresh = generatePhrase(nextSettings);
    const freshStatuses: PhraseNoteStatus[] = new Array(fresh.notes.length).fill('pending');
    phraseRef.current = fresh;
    statusesRef.current = freshStatuses;
    activeIndexRef.current = 0;

    setPhrase(fresh);
    setStatuses(freshStatuses);
    setActiveIndex(0);
    setWrongPlayedNote(null);
  }, []);

  // Optional non-blocking audible metronome — just gives a steady beat to play along with!
  useEffect(() => {
    if (!settings.metronomeEnabled) return;

    const beatMs = Math.round((60 / settings.bpm) * 1000);
    let beatCounter = 0;
    playMetronomeTick(true);

    const intervalId = window.setInterval(() => {
      beatCounter = (beatCounter + 1) % 4;
      setMetronomeBeat(beatCounter);
      playMetronomeTick(beatCounter === 0);
    }, beatMs);

    return () => window.clearInterval(intervalId);
  }, [settings.metronomeEnabled, settings.bpm]);

  // Immediate MIDI / on-screen response (Wait Mode — never blocks input!)
  const handlePlayedMidi = useCallback(
    (midiNumber: number) => {
      const s = settingsRef.current;
      const curPhrase = phraseRef.current;
      const idx = activeIndexRef.current;
      const target = curPhrase.notes[idx];
      if (!target) return;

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
          loadNextPhrase(s);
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
    loadNextPhrase(merged);
  };

  const toggleMetronome = () => {
    unlockMobileAudio();
    const nextEnabled = !settings.metronomeEnabled;
    onUpdateSettings({ metronomeEnabled: nextEnabled });
    setMetronomeBeat(nextEnabled ? 0 : null);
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
          {/* Optional Audible Metronome Toggle */}
          <button
            onClick={toggleMetronome}
            className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
              settings.metronomeEnabled
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {settings.metronomeEnabled ? `🔊 Metronome: ${settings.bpm} BPM` : '🔇 Metronome Off'}
          </button>

          {settings.metronomeEnabled && (
            <div className="inline-flex items-center gap-1">
              <button
                onClick={() => {
                  unlockMobileAudio();
                  onUpdateSettings({ bpm: Math.max(40, settings.bpm - 5) });
                }}
                className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
                title="Slower"
              >
                −
              </button>
              <button
                onClick={() => {
                  unlockMobileAudio();
                  onUpdateSettings({ bpm: Math.min(140, settings.bpm + 5) });
                }}
                className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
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

      <PhraseStaffDisplay
        phrase={phrase}
        activeIndex={activeIndex}
        statuses={statuses}
        clef={settings.clef}
        keyRoot={settings.keyRoot}
        keyMode={settings.keyMode}
        showWordHints={settings.showWordHints}
        showAnswer={settings.showAnswer}
        metronomeBeat={settings.metronomeEnabled ? (metronomeBeat ?? 0) : null}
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
