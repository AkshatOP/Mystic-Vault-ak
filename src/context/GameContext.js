import React, { createContext, useContext, useState, useRef, useEffect } from 'react';

// ── Default puzzle config (editable via Admin panel) ─────────────────────────
export const DEFAULT_CONFIG = {
  difficulty: 'medium', // easy | medium | hard
  fragments: ['ORION', 'X17', 'OMEGA'],

  // Round 1 — Cipher Gate puzzles
  r1Puzzles: [
    {
      id: 0,
      label: 'Encrypted Message 1',
      type: 'cipher',
      encrypted: 'YDXOW',
      hint: 'Caesar Cipher (shift 3)',
      answer: 'VAULT',
    },
    {
      id: 1,
      label: 'Scrambled Word',
      type: 'scramble',
      encrypted: 'C-I-P-H-E-R',
      hint: 'Unscramble: RPIEHC',
      answer: 'CIPHER',
    },
    {
      id: 2,
      label: 'Logic Riddle',
      type: 'riddle',
      encrypted: 'I have keys but no locks. I have space but no room. You can enter but cannot go inside. What am I?',
      hint: 'Think about a computer peripheral',
      answer: 'KEYBOARD',
    },
  ],

  // Round 3 — Command Override
  r3Scrambled: ['EDEXCRPYT', 'VOERDRI', 'ETXECU', 'NTAIVTCEA', 'YALVRE'],
  r3Correct:   ['DECRYPT',   'OVERRIDE', 'EXECUTE', 'ACTIVATE', 'RELAY'],
  r3Sequence:  ['DECRYPT', 'OVERRIDE', 'EXECUTE', 'ACTIVATE'],
  r3Clue: '"First the vault must reveal its secrets, then bypass security, then activate the core, and finally transmit the unlock signal."',

  // Boss Stage — symbol sequence
  bossSymbols: [
    { sym: '🔑', label: 'The Key',     id: 'KEY'     },
    { sym: '⚡', label: 'The Surge',   id: 'SURGE'   },
    { sym: '🛡', label: 'The Shield',  id: 'SHIELD'  },
    { sym: '🔓', label: 'The Lock',    id: 'LOCK'    },
    { sym: '🌀', label: 'The Vortex',  id: 'VORTEX'  },
    { sym: '🔮', label: 'The Sphere',  id: 'SPHERE'  },
    { sym: '💠', label: 'The Diamond', id: 'DIAMOND' },
    { sym: '🗝️', label: 'The Relic',   id: 'RELIC'   },
  ],
  bossAnswer: ['KEY', 'SURGE', 'SHIELD', 'LOCK'],
  bossClue: 'To breach the vault, first present the Key. Then unleash the Surge to disable defences. The Shield absorbs the counter-attack. Finally, engage the Lock mechanism.',
};

// Difficulty modifiers
export const DIFFICULTY_SETTINGS = {
  easy:   { r1Count: 2, r3SeqLen: 3, bossSeqLen: 3, mazeSize: [11, 9],  visibility: 4, label: 'Easy'   },
  medium: { r1Count: 3, r3SeqLen: 4, bossSeqLen: 4, mazeSize: [15, 11], visibility: 3, label: 'Medium' },
  hard:   { r1Count: 3, r3SeqLen: 5, bossSeqLen: 5, mazeSize: [19, 15], visibility: 2, label: 'Hard'   },
};

const GameContext = createContext(null);

export function GameProvider({ children }) {
  const [team,      setTeam]      = useState(null);        // { id, name }
  const [screen,    setScreen]    = useState('intro');     // intro|login|r1|r2|r3|boss|final
  const [fragments, setFragments] = useState(['', '', '']);
  const [config,    setConfig]    = useState(DEFAULT_CONFIG);
  const [elapsed,   setElapsed]   = useState(0);
  const startRef = useRef(null);
  const timerRef = useRef(null);

  // Start/stop timer
  function startTimer() {
    if (timerRef.current) return;
    startRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    }, 500);
  }
  function stopTimer() {
    clearInterval(timerRef.current);
    timerRef.current = null;
  }
  useEffect(() => () => stopTimer(), []);

  function collectFragment(index, value) {
    setFragments(prev => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  }

  function resetGame() {
    stopTimer();
    setTeam(null);
    setScreen('intro');
    setFragments(['', '', '']);
    setElapsed(0);
    startRef.current = null;
  }

  // Difficulty helpers
  const diff = DIFFICULTY_SETTINGS[config.difficulty];

  return (
    <GameContext.Provider value={{
      team, setTeam,
      screen, setScreen,
      fragments, collectFragment,
      config, setConfig,
      elapsed, startTimer, stopTimer,
      diff,
      resetGame,
    }}>
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  return useContext(GameContext);
}
