import { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';
import { saveProgress } from '../supabase';
import { showFlash } from '../components/Flash';
import ProgressTrack from '../components/ProgressTrack';

const CELL = 36;
const LERP_SPEED = 0.14;

// ── Timing constants ──────────────────────────────────────────────────────────
const VISION_GRACE_S   = 45;   // seconds before vision starts shrinking
const VISION_SHRINK_S  = 60;   // seconds over which vision shrinks to 1
const BOT_IDLE_WARN_S  = 3;    // idle seconds before warning flash
const BOT_IDLE_SPAWN_S = 4;    // idle seconds before bot spawns
const BOT_GIVE_UP_S    = 75;   // bot despawns after this many seconds of chasing
const BOT_STEP_MS_EASY = 600;  // ms between each bot step on easy
const BOT_STEP_MS_HARD = 550;  // ms between each bot step on hard
const CHECKPOINT_EVERY = 30;   // auto-checkpoint every N steps

// ── Maze generator (recursive backtracker) ────────────────────────────────────
function generateMaze(cols, rows) {
  const cells = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      r, c,
      walls: { N: true, S: true, E: true, W: true },
      visited: false,
      explored: false,
      isCheckpoint: false,
    }))
  );

  function unvisitedNeighbors(r, c) {
    const ns = [];
    if (r > 0      && !cells[r-1][c].visited) ns.push({ r: r-1, c, dir: 'N', opp: 'S' });
    if (r < rows-1 && !cells[r+1][c].visited) ns.push({ r: r+1, c, dir: 'S', opp: 'N' });
    if (c > 0      && !cells[r][c-1].visited) ns.push({ r, c: c-1, dir: 'W', opp: 'E' });
    if (c < cols-1 && !cells[r][c+1].visited) ns.push({ r, c: c+1, dir: 'E', opp: 'W' });
    return ns;
  }

  const stack = [cells[0][0]];
  cells[0][0].visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const ns  = unvisitedNeighbors(cur.r, cur.c).filter(n => !cells[n.r][n.c].visited);
    if (ns.length) {
      const next = ns[Math.floor(Math.random() * ns.length)];
      cells[cur.r][cur.c].walls[next.dir] = false;
      cells[next.r][next.c].walls[next.opp] = false;
      cells[next.r][next.c].visited = true;
      stack.push(cells[next.r][next.c]);
    } else { stack.pop(); }
  }

  cells[0][0].explored = true;
  return cells;
}

// ── BFS shortest path for bot ─────────────────────────────────────────────────
function bfsPath(cells, rows, cols, from, to) {
  if (from.r === to.r && from.c === to.c) return [];
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const prev    = Array.from({ length: rows }, () => Array(cols).fill(null));
  const queue   = [from];
  visited[from.r][from.c] = true;
  const dirs = [
    { dr: -1, dc: 0, wall: 'N' },
    { dr:  1, dc: 0, wall: 'S' },
    { dr:  0, dc: -1, wall: 'W' },
    { dr:  0, dc:  1, wall: 'E' },
  ];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.r === to.r && cur.c === to.c) {
      const path = [];
      let node = cur;
      while (prev[node.r][node.c]) {
        path.unshift(node);
        node = prev[node.r][node.c];
      }
      return path;
    }
    for (const d of dirs) {
      const nr = cur.r + d.dr, nc = cur.c + d.dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (visited[nr][nc]) continue;
      if (cells[cur.r][cur.c].walls[d.wall]) continue;
      visited[nr][nc] = true;
      prev[nr][nc] = cur;
      queue.push({ r: nr, c: nc });
    }
  }
  return [];
}

