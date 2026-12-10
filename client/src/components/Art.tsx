import { useId, type ReactNode } from 'react';
import type { BlockKind } from '../plans';

/* Deterministic pixel art: every shape is generated from a seed so it renders the same on each load. */

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(text: string) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

/** Quantizes a mountain outline to a block grid so slopes read as stacked blocks. */
function ridge(peaks: [number, number][], block: number, bottom: number) {
  const start = peaks[0][0];
  const end = peaks[peaks.length - 1][0];
  let path = `M${start} ${bottom}`;
  for (let x = start; x < end; x += block) {
    const middle = x + block / 2;
    const index = Math.max(0, peaks.findIndex(([px], i) => i > 0 && px >= middle) - 1);
    const [x0, y0] = peaks[index];
    const [x1, y1] = peaks[index + 1] ?? peaks[index];
    const y = x1 === x0 ? y0 : y0 + ((y1 - y0) * (middle - x0)) / (x1 - x0);
    path += `V${Math.round(y / block) * block}H${x + block}`;
  }
  return `${path}V${bottom}Z`;
}

function Mountain({ peaks, block, bottom, fill, snow, snowLine, clip }: {
  peaks: [number, number][]; block: number; bottom: number; fill: string;
  snow?: string; snowLine?: number; clip?: string;
}) {
  const path = ridge(peaks, block, bottom);
  return <>
    <path d={path} fill={fill} />
    {snow && clip && <>
      <clipPath id={clip}><rect x="0" y="0" width="4000" height={snowLine} /></clipPath>
      <path d={path} fill={snow} clipPath={`url(#${clip})`} />
    </>}
  </>;
}

const spruceRows = [7, 5, 3, 5, 3, 1, 1];

function Spruce({ x, y, size, light = '#2f6b3d', dark = '#1f4b2c', snow }: {
  x: number; y: number; size: number; light?: string; dark?: string; snow?: string;
}) {
  const trunk = size * 2;
  return <g>
    <rect x={x - size / 2} y={y - trunk} width={size} height={trunk} fill="#4a321f" />
    {spruceRows.map((width, row) => {
      const top = y - trunk - (row + 1) * size;
      const left = x - (width * size) / 2;
      return <g key={row}>
        <rect x={left} y={top} width={width * size} height={size} fill={light} />
        <rect x={x} y={top} width={(width * size) / 2} height={size} fill={dark} />
        {snow && <rect x={left} y={top} width={width * size} height={size / 3} fill={snow} />}
      </g>;
    })}
  </g>;
}

function Stars({ count, seed, width, height, size = 4 }: { count: number; seed: number; width: number; height: number; size?: number }) {
  const next = random(seed);
  return <g className="art-stars">
    {Array.from({ length: count }, (_, index) => <rect key={index}
      x={Math.round((next() * width) / size) * size} y={Math.round((next() * height) / size) * size}
      width={size} height={size} fill="#f3ead2" opacity={0.25 + next() * 0.6} />)}
  </g>;
}

function DirtPattern({ id, block = 8 }: { id: string; block?: number }) {
  const next = random(11);
  const colors = ['#5b3d27', '#7a5638', '#4b311f', '#6b4a2f'];
  return <pattern id={id} width={block * 8} height={block * 8} patternUnits="userSpaceOnUse">
    <rect width={block * 8} height={block * 8} fill="#64432a" />
    {Array.from({ length: 22 }, (_, index) => <rect key={index}
      x={Math.floor(next() * 8) * block} y={Math.floor(next() * 8) * block}
      width={block} height={block} fill={colors[index % colors.length]} />)}
  </pattern>;
}

function Ground({ y, steps, block, width, dirt }: { y: number; steps: number[]; block: number; width: number; dirt: string }) {
  const column = width / steps.length;
  return <g>
    {steps.map((step, index) => {
      const top = y - step * block;
      return <g key={index}>
        <rect x={index * column} y={top} width={column + 1} height={1000} fill={`url(#${dirt})`} />
        <rect x={index * column} y={top} width={column + 1} height={block * 0.9} fill="#5f9e3a" />
        <rect x={index * column} y={top} width={column + 1} height={block * 0.35} fill="#79bd4a" />
      </g>;
    })}
  </g>;
}

