import { useRef, useState } from 'react';

export function useAudio() {
  const acRef   = useRef(null);
  const bgRef   = useRef(null);
  const [on, setOn] = useState(true);

  function ac() {
    if (!acRef.current) acRef.current = new (window.AudioContext || window.webkitAudioContext)();
    return acRef.current;
  }

  function tone(freq, type = 'sine', dur = 0.15, vol = 0.1, delay = 0) {
    if (!on) return;
    const ctx = ac();
    const osc = ctx.createOscillator();
    const g   = ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    osc.type = type; osc.frequency.value = freq;
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.start(t); osc.stop(t + dur + 0.01);
  }

  function playClick()   { tone(440, 'sine', 0.06, 0.08); }
  function playSuccess() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 'sine', 0.2, 0.1, i * 0.12)); }
  function playError()   { tone(180, 'sawtooth', 0.3, 0.15); tone(150, 'sawtooth', 0.3, 0.1, 0.15); }
  function playAlarm()   { for (let i = 0; i < 3; i++) { tone(880, 'square', 0.1, 0.08, i * 0.25); tone(660, 'square', 0.1, 0.08, i * 0.25 + 0.12); } }
  function playVaultOpen() {
    [261, 329, 392, 523, 659, 784].forEach((f, i) => tone(f, 'triangle', 0.3, 0.12, i * 0.1));
    setTimeout(() => [1047, 1319, 1568].forEach((f, i) => tone(f, 'sine', 0.4, 0.1, i * 0.15)), 700);
  }

  function startBg() {
    if (!on || bgRef.current) return;
    const ctx = ac();
    const g   = ctx.createGain(); g.gain.value = 0.03; g.connect(ctx.destination);
    bgRef.current = g;
    const freqs = [55, 73, 82, 55, 65, 73, 82, 98];
    let idx = 0;
    function beat() {
      if (!bgRef.current) return;
      const osc = ctx.createOscillator();
      osc.connect(bgRef.current); osc.type = 'triangle';
      osc.frequency.value = freqs[idx++ % freqs.length];
      const t = ctx.currentTime; osc.start(t); osc.stop(t + 0.4);
      setTimeout(beat, 800 + Math.random() * 400);
    }
    beat();
  }

  function toggle() {
    setOn(prev => {
      if (prev && bgRef.current) { bgRef.current = null; }
      return !prev;
    });
  }

  return { on, toggle, playClick, playSuccess, playError, playAlarm, playVaultOpen, startBg };
}
