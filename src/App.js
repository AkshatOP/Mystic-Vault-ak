import { useState } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import { useAudio } from './hooks/useAudio';
import Starfield from './components/Starfield';
import StatusBar from './components/StatusBar';
import Flash from './components/Flash';
import IntroScreen from './pages/IntroScreen';
import LoginScreen from './pages/LoginScreen';
import Round1Screen from './pages/Round1Screen';
import Round2Screen from './pages/Round2Screen';
import Round3Screen from './pages/Round3Screen';
import BossScreen from './pages/BossScreen';
import FinalScreen from './pages/FinalScreen';
import AdminPanel from './pages/AdminPanel';

function GameRouter({ audio }) {
  const { screen } = useGame();
  const [adminOpen, setAdminOpen] = useState(false);

  return (
    <>
      <Starfield />
      <StatusBar />
      <Flash />

      {screen === 'intro' && <IntroScreen />}
      {screen === 'login' && (
        <LoginScreen
          audio={audio}
          onAdminLogin={() => setAdminOpen(true)}
        />
      )}
      {screen === 'r1'    && <Round1Screen audio={audio} />}
      {screen === 'r2'    && <Round2Screen audio={audio} />}
      {screen === 'r3'    && <Round3Screen audio={audio} />}
      {screen === 'boss'  && <BossScreen   audio={audio} />}
      {screen === 'final' && <FinalScreen  audio={audio} />}

      {/* Admin panel — opened via admin login or the hidden button */}
      {adminOpen && (
        <AdminPanel onClose={() => setAdminOpen(false)} />
      )}

      {/* Audio toggle */}
      <button className="audio-btn" title="Toggle sound" onClick={audio.toggle}>
        {audio.on ? '♪' : '✕'}
      </button>

      {/* Hidden admin button removed — access only via Admin login now */}
    </>
  );
}

export default function App() {
  const audio = useAudio();
  return (
    <GameProvider>
      <GameRouter audio={audio} />
    </GameProvider>
  );
}