/** Wide hero scene: night sky, layered mountains, spruce forest and a lantern-lit cabin. */
export function HeroScene() {
  const id = useId().replace(/:/g, '');
  const groundY = 560;
  return <svg className="hero-scene" viewBox="0 0 1600 640" preserveAspectRatio="xMaxYMax slice"
    shapeRendering="crispEdges" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#08121d" />
        <stop offset=".45" stopColor="#13283a" />
        <stop offset=".72" stopColor="#24434a" />
        <stop offset="1" stopColor="#5a5a43" />
      </linearGradient>
      <radialGradient id={`${id}glow`}>
        <stop offset="0" stopColor="#ffc65c" stopOpacity=".75" />
        <stop offset=".4" stopColor="#ff9f3a" stopOpacity=".25" />
        <stop offset="1" stopColor="#ff9f3a" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${id}mist`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#24434a" stopOpacity="0" />
        <stop offset="1" stopColor="#24434a" stopOpacity=".55" />
      </linearGradient>
      <DirtPattern id={`${id}dirt`} block={10} />
    </defs>
    <rect width="1600" height="640" fill={`url(#${id}sky)`} />
    <Stars count={70} seed={4} width={1600} height={300} />
    <g>
      <rect x="1290" y="70" width="64" height="64" fill="#f3ead2" />
      <rect x="1302" y="86" width="12" height="12" fill="#d8cca7" />
      <rect x="1330" y="106" width="16" height="12" fill="#d8cca7" />
      <rect x="1310" y="116" width="8" height="8" fill="#d8cca7" />
    </g>
    <Mountain peaks={[[0, 380], [200, 340], [420, 320], [560, 290], [640, 220], [700, 120], [860, 230], [980, 170], [1120, 100], [1260, 210], [1400, 160], [1600, 250]]}
      block={20} bottom={640} fill="#34506a" snow="#cfdbe2" snowLine={200} clip={`${id}snow1`} />
    <Mountain peaks={[[0, 420], [180, 400], [340, 400], [520, 330], [700, 370], [860, 310], [1040, 360], [1220, 290], [1400, 350], [1600, 310]]}
      block={20} bottom={640} fill="#243d50" snow="#9fb4c0" snowLine={315} clip={`${id}snow2`} />
    <rect y="300" width="1600" height="200" fill={`url(#${id}mist)`} />
    <Mountain peaks={[[0, 470], [260, 440], [520, 460], [800, 430], [1100, 450], [1400, 430], [1600, 450]]}
      block={10} bottom={640} fill="#132a20" />
    {Array.from({ length: 34 }, (_, index) => <Spruce key={index} x={20 + index * 48 + (index % 3) * 9}
      y={455 + (index % 4) * 6} size={6 + (index % 3)} light="#173a27" dark="#10291c" />)}
    <Ground y={groundY} block={20} width={1600} dirt={`${id}dirt`}
      steps={[0, 0, -1, -1, 0, 0, 1, 1, 1, 0, 0, 1, 2, 2, 2, 2, 2, 2, 1, 1]} />
    <Spruce x={110} y={groundY} size={14} light="#22533a" dark="#173d2a" />
    <Spruce x={210} y={groundY + 20} size={11} light="#22533a" dark="#173d2a" />
    <Spruce x={980} y={groundY - 20} size={18} />
    <Spruce x={1540} y={groundY - 40} size={20} />
    {/* Cabin */}
    <g>
      {[0, 1, 2, 3, 4, 5, 6].map((row) => <rect key={row} x={1040 + row * 20} y={groundY - 120 - row * 20}
        width={360 - row * 40} height="20" fill={row % 2 ? '#3d2a1c' : '#4a3322'} />)}
      <rect x="1030" y={groundY - 100} width="380" height="20" fill="#2e2016" />
      <rect x="1300" y={groundY - 230} width="40" height="110" fill="#5b5f63" />
      <rect x="1300" y={groundY - 230} width="40" height="10" fill="#7a7f84" />
      <rect x="1310" y={groundY - 254} width="14" height="14" fill="#8f949a" opacity=".5" />
      <rect x="1326" y={groundY - 280} width="18" height="18" fill="#8f949a" opacity=".32" />
      <rect x="1312" y={groundY - 308} width="22" height="22" fill="#8f949a" opacity=".18" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => <rect key={row} x="1060" y={groundY - 80 + row * 10}
        width="320" height="10" fill={row % 2 ? '#7a5232' : '#8b5f3b'} />)}
      <rect x="1050" y={groundY - 80} width="20" height="80" fill="#4b3320" />
      <rect x="1370" y={groundY - 80} width="20" height="80" fill="#4b3320" />
      <rect x="1060" y={groundY - 80} width="320" height="6" fill="#3c2818" />
      <circle cx="1150" cy={groundY - 48} r="120" fill={`url(#${id}glow)`} />
      <circle cx="1310" cy={groundY - 48} r="120" fill={`url(#${id}glow)`} />
      <rect x="1120" y={groundY - 68} width="60" height="40" fill="#ffd27a" />
      <rect x="1120" y={groundY - 68} width="60" height="8" fill="#ffe7a8" />
      <rect x="1147" y={groundY - 68} width="6" height="40" fill="#4b3320" />
      <rect x="1120" y={groundY - 51} width="60" height="5" fill="#4b3320" />
      <rect x="1280" y={groundY - 68} width="60" height="40" fill="#ffd27a" />
      <rect x="1280" y={groundY - 68} width="60" height="8" fill="#ffe7a8" />
      <rect x="1307" y={groundY - 68} width="6" height="40" fill="#4b3320" />
      <rect x="1280" y={groundY - 51} width="60" height="5" fill="#4b3320" />
      <rect x="1200" y={groundY - 76} width="50" height="76" fill="#3b2617" />
      <rect x="1206" y={groundY - 70} width="38" height="30" fill="#4a3020" />
      <rect x="1206" y={groundY - 34} width="38" height="28" fill="#4a3020" />
      <rect x="1236" y={groundY - 40} width="6" height="6" fill="#ffc65c" />
    </g>
    {/* Lantern post */}
    <g>
      <circle cx="1460" cy={groundY - 130} r="90" fill={`url(#${id}glow)`} />
      <rect x="1456" y={groundY - 110} width="8" height="110" fill="#3b2a1e" />
      <rect x="1440" y={groundY - 118} width="40" height="8" fill="#3b2a1e" />
      <rect x="1446" y={groundY - 150} width="28" height="32" fill="#2b2f33" />
      <rect x="1451" y={groundY - 144} width="18" height="20" fill="#ffd27a" />
      <rect x="1454" y={groundY - 156} width="12" height="6" fill="#2b2f33" />
    </g>
    <Stars count={9} seed={21} width={500} height={120} size={4} />
    <g fill="#e6ff7a">
      {[[1020, 470], [1430, 430], [1060, 520], [1500, 480], [940, 500]].map(([x, y]) =>
        <rect key={x} className="art-firefly" x={x} y={y} width="4" height="4" />)}
    </g>
  </svg>;
}

