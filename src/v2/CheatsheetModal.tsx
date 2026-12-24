import React, { useState } from 'react';

type SheetTab = 'chords' | 'progressions' | 'modes';

interface CheatsheetModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: SheetTab;
}

export const CheatsheetModal: React.FC<CheatsheetModalProps> = ({
  open,
  onClose,
  initialTab = 'chords',
}) => {
  const [tab, setTab] = useState<SheetTab>(initialTab);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[88vh] bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-base font-extrabold text-slate-900">
            📖 Piano Reference Cheatsheet
          </h2>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition"
          >
            Close
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex gap-1.5 px-5 pt-3 pb-2 border-b border-slate-100 bg-white">
          <button
            onClick={() => setTab('chords')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              tab === 'chords' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            Triads, 7ths &amp; Inversions
          </button>
          <button
            onClick={() => setTab('progressions')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              tab === 'progressions' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            Numerals &amp; Progressions
          </button>
          <button
            onClick={() => setTab('modes')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
              tab === 'modes' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            Scales &amp; Modes
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-5 text-sm text-slate-700">
          {tab === 'chords' && (
            <>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  Triads (Half-Step Counting)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">Major (1 – 3 – 5)</div>
                    <div className="text-xs text-slate-500 mt-0.5">Root + 4 half-steps + 3 half-steps</div>
                    <div className="text-xs font-semibold text-blue-700 mt-1">Ex: C – E – G</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">Minor (1 – ♭3 – 5)</div>
                    <div className="text-xs text-slate-500 mt-0.5">Root + 3 half-steps + 4 half-steps</div>
                    <div className="text-xs font-semibold text-blue-700 mt-1">Ex: C – E♭ – G</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">Dim (1 – ♭3 – ♭5)</div>
                    <div className="text-xs text-slate-500 mt-0.5">Root + 3 half-steps + 3 half-steps</div>
                    <div className="text-xs font-semibold text-blue-700 mt-1">Ex: B – D – F</div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                  7th Chords — Fast Octave Trick
                </h3>
                <p className="text-xs text-slate-500 mb-2.5">
                  Tip: Instead of counting up from the 5th, find the <b>top octave root</b> and step down!
                </p>
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl bg-blue-50/60 border border-blue-200 gap-1">
                    <div>
                      <span className="font-bold text-slate-900">maj7 (Major 7th)</span>
                      <span className="text-xs text-slate-600 ml-2">Major triad + <b>1 half-step below octave</b></span>
                    </div>
                    <span className="text-xs font-bold text-blue-800">Cmaj7 = C – E – G – B</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl bg-amber-50/60 border border-amber-200 gap-1">
                    <div>
                      <span className="font-bold text-slate-900">7 (Dominant 7th)</span>
                      <span className="text-xs text-slate-600 ml-2">Major triad + <b>2 half-steps (whole step) below octave</b></span>
                    </div>
                    <span className="text-xs font-bold text-amber-900">C7 = C – E – G – B♭</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 gap-1">
                    <div>
                      <span className="font-bold text-slate-900">m7 (Minor 7th)</span>
                      <span className="text-xs text-slate-600 ml-2">Minor triad + <b>2 half-steps below octave</b></span>
                    </div>
                    <span className="text-xs font-bold text-emerald-800">Cm7 = C – E♭ – G – B♭</span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 gap-1">
                    <div>
                      <span className="font-bold text-slate-900">m7♭5 (Half-Diminished)</span>
                      <span className="text-xs text-slate-600 ml-2">Dim triad + <b>2 half-steps below octave</b></span>
                    </div>
                    <span className="text-xs font-bold text-slate-700">Bm7♭5 = B – D – F – A</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  Triad Inversions (Move Bottom Note Up an Octave)
                </h3>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">Root Pos</div>
                    <div className="text-slate-500">1 – 3 – 5</div>
                    <div className="font-semibold text-slate-800 mt-0.5">C – E – G</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">1st Inv</div>
                    <div className="text-slate-500">3 – 5 – 1</div>
                    <div className="font-semibold text-slate-800 mt-0.5">E – G – C</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">2nd Inv</div>
                    <div className="text-slate-500">5 – 1 – 3</div>
                    <div className="font-semibold text-slate-800 mt-0.5">G – C – E</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'progressions' && (
            <>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  Diatonic Chord Scale in Any Major Key
                </h3>
                <div className="grid grid-cols-7 gap-1 text-center text-xs mb-2">
                  {[
                    { num: 'I', q: 'Maj' },
                    { num: 'ii', q: 'min' },
                    { num: 'iii', q: 'min' },
                    { num: 'IV', q: 'Maj' },
                    { num: 'V', q: 'Maj/7' },
                    { num: 'vi', q: 'min' },
                    { num: 'vii°', q: 'dim' },
                  ].map(d => (
                    <div key={d.num} className="p-2 rounded-lg bg-slate-100 border border-slate-200">
                      <div className="font-extrabold text-slate-900">{d.num}</div>
                      <div className="text-[11px] text-slate-500">{d.q}</div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-500">
                  <b>Uppercase</b> = Major (`I, IV, V`) · <b>Lowercase</b> = minor (`ii, iii, vi`) · <b>vii°</b> = diminished.
                  <br />
                  In <b>C Major</b>: `C – Dm – Em – F – G – Am – Bdim`
                  <br />
                  In <b>G Major</b>: `G – Am – Bm – C – D – Em – F#dim`
                  <br />
                  In <b>F Major</b>: `F – Gm – Am – B♭ – C – Dm – Edim`
                </p>
              </div>

              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  Common Chord Progressions
                </h3>
                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">ii – V – I (Jazz / R&amp;B / Gospel Turnaround)</div>
                    <div className="text-slate-600 mt-0.5">
                      In C: <b>Dm → G → C</b> (with 7ths: <b>Dm7 → G7 → Cmaj7</b>)
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">I – V – vi – IV (Classic Pop Progression)</div>
                    <div className="text-slate-600 mt-0.5">
                      In C: <b>C → G → Am → F</b> · In G: <b>G → D → Em → C</b>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="font-bold text-slate-900">I – IV – V – I (Blues / Folk / Rock Core)</div>
                    <div className="text-slate-600 mt-0.5">
                      In C: <b>C → F → G → C</b> · Tip: Play `F` in 2nd inv (`C-F-A`) and `G` in 1st inv (`B-D-G`) so your hand barely moves!
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'modes' && (
            <>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                  Modes — Think &ldquo;Major or Minor + 1 Changed Note&rdquo;
                </h3>
                <p className="text-xs text-slate-500 mb-3">
                  Much easier than transposing parent scales on the fly:
                </p>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200 flex justify-between items-center">
                    <div>
                      <b className="text-slate-900">Ionian (1st)</b> — Standard Major (`1 2 3 4 5 6 7`)
                    </div>
                    <span className="text-slate-500">White keys: C→C</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200 flex justify-between items-center">
                    <div>
                      <b className="text-slate-900">Dorian (2nd)</b> — Natural Minor with <b>natural 6</b> (`1 2 ♭3 4 5 6 ♭7`)
                    </div>
                    <span className="text-slate-500">White keys: D→D</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between items-center">
                    <div>
                      <b className="text-slate-900">Phrygian (3rd)</b> — Natural Minor with <b>♭2</b> (`1 ♭2 ♭3 4 5 ♭6 ♭7`)
                    </div>
                    <span className="text-slate-500">White keys: E→E</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-blue-50/60 border border-blue-200 flex justify-between items-center">
                    <div>
                      <b className="text-slate-900">Lydian (4th)</b> — Major with <b>♯4</b> (`1 2 3 ♯4 5 6 7`)
                    </div>
                    <span className="text-slate-500">White keys: F→F</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200 flex justify-between items-center">
                    <div>
                      <b className="text-slate-900">Mixolydian (5th)</b> — Major with <b>♭7</b> (`1 2 3 4 5 6 ♭7`)
                    </div>
                    <span className="text-slate-500">White keys: G→G</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200 flex justify-between items-center">
                    <div>
                      <b className="text-slate-900">Aeolian (6th)</b> — Standard Natural Minor (`1 2 ♭3 4 5 ♭6 ♭7`)
                    </div>
                    <span className="text-slate-500">White keys: A→A</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between items-center">
                    <div>
                      <b className="text-slate-900">Locrian (7th)</b> — Minor with <b>♭2 &amp; ♭5</b> (`1 ♭2 ♭3 4 ♭5 ♭6 ♭7`)
                    </div>
                    <span className="text-slate-500">White keys: B→B</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
