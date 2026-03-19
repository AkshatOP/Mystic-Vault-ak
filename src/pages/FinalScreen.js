import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { markWinner } from '../supabase';
import { showFlash } from '../components/Flash';
import ProgressTrack from '../components/ProgressTrack';

function fmt(s) {
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function FinalScreen({ audio }) {
  const { config, team, fragments, elapsed, stopTimer, resetGame } = useGame();
  const [input,    setInput]    = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [shake,    setShake]    = useState(false);

  const password = fragments.join('-');

  async function tryUnlock() {
    audio.playClick();
    if (input.trim().toUpperCase() === password) {
      audio.playVaultOpen();
      stopTimer();
      setUnlocked(true);
      showFlash('VAULT BREACHED. Congratulations!', 'success', 5000);
      if (team) await markWinner(team.id, elapsed);
    } else {
      audio.playError(); audio.playAlarm();
      setShake(true); setTimeout(() => setShake(false), 400);
      showFlash('Incorrect password. Access denied.', 'error');
    }
  }

  return (
    <div className="screen screen-padded">
      <div className="panel">
        <h2>⬡ MYSTIC VAULT</h2>
        <p className="subtitle">Enter the master password</p>
        <ProgressTrack current={5} />

        <div className="voice-box">
          <div className="voice-speaker">⬡ Vault AI</div>
          All three fragments collected. Combine them using the format shown to unlock the vault.
        </div>

        <div className="fragments" style={{ justifyContent: 'center', margin: '1rem 0' }}>
          {fragments.map((f, i) => <div key={i} className="frag-chip collected">{f}</div>)}
          <div style={{ display: 'flex', alignItems: 'center', color: 'var(--gold)', fontFamily: 'Cinzel, serif', fontSize: '0.78rem', letterSpacing: '0.12em', padding: '0 0.25rem' }}>
            → {fragments.join('-')}
          </div>
        </div>

        <div style={{ textAlign: 'center', marginBottom: '0.8rem', fontSize: '0.82rem', color: '#666' }}>
          Password format: <span style={{ fontFamily: 'Cinzel, serif', color: 'var(--gold-dim)', letterSpacing: '0.14em' }}>[WORD]-[CODE]-[WORD]</span>
        </div>

        {/* Vault door */}
        <div className="vault-door">
          <div className={`vault-circle ${unlocked ? 'unlocked' : ''}`}>
            <div className="vault-dial" />
            <div className="vault-icon">{unlocked ? '🏛️' : '🔒'}</div>
          </div>
        </div>

        {!unlocked && (
          <div style={{ maxWidth: 400, margin: '0 auto' }}>
            <div className="field-label">Vault Password</div>
            <div className={`input-row ${shake ? 'shake' : ''}`}>
              <input
                type="text" placeholder="WORD-CODE-WORD" value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && tryUnlock()}
                style={{ textTransform: 'uppercase', letterSpacing: '0.18em' }}
              />
              <button className="btn btn-primary" onClick={tryUnlock}>UNLOCK</button>
            </div>
          </div>
        )}

        {unlocked && (
          <div style={{ textAlign: 'center', marginTop: '1.5rem', animation: 'fadeUp 0.7s ease' }}>
            <div className="frag-reveal" style={{ borderColor: 'var(--gold)' }}>
              <div className="frag-label">⬡ Vault Breached</div>
              <div className="frag-value">VICTORY</div>
            </div>
            <p style={{ fontSize: '1rem', color: '#aaa', margin: '1rem 0' }}>Congratulations, Agent. You have breached the Mystic Vault.</p>
            <div style={{ fontFamily: 'Cinzel, serif', fontSize: '1.4rem', color: 'var(--green)', textShadow: 'var(--glow-green)', margin: '0.4rem 0' }}>
              Time: {fmt(elapsed)}
            </div>
            <button className="btn" style={{ marginTop: '1.2rem' }} onClick={resetGame}>RESET VAULT SYSTEM</button>
          </div>
        )}
      </div>
    </div>
  );
}