export type Biome = 'spruce' | 'snowy' | 'cave' | 'cherry';
export const biomes: Biome[] = ['spruce', 'snowy', 'cave', 'cherry'];

/** Illustrated banner for a world card. The cherry grove reuses the existing adventurer artwork. */
export function BiomeBanner({ biome }: { biome: Biome }) {
  const id = useId().replace(/:/g, '');
  if (biome === 'cherry') return <div className="biome-art biome-cherry" aria-hidden="true" />;
  return <svg className="biome-art" viewBox="0 0 480 180" preserveAspectRatio="xMidYMax slice"
    shapeRendering="crispEdges" aria-hidden="true" focusable="false">
    <defs><DirtPattern id={`${id}dirt`} block={6} /></defs>
    {biome === 'spruce' && <>
      <rect width="480" height="180" fill="#1a3344" />
      <rect y="70" width="480" height="110" fill="#2a4a4c" />
      <Stars count={18} seed={8} width={480} height={60} />
      <Mountain peaks={[[0, 110], [90, 70], [200, 100], [310, 50], [420, 90], [480, 80]]} block={10} bottom={180} fill="#223a4c" snow="#cfdbe2" snowLine={70} clip={`${id}s`} />
      {Array.from({ length: 11 }, (_, index) => <Spruce key={index} x={14 + index * 46} y={156 + (index % 2) * 6} size={6 + (index % 3) * 2}
        light={index % 2 ? '#2f6b3d' : '#285c35'} dark="#1d4729" />)}
      <Ground y={170} block={10} width={480} dirt={`${id}dirt`} steps={[0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1]} />
    </>}
    {biome === 'snowy' && <>
      <rect width="480" height="180" fill="#8fb7d3" />
      <rect y="60" width="480" height="120" fill="#b9d3e3" />
      <Mountain peaks={[[0, 120], [110, 40], [220, 110], [330, 30], [480, 110]]} block={10} bottom={180} fill="#6f8ca3" snow="#f4f8fb" snowLine={90} clip={`${id}s`} />
      <Mountain peaks={[[0, 150], [140, 110], [300, 140], [420, 100], [480, 120]]} block={10} bottom={180} fill="#dfe9f0" />
      {[40, 120, 380, 450].map((x, index) => <Spruce key={x} x={x} y={166} size={6 + (index % 2) * 2}
        light="#2d5a45" dark="#1e4234" snow="#f4f8fb" />)}
      <rect y="164" width="480" height="16" fill="#f4f8fb" />
      <rect y="172" width="480" height="8" fill="#d7e3eb" />
    </>}
    {biome === 'cave' && <>
      <rect width="480" height="180" fill="#16191d" />
      {Array.from({ length: 60 }, (_, index) => {
        const next = random(index + 90);
        return <rect key={index} x={Math.floor(next() * 48) * 10} y={Math.floor(next() * 18) * 10} width="10" height="10"
          fill={index % 3 ? '#20252a' : '#2a3036'} />;
      })}
      <Mountain peaks={[[0, 40], [80, 20], [160, 50], [260, 10], [360, 40], [480, 20]]} block={10} bottom={0} fill="#0d0f12" />
      {[[70, 150], [150, 135], [330, 140], [410, 150]].map(([x, y]) => <g key={x}>
        <circle cx={x} cy={y} r="46" fill="#b06cff" opacity=".18" />
        <rect x={x - 6} y={y - 26} width="12" height="26" fill="#b98cf5" />
        <rect x={x - 16} y={y - 14} width="10" height="14" fill="#8f5fd1" />
        <rect x={x + 6} y={y - 18} width="10" height="18" fill="#a77ae8" />
        <rect x={x - 2} y={y - 22} width="4" height="8" fill="#eadbff" />
      </g>)}
      {[[230, 60], [250, 80], [40, 90], [440, 70], [300, 100]].map(([x, y]) =>
        <rect key={x} x={x} y={y} width="8" height="8" fill="#c8f07a" opacity=".85" />)}
      <circle cx="240" cy="60" r="60" fill="#ffc65c" opacity=".14" />
      <rect x="238" y="0" width="4" height="44" fill="#3b3f44" />
      <rect x="230" y="44" width="20" height="22" fill="#2b2f33" />
      <rect x="234" y="48" width="12" height="14" fill="#ffd27a" />
      <rect y="150" width="480" height="30" fill="#24292e" />
      <rect x="180" y="158" width="110" height="22" fill="#e8762c" />
      <rect x="190" y="158" width="40" height="6" fill="#ffb347" />
    </>}
  </svg>;
}

