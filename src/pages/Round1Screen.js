import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { saveProgress } from '../supabase';
import { showFlash } from '../components/Flash';
import ProgressTrack from '../components/ProgressTrack';

export default function Round1Screen({ audio }) {
  const { config, diff, team, collectFragment, setScreen } = useGame();
  const puzzles = config.r1Puzzles.slice(0, diff.r1Count);
  const [solved, setSolved] = useState(Array(puzzles.length).fill(false));
  const [inputs, setInputs] = useState(Array(puzzles.length).fill(''));
  const [revealed, setRevealed] = useState(false);
  const [shake, setShake]   = useState(-1);

  function triggerShake(i) { setShake(i); setTimeout(() => setShake(-1), 400); }

  function check(idx) {
    audio.playClick();
    const val = inputs[idx].trim().toUpperCase();
    if (val === puzzles[idx].answer.toUpperCase()) {
      const next = [...solved]; next[idx] = true; setSolved(next);
      audio.playSuccess();
      showFlash('Correct! Cipher cracked.', 'success');
      if (next.every(Boolean)) revealFragment(next);
    } else {
      audio.playError(); audio.playAlarm();
      triggerShake(idx);
      showFlash('Incorrect. Try again.', 'error');
    }
  }

  async function revealFragment() {
    setRevealed(true);
    collectFragment(0, config.fragments[0]);
    audio.playSuccess();
    showFlash(`Fragment 1 unlocked: ${config.fragments[0]}`, 'info', 4000);
    if (team) await saveProgress(team.id, { currentRound: 2, fragment1: config.fragments[0] });
  }

  function setInput(i, v) { const a = [...inputs]; a[i] = v; setInputs(a); }

  return (
    <div className="screen screen-padded">
      <div className="panel">
        <h2>⬡ SECURITY LAYER I</h2>
        <p className="subtitle">
          Cipher Gate
          <span className={`diff-badge ${config.difficulty}`}>{config.difficulty}</span>
        </p>
        <ProgressTrack current={1} />

        <div className="voice-box">
          <div className="voice-speaker">⬡ Vault AI</div>
          Encryption protocols detected. Solve all {puzzles.length} cipher{puzzles.length > 1 ? 's' : ''} to advance through the first security gate.
        </div>

        {puzzles.map((p, i) => (
          <div key={i} className={`puzzle-card ${solved[i] ? 'solved' : ''} ${shake === i ? 'shake' : ''}`}>
            <h3 style={{ fontSize: '0.82rem' }}>{p.label}</h3>
            <div className="cipher-text">{p.encrypted}</div>
            <div className="hint-text">Hint: {p.hint}</div>
            {!solved[i] ? (
              <div className="input-row">
                <input
                  type="text" placeholder="Your answer…"
                  value={inputs[i]} onChange={e => setInput(i, e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && check(i)}
                  style={{ textTransform: 'uppercase', letterSpacing: '0.15em' }}
                />
                <button className="btn btn-sm" onClick={() => check(i)}>CHECK</button>
              </div>
            ) : (
              <div className="solved-badge">✓ Solved</div>
            )}
          </div>
        ))}

        {revealed && (
          <>
            <div className="frag-reveal">
              <div className="frag-label">⬡ Vault Fragment 1 Acquired</div>
              <div className="frag-value">{config.fragments[0]}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <button className="btn btn-primary" onClick={() => setScreen('r2')}>
                ADVANCE TO LAYER II →
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
