import React from 'react';
import type { Note } from '../types';
import { Clef, KeyMode } from '../types';
import { getStaffPosition } from '../utils/midiNoteMap';
import type { GeneratedPhrase } from './types';

const SHARP_KEYS: Record<string, number> = {
  G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7,
};
const FLAT_KEYS: Record<string, number> = {
  F: 1, Bb: 2, Eb: 3, Ab: 4, Db: 5, Gb: 6, Cb: 7,
};
const MINOR_TO_MAJOR: Record<string, string> = {
  A: 'C', E: 'G', B: 'D', 'F#': 'A', 'C#': 'E', 'G#': 'B', 'D#': 'F#', 'A#': 'C#',
  D: 'F', G: 'Bb', C: 'Eb', F: 'Ab', Bb: 'Db', Eb: 'Gb', Ab: 'Cb',
};

const TREBLE_SHARP_POSITIONS = [8, 5, 9, 6, 3, 7, 4];
const TREBLE_FLAT_POSITIONS = [4, 7, 3, 6, 2, 5, 1];
const BASS_SHARP_POSITIONS = TREBLE_SHARP_POSITIONS.map(p => p - 2);
const BASS_FLAT_POSITIONS = TREBLE_FLAT_POSITIONS.map(p => p - 2);

function getKeySignatureInfo(keyRoot: string, keyMode: KeyMode): { type: 'sharp' | 'flat' | 'none'; count: number } {
  const majorKey = keyMode === KeyMode.MINOR ? (MINOR_TO_MAJOR[keyRoot] || 'C') : keyRoot;
  if (majorKey === 'C') return { type: 'none', count: 0 };
  if (majorKey in SHARP_KEYS) return { type: 'sharp', count: SHARP_KEYS[majorKey] };
  if (majorKey in FLAT_KEYS) return { type: 'flat', count: FLAT_KEYS[majorKey] };
  return { type: 'none', count: 0 };
}

export type PhraseNoteStatus = 'pending' | 'correct' | 'missed';

interface PhraseStaffDisplayProps {
  phrase: GeneratedPhrase;
  activeIndex: number;
  statuses: PhraseNoteStatus[];
  clef: Clef;
  keyRoot: string;
  keyMode: KeyMode;
  showWordHints: boolean;
  showAnswer: boolean;
  countInBeat: number | null; // 1..4 during read-ahead count-in, null when playing
  wrongPlayedNote: Note | null;
}