const blockPalettes: Record<BlockKind, { top: string[]; side: string[]; edge?: string[] }> = {
  grass: { top: ['#6fb043', '#5f9e3a', '#7cc04d', '#558f33'], side: ['#8a5a36', '#7a4e2e', '#9b6a42', '#6a4328'], edge: ['#6fb043', '#5f9e3a'] },
  brick: { top: ['#9c4a3a', '#b5583f', '#8a3f31', '#a8513c', '#b9aea2'], side: ['#9c4a3a', '#b5583f', '#8a3f31', '#a8513c', '#b9aea2', '#7a372b'] },
  copper: { top: ['#c46a3f', '#d27d4f', '#b25c34', '#e0956a', '#c46a3f', '#5fa58f'], side: ['#c46a3f', '#d27d4f', '#b25c34', '#e0956a', '#4f9a84'] },
  amethyst: { top: ['#8b5bd6', '#9d6fe3', '#7346b8', '#b48cf0', '#5f3a9e'], side: ['#8b5bd6', '#9d6fe3', '#7346b8', '#b48cf0', '#5f3a9e'] },
  diamond: { top: ['#5fe3e0', '#7ff0ec', '#48c9cc', '#a6fbf6', '#38aab0'], side: ['#5fe3e0', '#7ff0ec', '#48c9cc', '#a6fbf6', '#38aab0'] },
};

function Face({ colors, edge, seed, transform }: { colors: string[]; edge?: string[]; seed: number; transform: string }) {
  const next = random(seed);
  const fringe = Array.from({ length: 8 }, () => 2 + Math.floor(next() * 2));
  const cells: ReactNode[] = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const palette = edge && y < fringe[x] ? edge : colors;
    cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.04" height="1.04" fill={palette[Math.floor(next() * palette.length)]} />);
  }
  return <g transform={transform}>{cells}</g>;
}

