import { useEffect, useState, useRef } from 'react';
import { useGame } from '../context/GameContext';

const STORY = `Agents. The Mystic Vault — a fortress of encrypted data and digital secrets — has been locked down following a system breach. Three security layers stand between you and the vault core. Navigate the cipher gate, traverse the firewall maze, and override the corrupted command sequence. Only then can you unlock what lies within. Time is running out. Begin your infiltration.`;

const MAP_NODES = [
  { label: 'Login',        icon: '🔐', x: '8%',  y: '50%', status: 'active' },
  { label: 'Cipher Gate',  icon: '📜', x: '28%', y: '28%', status: '' },
  { label: 'Dark Maze',    icon: '🌑', x: '50%', y: '62%', status: '' },
  { label: 'Cmd Override', icon: '💻', x: '70%', y: '28%', status: '' },
  { label: 'Boss Stage',   icon: '⚡', x: '82%', y: '65%', status: '' },
  { label: 'Vault',        icon: '🏛️', x: '91%', y: '38%', status: '' },
];

export default function IntroScreen() {
  const { setScreen } = useGame();
  const [text, setText] = useState('');
  const [done, setDone] = useState(false);
  const idxRef = useRef(0);

  useEffect(() => {
    const iv = setInterval(() => {
      if (idxRef.current < STORY.length) {
        setText(STORY.slice(0, ++idxRef.current));
      } else {
        setDone(true);
        clearInterval(iv);
      }
    }, 28);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="screen">
      <div className="panel panel-lg">
        <p className="subtitle">— A Team Puzzle Challenge —</p>
        <h1>MYSTIC VAULT</h1>
        <div className="divider" />

        {/* Map */}
        <div className="map-view">
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
            {[[0,1],[1,2],[2,3],[3,4],[4,5]].map(([a, b], i) => {
              const na = MAP_NODES[a], nb = MAP_NODES[b];
              const x1 = parseFloat(na.x), y1 = parseFloat(na.y);
              const x2 = parseFloat(nb.x), y2 = parseFloat(nb.y);
              return <line key={i} x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`} stroke="#2a2a3a" strokeWidth="1" strokeDasharray="4 4" />;
            })}
          </svg>
          {MAP_NODES.map((n, i) => (
            <div key={i} className="map-node" style={{ left: n.x, top: n.y, transform: 'translate(-50%,-50%)' }}>
              <div className={`map-node-circle ${n.status}`}>{n.icon}</div>
              <div className="map-node-label">{n.label}</div>
            </div>
          ))}
        </div>

        <div className="divider" />

        <div className="voice-box">
          <div className="voice-speaker">⬡ System Broadcast</div>
          <div className="typewriter">
            {text}
            {!done && <span className="cursor-blink" />}
          </div>
        </div>

        <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
          <button className="btn btn-primary" style={{ fontSize: '0.9rem', padding: '1rem 2.5rem' }} onClick={() => setScreen('login')}>
            ENTER THE VAULT SYSTEM →
          </button>
        </div>
      </div>
    </div>
  );
}
