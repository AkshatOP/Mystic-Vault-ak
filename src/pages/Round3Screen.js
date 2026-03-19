import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { saveProgress } from '../supabase';
import { showFlash } from '../components/Flash';
import ProgressTrack from '../components/ProgressTrack';

export default function Round3Screen({ audio }) {
  const { config, diff, team, collectFragment, setScreen } = useGame();
  const seqLen    = diff.r3SeqLen;
  const scrambled = config.r3Scrambled;
  const correct   = config.r3Correct;
  const sequence  = config.r3Sequence.slice(0, seqLen);

  const [unscrambled, setUnscrambled] = useState(Array(scrambled.length).fill(false));
  const [inputs,      setInputs]      = useState(Array(scrambled.length).fill(''));
  const [shakeIdx,    setShakeIdx]    = useState(-1);
  const [phase,       setPhase]       = useState(1); // 1=unscramble, 2=sequence
  const [slots,       setSlots]       = useState(Array(seqLen).fill(null));
  const [revealed,    setRevealed]    = useState(false);

  function shake(i) { setShakeIdx(i); setTimeout(() => setShakeIdx(-1), 400); }

  function checkUnscramble(i) {
    audio.playClick();
    if (inputs[i].trim().toUpperCase() === correct[i]) {
      const n = [...unscrambled]; n[i] = true; setUnscrambled(n);
      audio.playSuccess();
      showFlash(`Command decrypted: ${correct[i]}`, 'success');
      if (n.every(Boolean)) { setTimeout(() => setPhase(2), 400); }
    } else {
      audio.playError(); audio.playAlarm(); shake(i);
      showFlash('Incorrect command.', 'error');
    }
  }

  function setInput(i, v) { const a = [...inputs]; a[i] = v; setInputs(a); }

  // Sequence drag & drop
  function onDragStart(e, cmd) { e.dataTransfer.setData('cmd', cmd); }
  function onDrop(e, idx) {
    e.preventDefault();
    const cmd = e.dataTransfer.getData('cmd');
    if (slots.includes(cmd)) return; // already placed
    const n = [...slots]; n[idx] = cmd; setSlots(n);
  }
  function onClickCmd(cmd) {
    const emptyIdx = slots.findIndex(s => !s);
    if (emptyIdx === -1 || slots.includes(cmd)) return;
    const n = [...slots]; n[emptyIdx] = cmd; setSlots(n);
  }
  function removeSlot(i) { const n = [...slots]; n[i] = null; setSlots(n); }
  function clearSlots()   { setSlots(Array(seqLen).fill(null)); }

  async function checkSequence() {
    audio.playClick();
    if (slots.some(s => !s)) { showFlash('Fill all sequence slots.', 'error'); return; }
    if (slots.every((cmd, i) => cmd === sequence[i])) {
      setRevealed(true);
      collectFragment(2, config.fragments[2]);
      audio.playSuccess();
      showFlash(`Sequence accepted! Fragment 3 unlocked.`, 'success', 4000);
      if (team) await saveProgress(team.id, { currentRound: 4, fragment3: config.fragments[2] });
    } else {
      audio.playError(); audio.playAlarm();
      clearSlots();
      showFlash('Incorrect sequence. Consult the clue.', 'error');
    }
  }

  const placedCmds = new Set(slots.filter(Boolean));

  return (
    <div className="screen screen-padded">
      <div className="panel">
        <h2>⬡ SECURITY LAYER III</h2>
        <p className="subtitle">
          Command Override
          <span className={`diff-badge ${config.difficulty}`}>{config.difficulty}</span>
        </p>
        <ProgressTrack current={3} />

        <div className="voice-box">
          <div className="voice-speaker">⬡ Vault AI</div>
          Critical system malfunction detected. Unscramble each command, then arrange them in the correct order.
        </div>

        {/* Phase 1 — Unscramble */}
        <h3 style={{ fontSize: '0.82rem', marginBottom: '0.5rem' }}>Step 1 — Unscramble the Commands</h3>
        {scrambled.map((sc, i) => (
          <div key={i} className={`puzzle-card ${unscrambled[i] ? 'solved' : ''} ${shakeIdx === i ? 'shake' : ''}`}>
            <div className="cipher-text">{sc}</div>
            {!unscrambled[i] ? (
              <div className="input-row">
                <input
                  type="text" placeholder="Unscrambled command…" value={inputs[i]}
                  onChange={e => setInput(i, e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && checkUnscramble(i)}
                  style={{ textTransform: 'uppercase', letterSpacing: '0.15em' }}
                />
                <button className="btn btn-sm" onClick={() => checkUnscramble(i)}>CHECK</button>
              </div>
            ) : (
              <div className="solved-badge">✓ {correct[i]}</div>
            )}
          </div>
        ))}

        {/* Phase 2 — Sequence */}
        {phase === 2 && !revealed && (
          <div style={{ animation: 'fadeUp 0.4s ease' }}>
            <div className="divider" />
            <h3 style={{ fontSize: '0.82rem', marginBottom: '0.5rem' }}>Step 2 — Arrange the Execution Sequence ({seqLen} steps)</h3>
            <p style={{ fontSize: '0.82rem', color: '#777', marginBottom: '0.5rem' }}>Click a command to add it, or drag into a slot.</p>
            <div className="clue-box">{config.r3Clue}</div>

            <div style={{ fontSize: '0.72rem', letterSpacing: '0.12em', color: '#666', textTransform: 'uppercase', marginBottom: '0.3rem' }}>Available Commands:</div>
            <div className="cmds-pool">
              {sequence.map(cmd => (
                <div
                  key={cmd}
                  className={`cmd-chip ${placedCmds.has(cmd) ? 'placed' : ''}`}
                  draggable={!placedCmds.has(cmd)}
                  onDragStart={e => onDragStart(e, cmd)}
                  onClick={() => !placedCmds.has(cmd) && onClickCmd(cmd)}
                >
                  {cmd}
                </div>
              ))}
            </div>

            <div style={{ fontSize: '0.72rem', letterSpacing: '0.12em', color: '#666', textTransform: 'uppercase', marginBottom: '0.3rem' }}>Sequence:</div>
            <div className="seq-slots">
              {slots.map((s, i) => (
                <div
                  key={i} className={`seq-slot ${s ? 'filled' : ''}`}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => onDrop(e, i)}
                >
                  {s || `STEP ${i+1}`}
                  {s && <button className="remove-btn" onClick={() => removeSlot(i)}>✕</button>}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.8rem' }}>
              <button className="btn btn-sm" onClick={clearSlots}>CLEAR</button>
              <button className="btn btn-primary btn-sm" onClick={checkSequence}>SUBMIT SEQUENCE</button>
            </div>
          </div>
        )}

        {revealed && (
          <>
            <div className="frag-reveal">
              <div className="frag-label">⬡ Vault Fragment 3 Acquired</div>
              <div className="frag-value">{config.fragments[2]}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <button className="btn btn-primary" onClick={() => setScreen('boss')}>PROCEED TO FINAL STAGE →</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
