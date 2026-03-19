import { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';
import { saveProgress } from '../supabase';
import { showFlash } from '../components/Flash';
import ProgressTrack from '../components/ProgressTrack';

const CELL = 38;

function generateMaze(cols, rows) {
  const cells = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      r, c, walls: { N: true, S: true, E: true, W: true }, visited: false, explored: false,
    }))
  );
  function neighbors(r, c) {
    const ns = [];
    if (r > 0       && !cells[r-1][c].visited) ns.push({ r: r-1, c, dir: 'N', opp: 'S' });
    if (r < rows-1  && !cells[r+1][c].visited) ns.push({ r: r+1, c, dir: 'S', opp: 'N' });
    if (c > 0       && !cells[r][c-1].visited) ns.push({ r, c: c-1, dir: 'W', opp: 'E' });
    if (c < cols-1  && !cells[r][c+1].visited) ns.push({ r, c: c+1, dir: 'E', opp: 'W' });
    return ns;
  }
  const stack = [cells[0][0]]; cells[0][0].visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const ns  = neighbors(cur.r, cur.c).filter(n => !cells[n.r][n.c].visited);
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

export default function Round2Screen({ audio }) {
  const { config, diff, team, collectFragment, setScreen } = useGame();
  const [COLS, ROWS] = diff.mazeSize;
  const VIS = diff.visibility;

  const mazeRef   = useRef(null);
  const mmRef     = useRef(null);
  const cellsRef  = useRef(null);
  const playerRef = useRef({ r: 0, c: 0 });
  const stepsRef  = useRef(0);

  const [steps,   setSteps]   = useState(0);
  const [done,    setDone]    = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    cellsRef.current = generateMaze(COLS, ROWS);
    draw();
  }, []);

  function draw() {
    const mc = mazeRef.current; const mmC = mmRef.current;
    if (!mc || !mmC) return;
    const ctx = mc.getContext('2d');
    const C = CELL;
    const cells = cellsRef.current;
    const { r: pr, c: pc } = playerRef.current;

    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, COLS * C, ROWS * C);

    cells.forEach((row, r) => row.forEach((cell, c) => {
      const dist = Math.max(Math.abs(r - pr), Math.abs(c - pc));
      if (dist > VIS) return;
      const op = 1 - dist / VIS * 0.55;
      const x = c * C, y = r * C;
      if (r === ROWS-1 && c === COLS-1) ctx.fillStyle = `rgba(0,80,40,${op})`;
      else ctx.fillStyle = `rgba(10,10,25,${op})`;
      ctx.fillRect(x, y, C, C);
      ctx.strokeStyle = `rgba(100,80,30,${op})`; ctx.lineWidth = 1.5;
      if (cell.walls.N) { ctx.beginPath(); ctx.moveTo(x, y);   ctx.lineTo(x+C, y);   ctx.stroke(); }
      if (cell.walls.S) { ctx.beginPath(); ctx.moveTo(x, y+C); ctx.lineTo(x+C, y+C); ctx.stroke(); }
      if (cell.walls.W) { ctx.beginPath(); ctx.moveTo(x, y);   ctx.lineTo(x, y+C);   ctx.stroke(); }
      if (cell.walls.E) { ctx.beginPath(); ctx.moveTo(x+C, y); ctx.lineTo(x+C, y+C); ctx.stroke(); }
      if (r === ROWS-1 && c === COLS-1) {
        ctx.fillStyle = `rgba(0,255,136,${op})`; ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('EXIT', x+C/2, y+C/2);
      }
    }));

    const px = pc*C+C/2, py = pr*C+C/2;
    const g = ctx.createRadialGradient(px, py, 2, px, py, C/4);
    g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(100,150,255,0.8)');
    ctx.beginPath(); ctx.arc(px, py, C/4, 0, Math.PI*2); ctx.fillStyle = g; ctx.fill();

    // Minimap
    const mm = mmC.getContext('2d'); const MC = 5;
    mm.fillStyle = 'rgba(5,5,15,0.9)'; mm.fillRect(0, 0, COLS*MC, ROWS*MC);
    cells.forEach((row, r) => row.forEach((cell, c) => {
      if (!cell.explored) return;
      const x = c*MC, y = r*MC;
      mm.fillStyle = (r===playerRef.current.r && c===playerRef.current.c) ? '#4488ff' : 'rgba(100,80,30,0.6)';
      mm.fillRect(x+1, y+1, MC-2, MC-2);
      mm.strokeStyle = 'rgba(60,50,20,0.8)'; mm.lineWidth = 0.5;
      if (cell.walls.N){mm.beginPath();mm.moveTo(x,y);mm.lineTo(x+MC,y);mm.stroke();}
      if (cell.walls.S){mm.beginPath();mm.moveTo(x,y+MC);mm.lineTo(x+MC,y+MC);mm.stroke();}
      if (cell.walls.W){mm.beginPath();mm.moveTo(x,y);mm.lineTo(x,y+MC);mm.stroke();}
      if (cell.walls.E){mm.beginPath();mm.moveTo(x+MC,y);mm.lineTo(x+MC,y+MC);mm.stroke();}
    }));
    mm.fillStyle = 'rgba(0,255,100,0.7)';
    mm.fillRect((COLS-1)*MC+1, (ROWS-1)*MC+1, MC-2, MC-2);
  }

  function move(dr, dc) {
    if (done) return;
    const cells = cellsRef.current;
    const { r, c } = playerRef.current;
    const dirMap = { '-10': 'N', '10': 'S', '0-1': 'W', '01': 'E' };
    const key = `${dr}${dc}`;
    const dir = dirMap[key];
    if (!dir || cells[r][c].walls[dir]) return;
    const nr = r+dr, nc = c+dc;
    if (nr<0||nr>=ROWS||nc<0||nc>=COLS) return;
    playerRef.current = { r: nr, c: nc };
    cells[nr][nc].explored = true;
    stepsRef.current++;
    setSteps(stepsRef.current);
    audio.playClick();
    draw();
    if (nr === ROWS-1 && nc === COLS-1) mazeComplete();
  }

  async function mazeComplete() {
    setDone(true);
    collectFragment(1, config.fragments[1]);
    audio.playSuccess();
    showFlash(`Fragment 2 unlocked: ${config.fragments[1]}`, 'info', 4000);
    setRevealed(true);
    if (team) await saveProgress(team.id, { currentRound: 3, fragment2: config.fragments[1], mazeSteps: stepsRef.current });
  }

  useEffect(() => {
    function handler(e) {
      const map = { ArrowUp: [-1,0], ArrowDown: [1,0], ArrowLeft: [0,-1], ArrowRight: [0,1], w:[-1,0], s:[1,0], a:[0,-1], d:[0,1], W:[-1,0], S:[1,0], A:[0,-1], D:[0,1] };
      const d = map[e.key];
      if (d) { e.preventDefault(); move(...d); }
    }
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [done]);

  const W = COLS * CELL, H = ROWS * CELL;
  const MC = 5;
  const displayW = Math.min(W, 480);

  return (
    <div className="screen screen-padded">
      <div className="panel panel-lg">
        <h2>⬡ SECURITY LAYER II</h2>
        <p className="subtitle">
          Dark Maze
          <span className={`diff-badge ${config.difficulty}`}>{config.difficulty}</span>
        </p>
        <ProgressTrack current={2} />

        <div className="voice-box">
          <div className="voice-speaker">⬡ Vault AI</div>
          You have entered the firewall maze. Navigate to the EXIT. Your explored path is tracked in the minimap.
        </div>

        <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'flex-start', justifyContent: 'center', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '0.65rem', letterSpacing: '0.15em', color: '#555', textTransform: 'uppercase', marginBottom: '0.4rem', textAlign: 'center' }}>
              WASD or Arrow Keys
            </div>
            <div className="maze-wrap">
              <canvas ref={mazeRef} id="maze-canvas" width={W} height={H} style={{ width: displayW, height: displayW * H / W }} />
              <canvas ref={mmRef}   id="minimap"     width={COLS*MC} height={ROWS*MC} style={{ width: COLS*MC, height: ROWS*MC }} />
            </div>
          </div>
          <div style={{ minWidth: 160 }}>
            <h3 style={{ fontSize: '0.82rem' }}>Controls</h3>
            <div style={{ fontSize: '0.82rem', color: '#777', lineHeight: 2.1 }}>
              <div>W / ↑ &nbsp; Move up</div>
              <div>S / ↓ &nbsp; Move down</div>
              <div>A / ← &nbsp; Move left</div>
              <div>D / → &nbsp; Move right</div>
            </div>
            <div className="divider" style={{ margin: '0.8rem 0' }} />
            <div style={{ fontSize: '0.78rem', color: '#666' }}>Steps: {steps}</div>
            {done && <div style={{ fontSize: '0.82rem', color: 'var(--green)', marginTop: '0.4rem' }}>Firewall bypassed!</div>}
          </div>
        </div>

        {revealed && (
          <>
            <div className="frag-reveal">
              <div className="frag-label">⬡ Vault Fragment 2 Acquired</div>
              <div className="frag-value">{config.fragments[1]}</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <button className="btn btn-primary" onClick={() => setScreen('r3')}>ADVANCE TO LAYER III →</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
