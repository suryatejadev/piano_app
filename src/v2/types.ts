import type { Clef, KeyMode, Note } from '../types';

export type WorkoutSectionId = 'scales' | 'sight-reading' | 'chords' | 'ear-training';

export type WorkoutDurationMinutes = 10 | 15 | 30;

export interface StageStats {
  correct: number;
  wrong: number;
}

export interface V2SightReadingSettings {
  clef: Clef;
  keyRoot: string;
  keyMode: KeyMode;
  includeAccidentals: boolean;
  metronomeEnabled: boolean;
  bpm: number;
  showWordHints: boolean;
  showAnswer: boolean;
}

export interface V2ChordsSettings {
  includeSeventhChords: boolean;
  includeInversions: boolean;
  includeRomanNumerals: boolean;
  includeProgressions: boolean;
  includeAccidentals: boolean;
}

export interface V2ScalesSettings {
  includeMajor: boolean;
  includeMinor: boolean;
  includeModes: boolean;
  includeChordScales: boolean;
  includeAccidentals: boolean;
}

export interface V2EarSettings {
  includeThreeNoteCells: boolean;
  includeAccidentals: boolean;
}

export interface V2WorkoutSettings {
  showOnScreenKeyboard: boolean;
  sightReading: V2SightReadingSettings;
  chords: V2ChordsSettings;
  scales: V2ScalesSettings;
  ear: V2EarSettings;
}

export interface PhraseWordInfo {
  label: string;
  startIndex: number; // 0 or 4
  length: number;     // 4
}

export interface GeneratedPhrase {
  notes: Note[];           // 8 stationary notes (2 bars of 4)
  words: [PhraseWordInfo, PhraseWordInfo];
}