export const PhraseStaffDisplay: React.FC<PhraseStaffDisplayProps> = ({
  phrase,
  activeIndex,
  statuses,
  clef,
  keyRoot,
  keyMode,
  showWordHints,
  showAnswer,
  countInBeat,
  wrongPlayedNote,
}) => {
  const isGrandStaff = clef === Clef.GRAND;
  const STAFF_WIDTH = 760;
  const STAFF_HEIGHT = isGrandStaff ? 430 : 290;
  const MARGIN = 36;
  const LINE_SPACING = 22;
  const STAFF_TOP = MARGIN + 48;
  const GRAND_STAFF_GAP = 80;

  const staffLines = [0, 1, 2, 3, 4].map(i => STAFF_TOP + i * LINE_SPACING);
  const bassStaffTop = STAFF_TOP + 4 * LINE_SPACING + GRAND_STAFF_GAP;
  const bassStaffLines = [0, 1, 2, 3, 4].map(i => bassStaffTop + i * LINE_SPACING);

  const keySigInfo = getKeySignatureInfo(keyRoot, keyMode);
  const keySigWidth = keySigInfo.count > 0 ? keySigInfo.count * 13 + 10 : 0;

  // Two equal 4-note bars separated by a middle barline — stationary positions!
  const CONTENT_START_X = MARGIN + 88 + keySigWidth;
  const CONTENT_END_X = STAFF_WIDTH - MARGIN - 20;
  const TOTAL_SPAN = CONTENT_END_X - CONTENT_START_X;
  const MID_BAR_X = CONTENT_START_X + TOTAL_SPAN / 2;

  const getNoteX = (index: number): number => {
    const barIndex = index < 4 ? 0 : 1;
    const beatInBar = index % 4;
    const barStart = barIndex === 0 ? CONTENT_START_X : MID_BAR_X + 18;
    const barEnd = barIndex === 0 ? MID_BAR_X - 18 : CONTENT_END_X;
    const slotWidth = (barEnd - barStart) / 4;
    return barStart + slotWidth * (beatInBar + 0.5);
  };

  const getNoteRenderContext = (note: Note) => {
    if (!isGrandStaff) {
      const noteY = STAFF_TOP + (4 - note.staffPosition / 2) * LINE_SPACING;
      return { noteY, position: note.staffPosition, lines: staffLines };
    }

    const useTreble = note.midiNumber >= 60;
    const pos =
      (useTreble
        ? getStaffPosition(note.midiNumber, Clef.TREBLE)
        : getStaffPosition(note.midiNumber, Clef.BASS)) ?? 0;
    const lines = useTreble ? staffLines : bassStaffLines;
    const top = useTreble ? STAFF_TOP : bassStaffTop;
    const noteY = top + (4 - pos / 2) * LINE_SPACING;
    return { noteY, position: pos, lines };
  };

  const renderClef = () => {
    const clefX = MARGIN + 28;
    if (clef === Clef.BASS) {
      return (
        <text x={clefX} y={staffLines[1] + 28} fontSize="48" fontWeight="bold" fill="#1e293b" textAnchor="middle">
          𝄢
        </text>
      );
    }
    if (clef === Clef.GRAND) {
      return (
        <g>
          <text x={clefX} y={staffLines[3] + 8} fontSize="56" fontWeight="bold" fill="#1e293b" textAnchor="middle">
            𝄞
          </text>
          <text x={clefX} y={bassStaffLines[1] + 28} fontSize="48" fontWeight="bold" fill="#1e293b" textAnchor="middle">
            𝄢
          </text>
        </g>
      );
    }
    return (
      <text x={clefX} y={staffLines[3] + 8} fontSize="56" fontWeight="bold" fill="#1e293b" textAnchor="middle">
        𝄞
      </text>
    );
  };

  const renderKeySignature = () => {
    if (keySigInfo.type === 'none' || keySigInfo.count === 0) return null;
    const startX = MARGIN + 62;

    const renderSharp = (x: number, y: number, key: string) => {
      const s = LINE_SPACING;
      const hw = s * 0.28;
      const gap = s * 0.34;
      const tilt = s * 0.1;
      return (
        <g key={key}>
          <line x1={x - hw * 0.45} y1={y - s} x2={x - hw * 0.45} y2={y + s} stroke="#1e293b" strokeWidth="1.4" />
          <line x1={x + hw * 0.45} y1={y - s} x2={x + hw * 0.45} y2={y + s} stroke="#1e293b" strokeWidth="1.4" />
          <line x1={x - hw} y1={y - gap + tilt} x2={x + hw} y2={y - gap - tilt} stroke="#1e293b" strokeWidth="2.3" />
          <line x1={x - hw} y1={y + gap + tilt} x2={x + hw} y2={y + gap - tilt} stroke="#1e293b" strokeWidth="2.3" />
        </g>
      );
    };

    const renderFlat = (x: number, y: number, key: string) => {
      const s = LINE_SPACING;
      const bw = s * 0.52;
      return (
        <g key={key}>
          <line x1={x} y1={y - 2 * s} x2={x} y2={y} stroke="#1e293b" strokeWidth="1.7" />
          <path
            d={`M ${x},${y - s} C ${x + bw * 1.6},${y - s * 0.9} ${x + bw * 1.8},${y - s * 0.1} ${x},${y}`}
            fill="none"
            stroke="#1e293b"
            strokeWidth="1.7"
          />
        </g>
      );
    };

    const renderSet = (positions: number[], topY: number, prefix: string) =>
      positions.slice(0, keySigInfo.count).map((pos, i) => {
        let y = topY + (4 - pos / 2) * LINE_SPACING;
        if (keySigInfo.type === 'flat') y += LINE_SPACING / 2;
        const x = startX + i * 13;
        return keySigInfo.type === 'sharp'
          ? renderSharp(x, y, `${prefix}-${i}`)
          : renderFlat(x, y, `${prefix}-${i}`);
      });

    const treblePos = keySigInfo.type === 'sharp' ? TREBLE_SHARP_POSITIONS : TREBLE_FLAT_POSITIONS;
    const bassPos = keySigInfo.type === 'sharp' ? BASS_SHARP_POSITIONS : BASS_FLAT_POSITIONS;

    if (isGrandStaff) {
      return (
        <g>
          {renderSet(treblePos, STAFF_TOP, 'ks-t')}
          {renderSet(bassPos, bassStaffTop, 'ks-b')}
        </g>
      );
    }
    return <g>{renderSet(clef === Clef.BASS ? bassPos : treblePos, STAFF_TOP, 'ks')}</g>;
  };

  const renderWordBrackets = () => {
    if (!showWordHints || phrase.notes.length < 8) return null;
    const bracketY = STAFF_TOP - 32;
    return (
      <g>
        {phrase.words.map((word, wIdx) => {
          const x1 = getNoteX(word.startIndex) - 16;
          const x2 = getNoteX(word.startIndex + word.length - 1) + 16;
          const mid = (x1 + x2) / 2;
          const isActiveBar =
            countInBeat === null &&
            activeIndex >= word.startIndex &&
            activeIndex < word.startIndex + word.length;
          const stroke = isActiveBar ? '#2563eb' : '#94a3b8';
          return (
            <g key={wIdx}>
              <path
                d={`M ${x1},${bracketY + 6} L ${x1},${bracketY} L ${x2},${bracketY} L ${x2},${bracketY + 6}`}
                fill="none"
                stroke={stroke}
                strokeWidth="1.5"
                strokeDasharray="3 2"
              />
              <text
                x={mid}
                y={bracketY - 6}
                fontSize="11"
                fontWeight="600"
                fill={isActiveBar ? '#1d4ed8' : '#64748b'}
                textAnchor="middle"
              >
                {word.label}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const renderSingleNote = (note: Note, index: number) => {
    const noteX = getNoteX(index);
    const { noteY, position, lines } = getNoteRenderContext(note);
    const status = statuses[index] ?? 'pending';
    const isActive = countInBeat === null && index === activeIndex;

    let color = '#1e293b'; // crisp slate so upcoming notes in the word are easy to read ahead
    if (status === 'correct') color = '#16a34a';
    else if (status === 'missed') color = '#ef4444';
    else if (isActive) color = '#2563eb';

    const bottomY = isGrandStaff ? bassStaffLines[4] : staffLines[4];

    return (
      <g key={`phrase-note-${index}`}>
        {/* Active vertical highlight lane */}
        {isActive && (
          <rect
            x={noteX - 20}
            y={STAFF_TOP - 22}
            width={40}
            height={bottomY - STAFF_TOP + 44}
            rx={8}
            fill="#dbeafe"
            opacity={0.55}
          />
        )}

        {/* Top ledger lines */}
        {position > 8 &&
          Array.from({ length: Math.ceil((position - 8) / 2) }).map((_, i) => {
            const ly = lines[0] - (i + 1) * LINE_SPACING;
            return (
              <line key={`lt-${index}-${i}`} x1={noteX - 16} y1={ly} x2={noteX + 16} y2={ly} stroke={color} strokeWidth="1.8" />
            );
          })}

        {/* Bottom ledger lines */}
        {position < 0 &&
          Array.from({ length: Math.ceil(-position / 2) }).map((_, i) => {
            const ly = lines[4] + (i + 1) * LINE_SPACING;
            return (
              <line key={`lb-${index}-${i}`} x1={noteX - 16} y1={ly} x2={noteX + 16} y2={ly} stroke={color} strokeWidth="1.8" />
            );
          })}

        {/* Notehead */}
        <ellipse
          cx={noteX}
          cy={noteY}
          rx="9.5"
          ry="7.5"
          transform={`rotate(-15 ${noteX} ${noteY})`}
          fill={color}
        />

        {/* Stem */}
        <line
          x1={position >= 4 ? noteX - 9 : noteX + 9}
          y1={noteY}
          x2={position >= 4 ? noteX - 9 : noteX + 9}
          y2={position >= 4 ? noteY + 34 : noteY - 34}
          stroke={color}
          strokeWidth="2"
        />

        {note.isSharp && (
          <text x={noteX - 22} y={noteY + 5} fontSize="16" fontWeight="bold" fill={color}>
            ♯
          </text>
        )}
        {note.isFlat && (
          <text x={noteX - 22} y={noteY + 5} fontSize="16" fontWeight="bold" fill={color}>
            ♭
          </text>
        )}

        {showAnswer && (
          <text
            x={noteX}
            y={bottomY + 26}
            fontSize="11"
            fontWeight="600"
            fill={isActive ? '#1d4ed8' : '#64748b'}
            textAnchor="middle"
          >
            {note.name}
            {note.isSharp ? '♯' : note.isFlat ? '♭' : ''}
          </text>
        )}
      </g>
    );
  };

  const renderGhostWrongNote = () => {
    if (!wrongPlayedNote || countInBeat !== null || activeIndex >= phrase.notes.length) return null;
    const noteX = getNoteX(activeIndex) + 18;
    const { noteY, position, lines } = getNoteRenderContext(wrongPlayedNote);
    const color = '#fca5a5';
    return (
      <g opacity={0.85}>
        {position > 8 &&
          Array.from({ length: Math.ceil((position - 8) / 2) }).map((_, i) => {
            const ly = lines[0] - (i + 1) * LINE_SPACING;
            return <line key={`wlt-${i}`} x1={noteX - 14} y1={ly} x2={noteX + 14} y2={ly} stroke={color} strokeWidth="1.5" />;
          })}
        {position < 0 &&
          Array.from({ length: Math.ceil(-position / 2) }).map((_, i) => {
            const ly = lines[4] + (i + 1) * LINE_SPACING;
            return <line key={`wlb-${i}`} x1={noteX - 14} y1={ly} x2={noteX + 14} y2={ly} stroke={color} strokeWidth="1.5" />;
          })}
        <ellipse cx={noteX} cy={noteY} rx="8.5" ry="6.5" fill={color} />
      </g>
    );
  };

  const topLineY = staffLines[0];
  const bottomLineY = isGrandStaff ? bassStaffLines[4] : staffLines[4];

  return (
    <div className="w-full bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      {/* Read-ahead / Beat Status Pill */}
      <div className="flex items-center justify-between mb-2 min-h-[28px]">
        {countInBeat !== null ? (
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
            <span>👀 Scan Word 1 ahead</span>
            <span className="inline-flex gap-1 ml-1">
              {[1, 2, 3, 4].map(b => (
                <span
                  key={b}
                  className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-xs font-bold ${
                    b <= countInBeat ? 'bg-amber-500 text-white' : 'bg-amber-100 text-amber-600'
                  }`}
                >
                  {b}
                </span>
              ))}
            </span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>Bar {activeIndex < 4 ? 1 : 2} of 2</span>
            <span>·</span>
            <span>Beat {(activeIndex % 4) + 1}</span>
          </div>
        )}

        <div className="text-xs text-slate-400">
          {keyRoot} {keyMode === KeyMode.MAJOR ? 'Major' : 'Minor'} · {clef.charAt(0) + clef.slice(1).toLowerCase()}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${STAFF_WIDTH} ${STAFF_HEIGHT}`}
        className={`w-full ${isGrandStaff ? 'h-[360px] md:h-[410px]' : 'h-[240px] md:h-[280px]'}`}
      >
        {/* Staff horizontal lines */}
        {staffLines.map((y, i) => (
          <line key={`sl-${i}`} x1={MARGIN} y1={y} x2={STAFF_WIDTH - MARGIN} y2={y} stroke="#334155" strokeWidth="1.4" />
        ))}
        {isGrandStaff &&
          bassStaffLines.map((y, i) => (
            <line key={`bsl-${i}`} x1={MARGIN} y1={y} x2={STAFF_WIDTH - MARGIN} y2={y} stroke="#334155" strokeWidth="1.4" />
          ))}

        {/* Left, Middle (between the two 4-note words!), and Right double barlines */}
        <line x1={MARGIN} y1={topLineY} x2={MARGIN} y2={bottomLineY} stroke="#0f172a" strokeWidth="2" />
        <line x1={MID_BAR_X} y1={topLineY} x2={MID_BAR_X} y2={bottomLineY} stroke="#475569" strokeWidth="1.6" />
        <line x1={STAFF_WIDTH - MARGIN - 5} y1={topLineY} x2={STAFF_WIDTH - MARGIN - 5} y2={bottomLineY} stroke="#0f172a" strokeWidth="1.5" />
        <line x1={STAFF_WIDTH - MARGIN} y1={topLineY} x2={STAFF_WIDTH - MARGIN} y2={bottomLineY} stroke="#0f172a" strokeWidth="3" />

        {renderClef()}
        {renderKeySignature()}
        {renderWordBrackets()}

        {phrase.notes.map((n, idx) => renderSingleNote(n, idx))}
        {renderGhostWrongNote()}
      </svg>
    </div>
  );
};