/** Isometric textured block used for plan tiers and the brand mark. */
export function BlockArt({ kind, className }: { kind: BlockKind; className?: string }) {
  const palette = blockPalettes[kind];
  const seed = hash(kind);
  return <svg className={className} viewBox="0 0 100 102" aria-hidden="true" focusable="false">
    <Face colors={palette.top} seed={seed} transform="matrix(5.25 -2.625 5.25 2.625 8 27)" />
    <Face colors={palette.side} edge={palette.edge} seed={seed + 1} transform="matrix(5.25 2.625 0 6 8 27)" />
    <Face colors={palette.side} edge={palette.edge} seed={seed + 2} transform="matrix(5.25 -2.625 0 6 50 48)" />
    <polygon points="8,27 50,48 50,96 8,75" fill="#000" opacity=".16" />
    <polygon points="50,48 92,27 92,75 50,96" fill="#000" opacity=".34" />
    <polygon points="50,6 92,27 50,48 8,27" fill="#fff" opacity=".06" />
    <path d="M50 6 92 27 92 75 50 96 8 75 8 27Z M8 27 50 48 92 27 M50 48 50 96" fill="none" stroke="#0b0e0c" strokeWidth="2.5" strokeLinejoin="round" />
  </svg>;
}

const iconPalette: Record<string, string> = {
  X: '#0b0e0c', W: '#f3ead2', L: '#9a907a', G: '#9fe04a', H: '#d6ff9a', C: '#ffc65c', D: '#c9802c', B: '#5fe3e0',
  R: '#d8343b', P: '#ff9a8f',
};

const icons = {
  paper: ['..XXXXXX....', '..XWWWWXX...', '..XWWWWXWX..', '..XWWWWXXXX.', '..XWLLLLLWX.', '..XWWWWWWWX.', '..XWLLLLLWX.', '..XWWWWWWWX.', '..XWLLLWWWX.', '..XWWWWWWWX.', '..XXXXXXXXX.', '............'],
  plugin: ['....XX......', '...XHGX.....', '.XXXGGXXXX..', '.XHHGGGGGX..', '.XHGGGGGGXX.', '.XGGGGGGGGGX', '.XGGGGGGGGGX', '.XGGGGGGGXX.', '.XGGGGGGGX..', '.XGGGGGGGX..', '.XXXXXXXXX..', '............'],
  java: ['...W..W.....', '....W..W....', '...W..W.....', '............', '.XXXXXXXX...', '.XCCCCCCXXX.', '.XCDCCCCX.X.', '.XCDCCCCX.X.', '.XCCCCCCXXX.', '..XCCCCX....', '...XXXX.....', '............'],
  check: ['............', '..........X.', '.........XGX', '........XGX.', '.X.....XGX..', 'XGX...XGX...', '.XGX.XGX....', '..XGXGX.....', '...XGX......', '....X.......', '............', '............'],
  heart: ['............', '.XXX...XXX..', 'XRRRX.XRRRX.', 'XRPRRXRRRRX.', 'XRPRRRRRRRX.', 'XRRRRRRRRRX.', '.XRRRRRRRX..', '..XRRRRRX...', '...XRRRX....', '....XRX.....', '.....X......', '............'],
};

export function PixelIcon({ name, className }: { name: keyof typeof icons; className?: string }) {
  return <svg className={className} viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
    {icons[name].flatMap((row, y) => [...row].map((char, x) => char === '.' ? null :
      <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={iconPalette[char]} />))}
  </svg>;
}

/** A small generated face for whitelist entries; it is decorative, not the player's real skin. */
export function PlayerHead({ name }: { name: string }) {
  const next = random(hash(name.toLowerCase()));
  const hair = ['#3b2414', '#6b4423', '#c99a4b', '#1b1b1b', '#8a3a1c'][Math.floor(next() * 5)];
  const skin = ['#f1c7a0', '#d9a066', '#a8714a', '#7a4b2e'][Math.floor(next() * 4)];
  const eyes = ['#3a5bd9', '#3b7d3a', '#5a3a22'][Math.floor(next() * 3)];
  return <svg className="player-head" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
    <rect width="8" height="8" fill={skin} />
    <rect width="8" height="2" fill={hair} />
    <rect y="2" width="1" height="2" fill={hair} />
    <rect x="7" y="2" width="1" height="2" fill={hair} />
    <rect x="1" y="4" width="1" height="1" fill="#fff" /><rect x="2" y="4" width="1" height="1" fill={eyes} />
    <rect x="5" y="4" width="1" height="1" fill={eyes} /><rect x="6" y="4" width="1" height="1" fill="#fff" />
    <rect x="3" y="6" width="2" height="1" fill="#000" opacity=".35" />
  </svg>;
}