// ── Particle system ────────────────────────────────────────────────────────────
function createParticle(x, y, hue = null) {
  const angle = Math.random() * Math.PI * 2;
  const speed = Math.random() * 1.8 + 0.4;
  return {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: 1,
    decay: Math.random() * 0.03 + 0.02,
    r: Math.random() * 2 + 1,
    hue: hue ?? (Math.random() > 0.6 ? 'gold' : 'blue'),
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
export default function Round2Screen({ audio }) {
  const { config, diff, team, collectFragment, setScreen } = useGame();
  const [COLS, ROWS] = diff.mazeSize;
  const BASE_VIS = diff.visibility;
  // Bot speed: harder difficulty = faster bot
  const BOT_STEP_MS = diff.visibility <= 2 ? BOT_STEP_MS_HARD
                    : diff.visibility <= 3 ? 700
                    : BOT_STEP_MS_EASY;

  // ── Canvas & render refs ──────────────────────────────────────────────────────
  const mazeRef    = useRef(null);
  const mmRef      = useRef(null);
  const cellsRef   = useRef(null);
  const rafRef     = useRef(null);
  const flickerRef = useRef(0);

  // ── Player state (all refs to avoid re-render stalls) ──────────────────────────
  const gridPos    = useRef({ r: 0, c: 0 });
  const pixelPos   = useRef({ x: CELL / 2, y: CELL / 2 });
  const targetPos  = useRef({ x: CELL / 2, y: CELL / 2 });
  const trail      = useRef([]);
  const particles  = useRef([]);
  const stepsRef   = useRef(0);
  const doneRef    = useRef(false);

  // ── Vision shrink ─────────────────────────────────────────────────────────────
  const mazeStartRef = useRef(Date.now());
  const visRef       = useRef(BASE_VIS); // live effective visibility

  // ── Checkpoint ───────────────────────────────────────────────────────────────
  const checkpointRef     = useRef({ r: 0, c: 0 });
  const checkpointPixelRef = useRef({ x: CELL / 2, y: CELL / 2 });
  const lastCheckStepRef  = useRef(0);

  // ── Bot state ─────────────────────────────────────────────────────────────────
  const botRef         = useRef(null);    // { r, c } grid pos, null = not active
  const botPixelRef    = useRef(null);    // { x, y } for lerp rendering
  const botTrail       = useRef([]);
  const botTargetRef   = useRef(null);
  const idleTimerRef   = useRef(Date.now());
  const botSpawnedAt   = useRef(null);
  const botStepTimer   = useRef(Date.now());
  const caughtFlashRef = useRef(0);       // frames to flash red after catch
  const warnFlashRef   = useRef(false);

  // ── React state ───────────────────────────────────────────────────────────────
  const [steps,     setSteps]     = useState(0);
  const [done,      setDone]      = useState(false);
  const [revealed,  setRevealed]  = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [deaths,    setDeaths]    = useState(0);

  // ── Init ──────────────────────────────────────────────────────────────────────
  useEffect(() => {
    cellsRef.current     = generateMaze(COLS, ROWS);
    pixelPos.current     = { x: CELL / 2, y: CELL / 2 };
    targetPos.current    = { x: CELL / 2, y: CELL / 2 };
    mazeStartRef.current = Date.now();
    rafRef.current       = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, []); // eslint-disable-line

  // ── Main render loop ──────────────────────────────────────────────────────────
  function loop() {
    flickerRef.current = (flickerRef.current + 1) % 240;
    const now = Date.now();

    // 1️⃣ Update shrinking vision
    const elapsed = (now - mazeStartRef.current) / 1000;
    if (elapsed > VISION_GRACE_S) {
      const shrinkProgress = Math.min(1, (elapsed - VISION_GRACE_S) / VISION_SHRINK_S);
      visRef.current = Math.max(1, BASE_VIS - shrinkProgress * (BASE_VIS - 1));
    } else {
      visRef.current = BASE_VIS;
    }

    // 2️⃣ Idle timer — bot warning + spawn
    if (!doneRef.current && botRef.current === null) {
      const idleSec = (now - idleTimerRef.current) / 1000;
      if (idleSec >= BOT_IDLE_WARN_S && idleSec < BOT_IDLE_SPAWN_S) {
        warnFlashRef.current = true;
      } else {
        warnFlashRef.current = false;
      }
      if (idleSec >= BOT_IDLE_SPAWN_S) {
        spawnBot();
      }
    }

    // 3️⃣ Bot movement
    if (botRef.current && !doneRef.current) {
      const chaseTime = (now - botSpawnedAt.current) / 1000;
      if (chaseTime > BOT_GIVE_UP_S) {
        despawnBot();
      } else if (now - botStepTimer.current >= BOT_STEP_MS) {
        botStepTimer.current = now;
        moveBotOnce();
      }
      // Lerp bot pixel to target
      if (botPixelRef.current && botTargetRef.current) {
        botPixelRef.current.x += (botTargetRef.current.x - botPixelRef.current.x) * 0.18;
        botPixelRef.current.y += (botTargetRef.current.y - botPixelRef.current.y) * 0.18;
        // Bot trail
        botTrail.current.push({ x: botPixelRef.current.x, y: botPixelRef.current.y });
        if (botTrail.current.length > 20) botTrail.current.shift();
      }
    }

    // 4️⃣ Player lerp
    const pp = pixelPos.current, tp = targetPos.current;
    pp.x += (tp.x - pp.x) * LERP_SPEED;
    pp.y += (tp.y - pp.y) * LERP_SPEED;
    trail.current.push({ x: pp.x, y: pp.y });
    if (trail.current.length > 28) trail.current.shift();

    // 5️⃣ Particles
    particles.current = particles.current
      .map(p => ({ ...p, x: p.x + p.vx, y: p.y + p.vy, life: p.life - p.decay, vy: p.vy + 0.04 }))
      .filter(p => p.life > 0);

    // 6️⃣ Caught flash cooldown
    if (caughtFlashRef.current > 0) caughtFlashRef.current--;

    drawMaze();
    drawMinimap();

    rafRef.current = requestAnimationFrame(loop);
  }

  // ── Spawn / despawn bot ────────────────────────────────────────────────────────
  function spawnBot() {
    // Spawn at a random explored cell far from the player
    const cells = cellsRef.current;
    const { r: pr, c: pc } = gridPos.current;
    const candidates = [];
    cells.forEach(row => row.forEach(cell => {
      if (cell.explored) {
        const d = Math.abs(cell.r - pr) + Math.abs(cell.c - pc);
        if (d >= 4) candidates.push(cell);
      }
    }));
    if (!candidates.length) return;
    const spawn = candidates[Math.floor(Math.random() * candidates.length)];
    botRef.current       = { r: spawn.r, c: spawn.c };
    botPixelRef.current  = { x: spawn.c * CELL + CELL / 2, y: spawn.r * CELL + CELL / 2 };
    botTargetRef.current = { ...botPixelRef.current };
    botSpawnedAt.current = Date.now();
    botStepTimer.current = Date.now();
    botTrail.current     = [];
    warnFlashRef.current = false;
    audio.playAlarm();
    showFlash('⚠ SECURITY BOT DETECTED', 'error', 2500);
  }

  function despawnBot() {
    botRef.current       = null;
    botPixelRef.current  = null;
    botTargetRef.current = null;
    botTrail.current     = [];
    idleTimerRef.current = Date.now();
  }

  // ── Move bot one step toward player via BFS ────────────────────────────────────
  function moveBotOnce() {
    const cells = cellsRef.current;
    const bot   = botRef.current;
    const player = gridPos.current;
    if (!bot || !cells) return;

    // Check catch
    if (bot.r === player.r && bot.c === player.c) {
      handleBotCatch();
      return;
    }

    const path = bfsPath(cells, ROWS, COLS, bot, player);
    if (!path.length) return;
    const next = path[0];
    botRef.current       = { r: next.r, c: next.c };
    botTargetRef.current = { x: next.c * CELL + CELL / 2, y: next.r * CELL + CELL / 2 };

    // Check catch again after step
    if (next.r === player.r && next.c === player.c) {
      handleBotCatch();
    }
  }

  // ── Bot catches player ─────────────────────────────────────────────────────────
  function handleBotCatch() {
    caughtFlashRef.current = 45; // ~0.75s of red flash at 60fps
    audio.playAlarm();
    showFlash('⚠ CAUGHT! Respawning at checkpoint…', 'error', 2000);
    setDeaths(d => d + 1);

    // Respawn player at checkpoint
    const cp = checkpointRef.current;
    gridPos.current  = { r: cp.r, c: cp.c };
    pixelPos.current = { x: cp.c * CELL + CELL / 2, y: cp.r * CELL + CELL / 2 };
    targetPos.current = { ...pixelPos.current };
    trail.current    = [];

    // Despawn bot + reset idle
    despawnBot();
  }

  // ── Auto checkpoint ────────────────────────────────────────────────────────────
  function tryCheckpoint(r, c) {
    const stepsSinceLast = stepsRef.current - lastCheckStepRef.current;
    if (stepsSinceLast >= CHECKPOINT_EVERY) {
      lastCheckStepRef.current = stepsRef.current;
      
      // Clear old checkpoint visually
      const oldCp = checkpointRef.current;
      if (cellsRef.current?.[oldCp.r]?.[oldCp.c]) {
        cellsRef.current[oldCp.r][oldCp.c].isCheckpoint = false;
      }

      checkpointRef.current    = { r, c };
      checkpointPixelRef.current = { x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 };
      
      // Mark new cell visually
      if (cellsRef.current?.[r]?.[c]) cellsRef.current[r][c].isCheckpoint = true;
      showFlash('⬡ Checkpoint saved', 'info', 1500);
    }
  }

  // ── Draw maze canvas ──────────────────────────────────────────────────────────
  function drawMaze() {
    const canvas = mazeRef.current;
    if (!canvas) return;
    const ctx   = canvas.getContext('2d');
    const C     = CELL;
    const W     = COLS * C;
    const H     = ROWS * C;
    const cells = cellsRef.current;
    if (!cells) return;

    const { r: pr, c: pc } = gridPos.current;
    const { x: px, y: py } = pixelPos.current;
    const flicker = flickerRef.current;
    const VIS     = visRef.current;

    // ── Background ──
    ctx.fillStyle = '#030308';
    ctx.fillRect(0, 0, W, H);

    // ── Red flash overlay on bot catch ──
    if (caughtFlashRef.current > 0) {
      const alpha = (caughtFlashRef.current / 45) * 0.45;
      ctx.fillStyle = `rgba(200, 0, 0, ${alpha})`;
      ctx.fillRect(0, 0, W, H);
    }

    // ── Idle warning pulse ──
    if (warnFlashRef.current) {
      const warnPulse = 0.5 + 0.5 * Math.sin(flicker * 0.25);
      ctx.fillStyle = `rgba(200, 50, 0, ${warnPulse * 0.12})`;
      ctx.fillRect(0, 0, W, H);
    }

    // ── Ambient player glow ──
    const ambGrad = ctx.createRadialGradient(px, py, 0, px, py, VIS * C * 1.1);
    ambGrad.addColorStop(0, 'rgba(30, 60, 120, 0.18)');
    ambGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ambGrad;
    ctx.fillRect(0, 0, W, H);

    // ── Draw cells ──
    cells.forEach((row, r) => row.forEach((cell, c) => {
      const dist = Math.sqrt((r - pr) ** 2 + (c - pc) ** 2);
      if (dist > VIS + 0.5) return;

      const rawOp = Math.max(0, 1 - dist / (VIS + 1.8));
      const op = rawOp * rawOp * (3 - 2 * rawOp);
      const x = c * C, y = r * C;
      const isExit = (r === ROWS - 1 && c === COLS - 1);
      const isCp   = cell.isCheckpoint;

      // Floor
      if (isExit) {
        const pulse = 0.5 + 0.5 * Math.sin(flicker * 0.07);
        ctx.fillStyle = `rgba(0, ${80 + pulse * 60}, 40, ${op * (0.35 + pulse * 0.1)})`;
      } else if (isCp) {
        const pulse = 0.5 + 0.5 * Math.sin(flicker * 0.1);
        ctx.fillStyle = `rgba(${180 + pulse * 40}, ${140 + pulse * 30}, 20, ${op * 0.25})`;
      } else {
        ctx.fillStyle = `rgba(12, 12, 28, ${op * 0.15})`;
      }
      ctx.fillRect(x, y, C, C);

      // Walls
      const wallAlpha  = op * 0.85;
      const flkAmt     = dist > VIS * 0.6 ? 0.05 * Math.sin(flicker * 0.09 + r * 3.1 + c * 1.7) : 0;
      const actualAlpha = Math.max(0, wallAlpha + flkAmt);

      const wc1 = isExit ? `rgba(20,180,80,${actualAlpha})`  : `rgba(160,120,35,${actualAlpha})`;
      const wc2 = isExit ? `rgba(0,100,40,${actualAlpha*.5})`: `rgba(80,60,15,${actualAlpha*.4})`;

      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 3;
      const drawWall = (x1, y1, x2, y2) => {
        const g = ctx.createLinearGradient(x1, y1, x2, y2);
        g.addColorStop(0, wc1); g.addColorStop(0.5, wc2); g.addColorStop(1, wc1);
        ctx.strokeStyle = g;
        ctx.shadowColor = isExit ? 'rgba(0,255,100,0.3)' : 'rgba(200,150,40,0.3)';
        ctx.shadowBlur  = 6;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.shadowBlur  = 0;
      };
      const pad = 1;
      if (cell.walls.N) drawWall(x+pad, y, x+C-pad, y);
      if (cell.walls.S) drawWall(x+pad, y+C, x+C-pad, y+C);
      if (cell.walls.W) drawWall(x, y+pad, x, y+C-pad);
      if (cell.walls.E) drawWall(x+C, y+pad, x+C, y+C-pad);

      // EXIT label
      if (isExit) {
        const pulse = 0.5 + 0.5 * Math.sin(flicker * 0.07);
        ctx.fillStyle = `rgba(0,${180+pulse*75},100,${op*(0.7+pulse*0.3)})`;
        ctx.font = `bold ${10+pulse*2}px 'Cinzel',serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,255,100,0.8)'; ctx.shadowBlur = 8+pulse*8;
        ctx.fillText('EXIT', x+C/2, y+C/2);
        ctx.shadowBlur = 0;
      }

      // Checkpoint marker
      if (isCp && !(r===pr && c===pc)) {
        const pulse = 0.5 + 0.5 * Math.sin(flicker * 0.1);
        ctx.fillStyle = `rgba(200,170,40,${op*(0.5+pulse*0.4)})`;
        ctx.font = `${10+pulse*2}px serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(255,200,40,0.7)'; ctx.shadowBlur = 6+pulse*4;
        ctx.fillText('⬡', x+C/2, y+C/2);
        ctx.shadowBlur = 0;
      }
    }));

    // ── Vision shrink progress bar (top edge of canvas) ──────────────────────────
    {
      const elapsed = (Date.now() - mazeStartRef.current) / 1000;
      if (elapsed > VISION_GRACE_S) {
        const pct = Math.min(1, (elapsed - VISION_GRACE_S) / VISION_SHRINK_S);
        // Bar shrinks left→right: shows how much vision is left
        const barW = W * (1 - pct);
        const r1 = Math.floor(201 * pct), g1 = Math.floor(168 * (1-pct));
        ctx.fillStyle = `rgba(${r1},${g1},30,0.7)`;
        ctx.fillRect(0, 0, barW, 4);
        // Dim label
        ctx.fillStyle = `rgba(255,${Math.floor(150*(1-pct))},30,0.8)`;
        ctx.font = '9px monospace';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText('VISION DECAYING', 4, 6);
      }
    }

    // ── Blue player light trail ──
    {
      const t = trail.current;
      for (let i = 1; i < t.length; i++) {
        const alpha  = (i / t.length) * 0.45;
        const radius = 2 + (i / t.length) * 4;
        const g = ctx.createRadialGradient(t[i].x, t[i].y, 0, t[i].x, t[i].y, radius);
        g.addColorStop(0, `rgba(80,160,255,${alpha})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(t[i].x, t[i].y, radius, 0, Math.PI*2); ctx.fill();
      }
    }

    // ── Red bot trail ──
    if (botPixelRef.current) {
      const bt = botTrail.current;
      for (let i = 1; i < bt.length; i++) {
        const alpha  = (i / bt.length) * 0.5;
        const radius = 1.5 + (i / bt.length) * 3.5;
        const g = ctx.createRadialGradient(bt[i].x, bt[i].y, 0, bt[i].x, bt[i].y, radius);
        g.addColorStop(0, `rgba(255,40,40,${alpha})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(bt[i].x, bt[i].y, radius, 0, Math.PI*2); ctx.fill();
      }
    }

    // ── Player orb ──
    {
      const orbR = CELL / 2.8;
      const pulse = 0.5 + 0.5 * Math.sin(flicker * 0.12);
      // Idle danger warning: shift orb color toward yellow
      const idleSec = (Date.now() - idleTimerRef.current) / 1000;
      const danger  = botRef.current ? 0 : Math.min(1, Math.max(0, (idleSec - BOT_IDLE_WARN_S + 1) / (BOT_IDLE_SPAWN_S - BOT_IDLE_WARN_S)));

      const coreR = Math.floor(160 + danger * 95);
      const coreG = Math.floor(210 - danger * 160);

      const coreG_ = ctx.createRadialGradient(px, py, 0, px, py, orbR * 0.5);
      coreG_.addColorStop(0, 'rgba(255,255,255,1)');
      coreG_.addColorStop(1, `rgba(${coreR},${coreG},255,0.9)`);
      ctx.fillStyle = coreG_;
      ctx.shadowColor = `rgba(${coreR},${coreG},255,0.9)`; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.arc(px, py, orbR * 0.5, 0, Math.PI*2); ctx.fill();

      const haloG = ctx.createRadialGradient(px, py, orbR*0.4, px, py, orbR*1.6);
      haloG.addColorStop(0, `rgba(${coreR/2},${coreG/2},255,0.35)`);
      haloG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = haloG; ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(px, py, orbR*1.6, 0, Math.PI*2); ctx.fill();

      ctx.strokeStyle = `rgba(${coreR/2+50},200,255,${0.3+pulse*0.3})`;
      ctx.lineWidth = 1.2; ctx.shadowColor = 'rgba(100,200,255,0.5)'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(px, py, orbR*(1.1+pulse*0.25), 0, Math.PI*2); ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // ── Red bot orb ──
    if (botPixelRef.current) {
      const { x: bx, y: by } = botPixelRef.current;
      const orbR  = CELL / 2.8;
      const pulse = 0.5 + 0.5 * Math.sin(flicker * 0.18);

      const coreG = ctx.createRadialGradient(bx, by, 0, bx, by, orbR*0.5);
      coreG.addColorStop(0, 'rgba(255,255,200,1)');
      coreG.addColorStop(1, 'rgba(255,60,30,0.95)');
      ctx.fillStyle = coreG;
      ctx.shadowColor = 'rgba(255,40,40,1)'; ctx.shadowBlur = 22;
      ctx.beginPath(); ctx.arc(bx, by, orbR*0.5, 0, Math.PI*2); ctx.fill();

      const haloG = ctx.createRadialGradient(bx, by, orbR*0.4, bx, by, orbR*2);
      haloG.addColorStop(0, 'rgba(255,40,40,0.4)');
      haloG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = haloG; ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(bx, by, orbR*2, 0, Math.PI*2); ctx.fill();

      // Pulsing red ring around bot
      ctx.strokeStyle = `rgba(255,60,40,${0.4+pulse*0.5})`;
      ctx.lineWidth = 1.5; ctx.shadowColor = 'rgba(255,40,40,0.8)'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(bx, by, orbR*(1.2+pulse*0.4), 0, Math.PI*2); ctx.stroke();
      ctx.shadowBlur = 0;

      // HUNTER label above bot
      const distToPlayer = Math.sqrt((botRef.current.r-gridPos.current.r)**2+(botRef.current.c-gridPos.current.c)**2);
      if (distToPlayer < VIS + 1) {
        ctx.fillStyle = `rgba(255,80,60,${0.6+pulse*0.4})`;
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.shadowColor = 'rgba(255,0,0,0.8)'; ctx.shadowBlur = 6;
        ctx.fillText('HUNTER', bx, by - orbR*1.8);
        ctx.shadowBlur = 0;
      }
    }

    // ── Particles ──
    particles.current.forEach(p => {
      const color = p.hue === 'gold' ? `rgba(255,200,60,${p.life*0.8})`
                  : p.hue === 'red'  ? `rgba(255,80,40,${p.life*0.8})`
                  : `rgba(80,160,255,${p.life*0.8})`;
      const g2 = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r*2);
      g2.addColorStop(0, color); g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r*2, 0, Math.PI*2); ctx.fill();
    });

    // ── Vignette ──
    const vigGrad = ctx.createRadialGradient(W/2, H/2, Math.min(W,H)*0.25, W/2, H/2, Math.max(W,H)*0.75);
    vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
    vigGrad.addColorStop(1, 'rgba(0,0,5,0.65)');
    ctx.fillStyle = vigGrad;
    ctx.fillRect(0, 0, W, H);
  }

  // ── Draw minimap ──────────────────────────────────────────────────────────────
  function drawMinimap() {
    const canvas = mmRef.current;
    if (!canvas) return;
    const ctx   = canvas.getContext('2d');
    const MC    = 5;
    const cells = cellsRef.current;
    if (!cells) return;
    const { r: pr, c: pc } = gridPos.current;
    const flicker = flickerRef.current;
    const cpCell  = checkpointRef.current;

    ctx.fillStyle = 'rgba(3,3,12,0.92)';
    ctx.fillRect(0, 0, COLS * MC, ROWS * MC);

    cells.forEach((row, r) => row.forEach((cell, c) => {
      if (!cell.explored) return;
      const x = c * MC, y = r * MC;
      const isPlayer = (r === pr && c === pc);
      const isExit   = (r === ROWS-1 && c === COLS-1);
      const isCp     = (r === cpCell.r && c === cpCell.c && !(r===0&&c===0));
      const isBot    = botRef.current && (r === botRef.current.r && c === botRef.current.c);

      if (isPlayer) {
        const pulse = 0.7 + 0.3 * Math.sin(flicker * 0.18);
        ctx.fillStyle = `rgba(80,160,255,${pulse})`;
      } else if (isBot) {
        const pulse = 0.7 + 0.3 * Math.sin(flicker * 0.25);
        ctx.fillStyle = `rgba(255,50,30,${pulse})`;
      } else if (isExit) {
        ctx.fillStyle = 'rgba(0,220,100,0.85)';
      } else if (isCp) {
        const pulse = 0.6 + 0.4 * Math.sin(flicker * 0.1);
        ctx.fillStyle = `rgba(200,160,30,${pulse})`;
      } else {
        ctx.fillStyle = 'rgba(90,70,25,0.55)';
      }
      ctx.fillRect(x+1, y+1, MC-2, MC-2);

      ctx.strokeStyle = 'rgba(50,40,15,0.7)'; ctx.lineWidth = 0.5;
      if (cell.walls.N){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+MC,y);ctx.stroke();}
      if (cell.walls.S){ctx.beginPath();ctx.moveTo(x,y+MC);ctx.lineTo(x+MC,y+MC);ctx.stroke();}
      if (cell.walls.W){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+MC);ctx.stroke();}
      if (cell.walls.E){ctx.beginPath();ctx.moveTo(x+MC,y);ctx.lineTo(x+MC,y+MC);ctx.stroke();}
    }));

    // Exit always visible
    const ex = (COLS-1)*MC, ey = (ROWS-1)*MC;
    const pulse = 0.5 + 0.5 * Math.sin(flicker * 0.09);
    ctx.fillStyle = `rgba(0,${180+pulse*75},80,0.9)`;
    ctx.fillRect(ex+1, ey+1, MC-2, MC-2);
  }

  // ── Player move ───────────────────────────────────────────────────────────────
  function move(dr, dc) {
    if (doneRef.current) return;
    const cells = cellsRef.current;
    const { r, c } = gridPos.current;
    const dirMap = { '-10': 'N', '10': 'S', '0-1': 'W', '01': 'E' };
    const dir = dirMap[`${dr}${dc}`];
    if (!dir || cells[r][c].walls[dir]) {
      const bx = pixelPos.current.x + dc * CELL * 0.6;
      const by = pixelPos.current.y + dr * CELL * 0.6;
      for (let i = 0; i < 6; i++) particles.current.push(createParticle(bx, by));
      audio.playClick();
      return;
    }
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;

    // Reset idle timer on any movement
    idleTimerRef.current = Date.now();

    gridPos.current   = { r: nr, c: nc };
    targetPos.current = { x: nc * CELL + CELL / 2, y: nr * CELL + CELL / 2 };
    cells[nr][nc].explored = true;
    stepsRef.current++;
    setSteps(stepsRef.current);
    audio.playClick();

    for (let i = 0; i < 3; i++) particles.current.push(createParticle(pixelPos.current.x, pixelPos.current.y));

    // Auto-checkpoint
    tryCheckpoint(nr, nc);

    if (nr === ROWS-1 && nc === COLS-1) mazeComplete();
  }

  // ── Maze complete ─────────────────────────────────────────────────────────────
  async function mazeComplete() {
    doneRef.current = true;
    setDone(true);
    despawnBot();
    const cx = pixelPos.current.x, cy = pixelPos.current.y;
    for (let i = 0; i < 40; i++) particles.current.push(createParticle(cx, cy, 'gold'));
    collectFragment(1, config.fragments[1]);
    audio.playSuccess();
    showFlash(`Fragment 2 unlocked: ${config.fragments[1]}`, 'info', 4000);
    setCelebrate(true);
    setTimeout(() => setRevealed(true), 600);
    if (team) await saveProgress(team.id, { currentRound: 3, fragment2: config.fragments[1], mazeSteps: stepsRef.current });
  }

  // ── Keyboard ──────────────────────────────────────────────────────────────────
  const moveRef = useRef(null);
  moveRef.current = move;

  useEffect(() => {
    const keyMap = {
      ArrowUp:[-1,0], ArrowDown:[1,0], ArrowLeft:[0,-1], ArrowRight:[0,1],
      w:[-1,0], s:[1,0], a:[0,-1], d:[0,1],
      W:[-1,0], S:[1,0], A:[0,-1], D:[0,1],
    };
    const handler = e => {
      const d = keyMap[e.key];
      if (d) { e.preventDefault(); moveRef.current(...d); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []); // eslint-disable-line

  // ── Dimensions ───────────────────────────────────────────────────────────────
  const W = COLS * CELL, H = ROWS * CELL;
  const MM_SCALE = 6;
  const displayW = Math.min(W, 560);
  const displayH = displayW * H / W;

  // ── Vision shrink % for HUD ───────────────────────────────────────────────────
  const visPercent = Math.round((visRef.current / BASE_VIS) * 100);

  return (
    <div className="screen screen-padded maze-screen-entry">
      <div className="panel panel-lg" style={{ overflow: 'visible' }}>
        <h2>⬡ SECURITY LAYER II</h2>
        <p className="subtitle">
          Dark Maze
          <span className={`diff-badge ${config.difficulty}`}>{config.difficulty}</span>
        </p>
        <ProgressTrack current={2} />

        <div className="voice-box">
          <div className="voice-speaker">⬡ Vault AI — FIREWALL ACTIVE</div>
          Navigate to the EXIT. Stay still and a Security Bot will hunt you. Vision degrades over time.
        </div>

        <div style={{ display: 'flex', gap: '2rem', alignItems: 'flex-start', justifyContent: 'center', flexWrap: 'wrap', marginTop: '1rem' }}>
          {/* Maze */}
          <div>
            <div style={{ fontSize: '0.62rem', letterSpacing: '0.15em', color: '#444', textTransform: 'uppercase', marginBottom: '0.5rem', textAlign: 'center' }}>
              WASD &nbsp;|&nbsp; Arrow Keys
            </div>
            <div className="maze-wrap">
              <canvas ref={mazeRef} id="maze-canvas" width={W} height={H} style={{ width: displayW, height: displayH }} />
              <canvas ref={mmRef}   id="minimap" width={COLS*MM_SCALE} height={ROWS*MM_SCALE} style={{ width: COLS*MM_SCALE, height: ROWS*MM_SCALE }} />
            </div>

            {/* Mobile D-Pad */}
            <div className="maze-dpad">
              <button className="dpad-btn dpad-up"    onPointerDown={() => moveRef.current(-1, 0)}>▲</button>
              <div className="dpad-row">
                <button className="dpad-btn dpad-left"  onPointerDown={() => moveRef.current(0, -1)}>◀</button>
                <div className="dpad-center">⬡</div>
                <button className="dpad-btn dpad-right" onPointerDown={() => moveRef.current(0, 1)}>▶</button>
              </div>
              <button className="dpad-btn dpad-down"  onPointerDown={() => moveRef.current(1, 0)}>▼</button>
            </div>
          </div>

          {/* Side panel */}
          <div style={{ minWidth: 155 }}>
            <h3 style={{ fontSize: '0.8rem', marginBottom: '0.8rem' }}>Controls</h3>
            <div style={{ fontSize: '0.8rem', color: '#666', lineHeight: 2.2 }}>
              <div>W / ↑&nbsp;&nbsp; Move up</div>
              <div>S / ↓&nbsp;&nbsp; Move down</div>
              <div>A / ←&nbsp;&nbsp; Move left</div>
              <div>D / →&nbsp;&nbsp; Move right</div>
            </div>
            <div className="divider" style={{ margin: '0.8rem 0' }} />

            <div style={{ fontSize: '0.72rem', color: '#555', marginBottom: '0.2rem' }}>Steps</div>
            <div style={{ fontFamily: 'Cinzel,serif', fontSize: '1.3rem', color: 'var(--gold)', textShadow: 'var(--glow-gold)' }}>{steps}</div>

            <div style={{ fontSize: '0.72rem', color: '#555', margin: '0.6rem 0 0.2rem' }}>Deaths</div>
            <div style={{ fontFamily: 'Cinzel,serif', fontSize: '1.1rem', color: deaths > 0 ? 'var(--red)' : '#444' }}>{deaths}</div>

            <div style={{ fontSize: '0.72rem', color: '#555', margin: '0.6rem 0 0.2rem' }}>Vision</div>
            <div className="maze-vis-bar">
              <div className="maze-vis-fill" style={{ width: `${visPercent}%`, background: visPercent > 60 ? 'var(--gold)' : visPercent > 30 ? '#c85' : 'var(--red)' }} />
            </div>
            <div style={{ fontSize: '0.65rem', color: '#555', marginTop: '0.2rem' }}>{visPercent}% visibility</div>

            {done && (
              <div style={{ fontSize: '0.8rem', color: 'var(--green)', marginTop: '0.6rem', animation: 'fadeUp 0.4s ease' }}>
                ✓ Firewall bypassed!
              </div>
            )}
          </div>
        </div>

        {/* Fragment reveal */}
        {celebrate && (
          <div className={`maze-celebrate ${revealed ? 'maze-celebrate--in' : ''}`}>
            {revealed && (
              <>
                <div className="frag-reveal">
                  <div className="frag-label">⬡ Vault Fragment 2 Acquired</div>
                  <div className="frag-value">{config.fragments[1]}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <button className="btn btn-primary" onClick={() => setScreen('r3')}>
                    ADVANCE TO LAYER III →
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
