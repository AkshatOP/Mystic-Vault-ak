import { useState } from 'react';
import { useGame, DIFFICULTY_SETTINGS } from '../context/GameContext';
import { showFlash } from '../components/Flash';

export default function AdminPanel({ onClose }) {
  const { config, setConfig } = useGame();
  const [tab, setTab] = useState('difficulty');
  const [local, setLocal] = useState(JSON.parse(JSON.stringify(config))); // deep clone

  function save() {
    setConfig(local);
    showFlash('Config saved!', 'success');
    onClose();
  }

  function update(path, value) {
    setLocal(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      const keys = path.split('.');
      let obj = next;
      for (let i = 0; i < keys.length - 1; i++) obj = obj[keys[i]];
      obj[keys[keys.length - 1]] = value;
      return next;
    });
  }

  // R1 puzzles
  function updatePuzzle(i, field, val) {
    const puzzles = JSON.parse(JSON.stringify(local.r1Puzzles));
    puzzles[i][field] = val;
    setLocal(prev => ({ ...prev, r1Puzzles: puzzles }));
  }
  function addPuzzle() {
    const puzzles = [...local.r1Puzzles, { id: Date.now(), label: 'New Puzzle', type: 'cipher', encrypted: '', hint: '', answer: '' }];
    setLocal(prev => ({ ...prev, r1Puzzles: puzzles }));
  }
  function removePuzzle(i) {
    const puzzles = local.r1Puzzles.filter((_, idx) => idx !== i);
    setLocal(prev => ({ ...prev, r1Puzzles: puzzles }));
  }

  // R3 scrambled commands
  function updateScrambled(i, val) {
    const a = [...local.r3Scrambled]; a[i] = val;
    setLocal(prev => ({ ...prev, r3Scrambled: a }));
  }
  function updateCorrect(i, val) {
    const a = [...local.r3Correct]; a[i] = val.toUpperCase();
    setLocal(prev => ({ ...prev, r3Correct: a }));
  }
  function updateSequence(i, val) {
    const a = [...local.r3Sequence]; a[i] = val.toUpperCase();
    setLocal(prev => ({ ...prev, r3Sequence: a }));
  }
  function addCommand() {
    setLocal(prev => ({
      ...prev,
      r3Scrambled: [...prev.r3Scrambled, ''],
      r3Correct:   [...prev.r3Correct, ''],
    }));
  }
  function removeCommand(i) {
    setLocal(prev => ({
      ...prev,
      r3Scrambled: prev.r3Scrambled.filter((_, idx) => idx !== i),
      r3Correct:   prev.r3Correct.filter((_, idx) => idx !== i),
    }));
  }
  function addSeqStep() {
    setLocal(prev => ({ ...prev, r3Sequence: [...prev.r3Sequence, ''] }));
  }
  function removeSeqStep(i) {
    setLocal(prev => ({ ...prev, r3Sequence: prev.r3Sequence.filter((_, idx) => idx !== i) }));
  }

  // Boss symbols
  function updateBossSymbol(i, field, val) {
    const syms = JSON.parse(JSON.stringify(local.bossSymbols));
    syms[i][field] = val;
    setLocal(prev => ({ ...prev, bossSymbols: syms }));
  }
  function updateBossAnswer(i, val) {
    const a = [...local.bossAnswer]; a[i] = val.toUpperCase();
    setLocal(prev => ({ ...prev, bossAnswer: a }));
  }
  function addBossSymbol() {
    const syms = [...local.bossSymbols, { sym: '⭐', label: 'New Symbol', id: 'SYM_' + Date.now() }];
    setLocal(prev => ({ ...prev, bossSymbols: syms }));
  }
  function removeBossSymbol(i) {
    setLocal(prev => ({ ...prev, bossSymbols: prev.bossSymbols.filter((_, idx) => idx !== i) }));
  }

  const TABS = [
    { id: 'difficulty', label: 'Difficulty' },
    { id: 'fragments',  label: 'Fragments'  },
    { id: 'r1',         label: 'Round 1'    },
    { id: 'r3',         label: 'Round 3'    },
    { id: 'boss',       label: 'Boss Stage' },
  ];

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.85)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
    }}>
      <div className="panel panel-lg" style={{ maxHeight: '90vh', overflowY: 'auto', maxWidth: 700 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.3rem' }}>⚙ ADMIN PANEL</h2>
          <button className="btn btn-sm btn-danger" onClick={onClose}>✕ CLOSE</button>
        </div>

        <div className="admin-tabs">
          {TABS.map(t => (
            <button key={t.id} className={`admin-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ── DIFFICULTY ── */}
        {tab === 'difficulty' && (
          <div className="admin-section">
            <h3>Select Difficulty</h3>
            <div className="diff-btns">
              {Object.entries(DIFFICULTY_SETTINGS).map(([key, val]) => (
                <div
                  key={key}
                  className={`diff-btn ${local.difficulty === key ? `active ${key}` : ''}`}
                  onClick={() => setLocal(prev => ({ ...prev, difficulty: key }))}
                >
                  {val.label}
                </div>
              ))}
            </div>
            <div style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid #1e1e2e', padding: '1rem', fontSize: '0.85rem', color: '#888', lineHeight: 2 }}>
              {Object.entries(DIFFICULTY_SETTINGS).map(([key, val]) => (
                <div key={key} style={{ color: local.difficulty === key ? 'var(--gold)' : '#555' }}>
                  <strong style={{ color: 'inherit' }}>{val.label}:</strong>&nbsp;
                  {val.r1Count} cipher puzzles · maze {val.mazeSize[0]}×{val.mazeSize[1]} · {val.visibility} cell visibility · {val.r3SeqLen} command steps · {val.bossSeqLen} boss symbols
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── FRAGMENTS ── */}
        {tab === 'fragments' && (
          <div className="admin-section">
            <h3>Vault Fragments</h3>
            <p style={{ fontSize: '0.82rem', color: '#777', marginBottom: '1rem' }}>These are the words teams collect and combine to form the final password.</p>
            {local.fragments.map((f, i) => (
              <div key={i} className="field-group">
                <div className="field-label">Fragment {i + 1}</div>
                <input type="text" value={f} onChange={e => update(`fragments.${i}`, e.target.value.toUpperCase())} style={{ textTransform: 'uppercase', letterSpacing: '0.15em' }} />
              </div>
            ))}
            <div style={{ marginTop: '0.5rem', padding: '0.75rem 1rem', background: 'rgba(0,0,0,0.3)', border: '1px solid #1e1e2e', fontSize: '0.82rem', color: '#888' }}>
              Final password will be: <span style={{ color: 'var(--gold)', fontFamily: 'Cinzel, serif', letterSpacing: '0.15em' }}>{local.fragments.join('-')}</span>
            </div>
          </div>
        )}

        {/* ── ROUND 1 ── */}
        {tab === 'r1' && (
          <div className="admin-section">
            <h3>Round 1 — Cipher Gate Puzzles</h3>
            <p style={{ fontSize: '0.82rem', color: '#777', marginBottom: '1rem' }}>
              Number of puzzles shown depends on difficulty (Easy=2, Medium/Hard=3).
            </p>
            {local.r1Puzzles.map((p, i) => (
              <div key={p.id} className="puzzle-editor">
                <div className="puzzle-editor-header">
                  <h4>Puzzle {i + 1}</h4>
                  <button className="btn btn-sm btn-danger" onClick={() => removePuzzle(i)}>Remove</button>
                </div>
                <div className="field-group">
                  <div className="field-label">Label</div>
                  <input type="text" value={p.label} onChange={e => updatePuzzle(i, 'label', e.target.value)} />
                </div>
                <div className="field-group">
                  <div className="field-label">Question / Encrypted Text (shown to player)</div>
                  <textarea value={p.encrypted} onChange={e => updatePuzzle(i, 'encrypted', e.target.value)} />
                </div>
                <div className="field-group">
                  <div className="field-label">Hint</div>
                  <input type="text" value={p.hint} onChange={e => updatePuzzle(i, 'hint', e.target.value)} />
                </div>
                <div className="field-group">
                  <div className="field-label">Answer (case-insensitive)</div>
                  <input type="text" value={p.answer} onChange={e => updatePuzzle(i, 'answer', e.target.value.toUpperCase())} style={{ textTransform: 'uppercase', letterSpacing: '0.15em' }} />
                </div>
              </div>
            ))}
            <button className="btn btn-sm btn-green add-item-btn" onClick={addPuzzle}>+ Add Puzzle</button>
          </div>
        )}

        {/* ── ROUND 3 ── */}
        {tab === 'r3' && (
          <div className="admin-section">
            <h3>Round 3 — Command Override</h3>

            <h4 style={{ marginTop: '1rem', marginBottom: '0.5rem' }}>Scrambled ↔ Correct Commands</h4>
            <p style={{ fontSize: '0.78rem', color: '#666', marginBottom: '0.75rem' }}>The scrambled version is shown to teams. They must type the correct version.</p>
            <div className="drag-items">
              {local.r3Scrambled.map((sc, i) => (
                <div key={i} className="drag-item">
                  <input type="text" value={sc} placeholder="Scrambled" onChange={e => updateScrambled(i, e.target.value.toUpperCase())} style={{ textTransform: 'uppercase', letterSpacing: '0.12em' }} />
                  <span style={{ color: '#555', padding: '0 0.3rem' }}>→</span>
                  <input type="text" value={local.r3Correct[i] || ''} placeholder="Correct" onChange={e => updateCorrect(i, e.target.value)} style={{ textTransform: 'uppercase', letterSpacing: '0.12em' }} />
                  <button className="del" onClick={() => removeCommand(i)}>✕</button>
                </div>
              ))}
            </div>
            <button className="btn btn-sm btn-green add-item-btn" onClick={addCommand}>+ Add Command</button>

            <div className="divider" />
            <h4 style={{ marginBottom: '0.5rem' }}>Correct Execution Sequence</h4>
            <p style={{ fontSize: '0.78rem', color: '#666', marginBottom: '0.75rem' }}>The order teams must drag commands into. Length depends on difficulty.</p>
            <div className="drag-items">
              {local.r3Sequence.map((s, i) => (
                <div key={i} className="drag-item">
                  <span style={{ color: '#555', fontSize: '0.75rem', minWidth: 20 }}>{i + 1}.</span>
                  <input type="text" value={s} placeholder="Command" onChange={e => updateSequence(i, e.target.value)} style={{ textTransform: 'uppercase', letterSpacing: '0.12em' }} />
                  <button className="del" onClick={() => removeSeqStep(i)}>✕</button>
                </div>
              ))}
            </div>
            <button className="btn btn-sm btn-green add-item-btn" onClick={addSeqStep}>+ Add Step</button>

            <div className="divider" />
            <h4 style={{ marginBottom: '0.5rem' }}>Clue Text</h4>
            <textarea value={local.r3Clue} onChange={e => setLocal(prev => ({ ...prev, r3Clue: e.target.value }))} style={{ minHeight: 80 }} />
          </div>
        )}

        {/* ── BOSS ── */}
        {tab === 'boss' && (
          <div className="admin-section">
            <h3>Boss Stage — Symbol Cipher</h3>

            <h4 style={{ marginBottom: '0.5rem' }}>Symbols Pool</h4>
            <div className="drag-items" style={{ flexDirection: 'column' }}>
              {local.bossSymbols.map((s, i) => (
                <div key={i} className="drag-item">
                  <input type="text" value={s.sym}   style={{ maxWidth: 60, textAlign: 'center', fontSize: '1.2rem' }} onChange={e => updateBossSymbol(i, 'sym', e.target.value)} />
                  <input type="text" value={s.label} placeholder="Label" onChange={e => updateBossSymbol(i, 'label', e.target.value)} />
                  <input type="text" value={s.id}    placeholder="ID (unique)" onChange={e => updateBossSymbol(i, 'id', e.target.value.toUpperCase())} style={{ maxWidth: 100, textTransform: 'uppercase', letterSpacing: '0.1em' }} />
                  <button className="del" onClick={() => removeBossSymbol(i)}>✕</button>
                </div>
              ))}
            </div>
            <button className="btn btn-sm btn-green add-item-btn" onClick={addBossSymbol}>+ Add Symbol</button>

            <div className="divider" />
            <h4 style={{ marginBottom: '0.5rem' }}>Correct Sequence (by Symbol ID)</h4>
            <p style={{ fontSize: '0.78rem', color: '#666', marginBottom: '0.5rem' }}>Length used depends on difficulty (Easy=3, Medium=4, Hard=5).</p>
            <div className="drag-items">
              {local.bossAnswer.map((a, i) => (
                <div key={i} className="drag-item">
                  <span style={{ color: '#555', fontSize: '0.75rem', minWidth: 20 }}>{i + 1}.</span>
                  <input type="text" value={a} placeholder="Symbol ID" onChange={e => updateBossAnswer(i, e.target.value)} style={{ textTransform: 'uppercase', letterSpacing: '0.12em' }} />
                  <button className="del" onClick={() => {
                    const n = local.bossAnswer.filter((_, idx) => idx !== i);
                    setLocal(prev => ({ ...prev, bossAnswer: n }));
                  }}>✕</button>
                </div>
              ))}
              <button className="btn btn-sm btn-green add-item-btn" onClick={() => setLocal(prev => ({ ...prev, bossAnswer: [...prev.bossAnswer, ''] }))}>+ Add Step</button>
            </div>

            <div className="divider" />
            <h4 style={{ marginBottom: '0.5rem' }}>Clue Text</h4>
            <textarea value={local.bossClue} onChange={e => setLocal(prev => ({ ...prev, bossClue: e.target.value }))} style={{ minHeight: 80 }} />
          </div>
        )}

        <div className="divider" />
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
          <button className="btn btn-sm" onClick={onClose}>CANCEL</button>
          <button className="btn btn-primary btn-sm" onClick={save}>SAVE CHANGES</button>
        </div>
      </div>
    </div>
  );
}
