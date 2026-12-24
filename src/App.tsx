import { useCallback, useState } from 'react';
import { useMidi } from './hooks/useMidi';
import { useAuth } from './hooks/useAuth';
import { GameBoard } from './components/GameBoard';
import { FlashCardsBoard } from './components/FlashCardsBoard';
import { ChordsBoard } from './components/ChordsBoard';
import { EarTrainingBoard } from './components/EarTrainingBoard';
import { ScalesBoard } from './components/ScalesBoard';
import { RhythmBoard } from './components/RhythmBoard';
import { AuthForm } from './components/AuthForm';
import { StatsPage } from './components/StatsPage';
import { WorkoutView } from './v2/WorkoutView';
import { saveSession } from './lib/statsService';
import type { SessionRecord } from './lib/statsService';

type V1Tab = 'sight-reading' | 'flash-cards' | 'chords' | 'ear-training' | 'scales' | 'rhythm' | 'stats';
type V2Tab = 'workout' | 'stats';
type AppVersion = 'v1' | 'v2';

function getInitialVersion(): AppVersion {
  try {
    const saved = localStorage.getItem('piano_app_version');
    if (saved === 'v1' || saved === 'v2') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'v2';
}

function App() {
  const [appVersion, setAppVersion] = useState<AppVersion>(getInitialVersion);
  const [activeTab, setActiveTab] = useState<V1Tab>('sight-reading');
  const [v2Tab, setV2Tab] = useState<V2Tab>('workout');
  const [timerMinutes, setTimerMinutes] = useState(5);
  const [isGuest, setIsGuest] = useState(false);
  const midi = useMidi();
  const auth = useAuth();

  const switchVersion = (ver: AppVersion) => {
    setAppVersion(ver);
    try {
      localStorage.setItem('piano_app_version', ver);
    } catch {
      // Ignore storage errors
    }
  };

  const onSessionComplete = useCallback((record: SessionRecord) => {
    if (auth.user) {
      void saveSession(auth.user.id, record);
    }
  }, [auth.user]);

  if (auth.loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-gray-500">Loading...</p>
      </div>
    );
  }

  if (!auth.user && !isGuest) {
    return <AuthForm auth={auth} onGuestAccess={() => setIsGuest(true)} />;
  }

  return (
    <div>
      <div className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 py-3">
          <div className="flex items-center gap-2 flex-wrap">
            {appVersion === 'v2' ? (
              <>
                <button
                  onClick={() => setV2Tab('workout')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    v2Tab === 'workout'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Workout
                </button>
                <button
                  onClick={() => setV2Tab('stats')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    v2Tab === 'stats'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Stats
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setActiveTab('sight-reading')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    activeTab === 'sight-reading'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Sight Reading
                </button>
                <button
                  onClick={() => setActiveTab('flash-cards')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    activeTab === 'flash-cards'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Flash Cards
                </button>
                <button
                  onClick={() => setActiveTab('chords')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    activeTab === 'chords'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Chords
                </button>
                <button
                  onClick={() => setActiveTab('ear-training')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    activeTab === 'ear-training'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Ear Training
                </button>
                <button
                  onClick={() => setActiveTab('scales')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    activeTab === 'scales'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Scales
                </button>
                <button
                  onClick={() => setActiveTab('rhythm')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    activeTab === 'rhythm'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Rhythm
                </button>
                <button
                  onClick={() => setActiveTab('stats')}
                  className={`px-4 py-2 rounded-md font-semibold transition ${
                    activeTab === 'stats'
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-200 text-gray-800 hover:bg-gray-300'
                  }`}
                >
                  Stats
                </button>
              </>
            )}

            <div className="ml-auto flex items-center gap-2">
              <div
                className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200"
                role="group"
                aria-label="App version"
              >
                <button
                  onClick={() => switchVersion('v1')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                    appVersion === 'v1'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  v1
                </button>
                <button
                  onClick={() => switchVersion('v2')}
                  className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                    appVersion === 'v2'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  v2
                </button>
              </div>

              <button
                onClick={() => (isGuest ? setIsGuest(false) : auth.signOut())}
                className="px-3 py-2 rounded-md text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition"
              >
                {isGuest ? 'Exit Guest Mode' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {appVersion === 'v2' ? (
        <>
          {v2Tab === 'workout' && (
            <WorkoutView
              midi={midi}
              onSessionComplete={onSessionComplete}
              isGuest={isGuest}
            />
          )}
          {v2Tab === 'stats' && <StatsPage userId={auth.user?.id ?? null} />}
        </>
      ) : (
        <>
          {activeTab === 'sight-reading' && <GameBoard timerMinutes={timerMinutes} setTimerMinutes={setTimerMinutes} midi={midi} onSessionComplete={onSessionComplete} isGuest={isGuest} />}
          {activeTab === 'flash-cards' && <FlashCardsBoard timerMinutes={timerMinutes} setTimerMinutes={setTimerMinutes} midi={midi} onSessionComplete={onSessionComplete} />}
          {activeTab === 'chords' && <ChordsBoard timerMinutes={timerMinutes} setTimerMinutes={setTimerMinutes} midi={midi} onSessionComplete={onSessionComplete} />}
          {activeTab === 'ear-training' && <EarTrainingBoard timerMinutes={timerMinutes} setTimerMinutes={setTimerMinutes} onSessionComplete={onSessionComplete} />}
          {activeTab === 'scales' && <ScalesBoard timerMinutes={timerMinutes} setTimerMinutes={setTimerMinutes} midi={midi} onSessionComplete={onSessionComplete} />}
          {activeTab === 'rhythm' && <RhythmBoard timerMinutes={timerMinutes} setTimerMinutes={setTimerMinutes} onSessionComplete={onSessionComplete} />}
          {activeTab === 'stats' && <StatsPage userId={auth.user?.id ?? null} />}
        </>
      )}
    </div>
  );
}

export default App;

