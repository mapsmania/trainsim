// swiss-buildings.js
// Procedural Swiss / Graubünden building styles for OSM footprints.
//
// Styles: chalet (timber upper storey, big overhanging roof, balcony), valley house
// (Poschiavo-style stucco, stone plinth, steep slate roof), villa/hotel (tall, hip roof),
// barn (stone base + weathered timber), church (campanile + spire), chapel, industrial, shed.
//
// Everything is merged into one mesh per material (walls, roofs, window/door decals), so
// thousands of buildings stay cheap. Detail is reduced automatically away from the track.
//
//   const factory = createSwissBuildings({ THREE, getGround, project, detailAt });
//   factory.add(rings, properties, id);     // rings = GeoJSON polygon rings [[lon,lat],...]
//   factory.build(group);                   // adds the merged meshes to a THREE.Group
//
//   getGround(x, z)  -> height of the rendered terrain
//   project(lon,lat) -> { x, z } in local metres
//   detailAt(x, z)   -> 2 full detail, 1 windows only, 0 bare walls + roof

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stableHash(value) {
  const str = String(value);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const range = (rng, [a, b]) => a + rng() * (b - a);
const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = v => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [
    srgbToLinear(((n >> 16) & 255) / 255),
    srgbToLinear(((n >> 8) & 255) / 255),
    srgbToLinear((n & 255) / 255)
  ];
}
const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
const WHITE = [1, 1, 1];

// ---------------------------------------------------------------------------
// Palettes
// ---------------------------------------------------------------------------
const PLASTER = ['#f2ead8', '#ecd9a8', '#e3c08a', '#e8b8a6', '#d9a79a', '#f4f1ea', '#cfd8c3', '#d8dfe6', '#e9d48b', '#efe3c4'].map(hex);
const STONE_TINT = ['#d8d4cc', '#cfc7b8', '#bfb8aa', '#c9c2b4'].map(hex);
const TIMBER_NEW = ['#c69a63', '#b9895a', '#d1a974'].map(hex);       // fresh larch / spruce
const TIMBER_AGED = ['#8a6240', '#74503a', '#6b4a32', '#5a3d29'].map(hex);
const TIMBER_OLD = ['#5b4a3c', '#4a3d33', '#6f6a62'].map(hex);       // weathered barns
const SLATE = ['#9aa0a5', '#8a9096', '#7e858b', '#a8adb0'].map(hex);
const TILE = ['#d77a58', '#c6643f', '#b5533a', '#a24a36'].map(hex);
const SHINGLE = ['#b39a7c', '#9c8466', '#857056', '#6e5d4b'].map(hex);
const METAL = ['#8d949a', '#7c3430', '#3f5a48', '#5d6770'].map(hex);
const SHUTTER = ['#3d6b3f', '#2f5d44', '#9a3a30', '#6a4630', '#54708a', '#7b8f5a', '#e8e4d8'].map(hex);
const DOOR = ['#6a4630', '#4f3626', '#2f5d44', '#7b3b2e', '#8a6240'].map(hex);

const NAMED_COLOURS = {
  white: '#f4f1ea', grey: '#c8c8c4', gray: '#c8c8c4', yellow: '#e9d48b', red: '#c8806c',
  brown: '#9c7a5a', beige: '#e4d5b0', green: '#cfd8c3', blue: '#d8dfe6', pink: '#e8b8a6',
  orange: '#e3c08a', cream: '#f2ead8'
};
function parseOsmColour(value) {
  if (!value) return null;
  const v = String(value).trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return hex(v);
  if (NAMED_COLOURS[v]) return hex(NAMED_COLOURS[v]);
  return null;
}

// ---------------------------------------------------------------------------
// Style table
// ---------------------------------------------------------------------------
const STYLES = {
  chalet: {
    storey: 2.7, floors: [2, 2], wall: 'timber', roofShape: 'gable',
    pitch: [20, 28], eave: [0.9, 1.3], gable: [0.7, 1.1],
    roofMats: ['shingle', 'slate', 'metal', 'shingle'],
    winSpacing: 2.4, winW: [0.85, 1.05], winH: [1.1, 1.3], shutters: 0.8,
    balcony: 0.6, chimney: 0.5
  },
  valley: {
    storey: 3.0, floors: [2, 3], wall: 'plaster', roofShape: 'gable', hipChance: 0.2,
    pitch: [30, 38], eave: [0.35, 0.6], gable: [0.25, 0.5],
    roofMats: ['slate', 'slate', 'slate', 'tile'],
    winSpacing: 3.0, winW: [0.75, 0.95], winH: [1.1, 1.4], shutters: 0.55,
    balcony: 0, chimney: 0.8
  },
  villa: {
    storey: 3.2, floors: [3, 4], wall: 'plaster', roofShape: 'hip', hipChance: 0.65,
    pitch: [28, 38], eave: [0.6, 0.9], gable: [0.4, 0.6],
    roofMats: ['slate', 'tile', 'metal'],
    winSpacing: 2.9, winW: [1.0, 1.2], winH: [1.5, 1.8], shutters: 0.6,
    balcony: 0, chimney: 0.9
  },
  barn: {
    storey: 3.0, floors: [2, 2], fixedH: [5.5, 8], wall: 'timber', roofShape: 'gable',
    pitch: [18, 26], eave: [0.9, 1.4], gable: [0.8, 1.2],
    roofMats: ['slate', 'shingle', 'metal'],
    winSpacing: 5.5, winW: [0.55, 0.75], winH: [0.55, 0.75], shutters: 0.1,
    balcony: 0, chimney: 0
  },
  church: {
    storey: 9, floors: [1, 1], fixedH: [8.5, 11], wall: 'plaster', roofShape: 'gable',
    pitch: [36, 42], eave: [0.4, 0.6], gable: [0.25, 0.4],
    roofMats: ['slate'],
    winSpacing: 4.2, winW: [0.8, 0.95], winH: [2.0, 2.4], shutters: 0,
    balcony: 0, chimney: 0, tower: true
  },
  chapel: {
    storey: 5, floors: [1, 1], fixedH: [4.2, 5.5], wall: 'plaster', roofShape: 'gable',
    pitch: [34, 40], eave: [0.3, 0.5], gable: [0.2, 0.4],
    roofMats: ['slate'],
    winSpacing: 6, winW: [0.5, 0.65], winH: [0.9, 1.2], shutters: 0,
    balcony: 0, chimney: 0
  },
  industrial: {
    storey: 4.2, floors: [1, 2], wall: 'plaster', roofShape: 'flat', flatChance: 0.5,
    pitch: [6, 12], eave: [0.3, 0.5], gable: [0.2, 0.4],
    roofMats: ['metal'],
    winSpacing: 4.5, winW: [1.7, 2.1], winH: [0.9, 1.1], shutters: 0,
    balcony: 0, chimney: 0.2
  },
  shed: {
    storey: 3.0, floors: [1, 1], fixedH: [2.5, 3.3], wall: 'timber', roofShape: 'gable',
    pitch: [10, 16], eave: [0.3, 0.5], gable: [0.3, 0.5],
    roofMats: ['metal', 'shingle'],
    winSpacing: 99, winW: [0.6, 0.8], winH: [0.6, 0.8], shutters: 0,
    balcony: 0, chimney: 0
  }
};

function pickStyle(props, area, elev, rng) {
  const kind = String(props.building || 'yes').toLowerCase();
  if (['church', 'cathedral'].includes(kind)) return area > 55 ? 'church' : 'chapel';
  if (['chapel', 'shrine'].includes(kind)) return 'chapel';
  if (['barn', 'farm_auxiliary', 'stable', 'cowshed', 'sty', 'hayloft', 'farm'].includes(kind)) return 'barn';
  if (['industrial', 'warehouse', 'factory', 'retail', 'supermarket', 'service', 'transportation', 'hangar'].includes(kind)) return 'industrial';
  if (['hut', 'cabin'].includes(kind)) return 'chalet';
  if (['garage', 'garages', 'shed', 'carport', 'roof', 'greenhouse', 'container'].includes(kind)) return 'shed';
  if (['hotel', 'apartments', 'commercial', 'office', 'dormitory', 'public', 'civic', 'school', 'hospital'].includes(kind) || area > 260) return 'villa';
  if (area < 22) return 'shed';

  const r = rng();
  if (elev < 1150) return r < 0.55 ? 'valley' : r < 0.72 ? 'villa' : 'chalet';
  return r < 0.62 ? 'chalet' : r < 0.92 ? 'valley' : 'barn';
}

function explicitHeight(props) {
  const metres = v => {
    if (v === undefined || v === null) return NaN;
    const m = String(v).replace(',', '.').match(/[0-9]+(?:\.[0-9]+)?/);
    return m ? Number(m[0]) : NaN;
  };
  const h = metres(props.height || props['building:height']);
  if (Number.isFinite(h) && h > 1) return clamp(h, 2.5, 30);
  const levels = metres(props['building:levels']);
  if (Number.isFinite(levels) && levels > 0) return clamp(levels * 3.0, 2.5, 30);
  return null;
}

// ---------------------------------------------------------------------------
// Procedural textures (canvas)
// ---------------------------------------------------------------------------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawPlaster(g, S, rng) {
  g.fillStyle = '#ebebe8';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1800; i++) {
    const a = 0.03 + rng() * 0.09;
    g.fillStyle = rng() < 0.5 ? `rgba(60,55,45,${a})` : `rgba(255,255,255,${a})`;
    g.fillRect(rng() * S, rng() * S, 1 + rng() * 3, 1 + rng() * 3);
  }
  for (let i = 0; i < 14; i++) {
    const x = rng() * S;
    const grad = g.createLinearGradient(x, 0, x, S);
    grad.addColorStop(0, 'rgba(70,60,50,0)');
    grad.addColorStop(0.5, `rgba(70,60,50,${0.03 + rng() * 0.05})`);
    grad.addColorStop(1, 'rgba(70,60,50,0)');
    g.fillStyle = grad;
    g.fillRect(x, 0, 2 + rng() * 6, S);
  }
}

function drawStoneRows(g, S, rng, { hue, sat, lightMin, lightMax, rowMin, rowMax, mortar }) {
  g.fillStyle = mortar;
  g.fillRect(0, 0, S, S);
  const rows = [];
  let total = 0;
  while (total < S) {
    const h = Math.round(rowMin + rng() * (rowMax - rowMin));
    rows.push(h);
    total += h;
  }
  const scale = S / total;
  let y = 0;
  for (const rh0 of rows) {
    const rh = rh0 * scale;
    const n = 3 + Math.floor(rng() * 3);
    const widths = [];
    let sum = 0;
    for (let i = 0; i < n; i++) { const w = 0.6 + rng(); widths.push(w); sum += w; }
    let x = rng() * 20;
    for (let i = 0; i < n; i++) {
      const w = (widths[i] / sum) * S;
      const l = lightMin + rng() * (lightMax - lightMin);
      g.fillStyle = `hsl(${hue + rng() * 14 - 7}, ${sat}%, ${l}%)`;
      for (const ox of [0, -S, S]) g.fillRect(x + ox + 1.2, y + 1.2, w - 2.4, rh - 2.4);
      x += w;
    }
    y += rh;
  }
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(0,0,0,${0.02 + rng() * 0.05})`;
    g.fillRect(rng() * S, rng() * S, 1 + rng() * 2, 1 + rng() * 2);
  }
}

function drawTimber(g, S, rng) {
  const planks = 16;
  const ph = S / planks;
  for (let i = 0; i < planks; i++) {
    const l = 56 + rng() * 10;
    g.fillStyle = `hsl(${28 + rng() * 6}, 32%, ${l}%)`;
    g.fillRect(0, i * ph, S, ph);
    for (let k = 0; k < 9; k++) {
      g.strokeStyle = `rgba(60,35,15,${0.06 + rng() * 0.14})`;
      g.lineWidth = 0.6 + rng() * 0.8;
      const y = i * ph + 1.5 + rng() * (ph - 3);
      const x0 = rng() * S;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x0 + 30 + rng() * 90, y + (rng() - 0.5) * 1.5);
      g.stroke();
    }
    if (rng() < 0.18) {
      g.fillStyle = 'rgba(50,28,12,0.35)';
      g.beginPath();
      g.ellipse(rng() * S, i * ph + ph / 2, 3 + rng() * 2, 2, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(30,15,5,0.55)';
    g.fillRect(0, (i + 1) * ph - 1.4, S, 1.4);
  }
}

function drawTiles(g, S, rng) {
  g.fillStyle = '#7a3a2a';
  g.fillRect(0, 0, S, S);
  const rowH = S / 12;
  const colW = S / 14;
  for (let r = 0; r < 12; r++) {
    const off = (r % 2) * colW * 0.5;
    for (let c = -1; c < 15; c++) {
      const x = c * colW + off;
      const l = 48 + rng() * 10;
      const grad = g.createLinearGradient(x, 0, x + colW, 0);
      grad.addColorStop(0, `hsl(12, 55%, ${l - 10}%)`);
      grad.addColorStop(0.5, `hsl(12, 58%, ${l + 6}%)`);
      grad.addColorStop(1, `hsl(12, 55%, ${l - 10}%)`);
      g.fillStyle = grad;
      g.fillRect(x, r * rowH, colW - 0.5, rowH);
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(x, (r + 1) * rowH - 2.5, colW, 2.5);
    }
  }
}

function drawShingles(g, S, rng) {
  g.fillStyle = '#3d3329';
  g.fillRect(0, 0, S, S);
  const rows = 14;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = -(rng() * 10);
    while (x < S) {
      const w = 10 + rng() * 9;
      g.fillStyle = `hsl(${28 + rng() * 6}, ${16 + rng() * 10}%, ${34 + rng() * 14}%)`;
      g.fillRect(x + 0.7, r * rh, w - 1.4, rh - 0.5);
      x += w;
    }
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, (r + 1) * rh - 1.6, S, 1.6);
  }
}

function drawMetal(g, S, rng) {
  g.fillStyle = '#c9ccce';
  g.fillRect(0, 0, S, S);
  const seam = S / 10;
  for (let i = 0; i < 10; i++) {
    const x = i * seam;
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(x, 0, 2.5, S);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(x + 2.5, 0, 2, S);
  }
  for (let i = 0; i < 800; i++) {
    g.fillStyle = `rgba(0,0,0,${0.02 + rng() * 0.04})`;
    g.fillRect(rng() * S, rng() * S, 1, 4 + rng() * 10);
  }
}

function drawTar(g, S, rng) {
  g.fillStyle = '#8c8c8c';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2500; i++) {
    const v = Math.floor(100 + rng() * 80);
    g.fillStyle = `rgba(${v},${v},${v},0.35)`;
    g.fillRect(rng() * S, rng() * S, 1 + rng() * 2, 1 + rng() * 2);
  }
}

function drawWindow(g, W, H) {
  g.fillStyle = '#f3f1ea';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#6b6a66';
  g.fillRect(0, 0, W, 3);
  g.fillRect(0, 0, 3, H);
  g.fillRect(W - 3, 0, 3, H);
  g.fillRect(0, H - 3, W, 3);
  const inset = 11;
  const grad = g.createLinearGradient(0, inset, 0, H - inset);
  grad.addColorStop(0, '#7d95ad');
  grad.addColorStop(0.55, '#34475a');
  grad.addColorStop(1, '#1f2c3a');
  g.fillStyle = grad;
  g.fillRect(inset, inset, W - inset * 2, H - inset * 2);
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.beginPath();
  g.moveTo(inset, inset);
  g.lineTo(W * 0.62, inset);
  g.lineTo(inset, H * 0.5);
  g.fill();
  g.fillStyle = '#f3f1ea';
  g.fillRect(W / 2 - 3, inset, 6, H - inset * 2);
  g.fillRect(inset, H * 0.42, W - inset * 2, 6);
  g.fillStyle = '#d7d3c8';
  g.fillRect(-2, H - 9, W + 4, 9);
}

function drawShutters(g, W, H) {
  g.clearRect(0, 0, W, H);
  const sw = W * 0.235;
  for (const x of [W * 0.015, W - W * 0.015 - sw]) {
    g.fillStyle = '#ffffff';
    g.fillRect(x, 2, sw, H - 4);
    g.fillStyle = 'rgba(0,0,0,0.30)';
    for (let y = 8; y < H - 6; y += 7) g.fillRect(x + 3, y, sw - 6, 2.2);
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 2;
    g.strokeRect(x + 1, 3, sw - 2, H - 6);
  }
}

function drawDoor(g, W, H) {
  g.fillStyle = '#e8e2d6';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff';
  g.fillRect(8, 8, W - 16, H - 8);
  g.fillStyle = 'rgba(0,0,0,0.28)';
  for (let x = 22; x < W - 12; x += 16) g.fillRect(x, 10, 2, H - 10);
  g.fillStyle = 'rgba(0,0,0,0.38)';
  g.fillRect(8, H * 0.38, W - 16, 4);
  g.fillStyle = 'rgba(255,230,160,0.9)';
  g.fillRect(W - 28, H * 0.55, 6, 14);
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = 3;
  g.strokeRect(8, 8, W - 16, H - 8);
}

function drawRailing(g, W, H) {
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 2, W, 7);
  g.fillRect(0, H - 9, W, 7);
  for (let x = 6; x < W; x += 14) g.fillRect(x, 8, 5, H - 16);
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------
export function createSwissBuildings({ THREE, getGround, project, detailAt = () => 2 }) {
  const buckets = new Map();
  const materials = {};
  const textures = [];
  let built = [];

  // ---- materials -----------------------------------------------------
  function tex(draw, size, tileMetres, { repeat = true, w = size, h = size } = {}) {
    const rng = mulberry32(0xB11D + textures.length * 977);
    const canvas = makeCanvas(w, h);
    draw(canvas.getContext('2d'), repeat ? size : w, rng, h);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / tileMetres, 1 / tileMetres);
    }
    textures.push(t);
    return t;
  }

  function surface(key, map, { double = false, rough = 0.95 } = {}) {
    materials[key] = new THREE.MeshStandardMaterial({
      map,
      vertexColors: true,
      roughness: rough,
      metalness: key === 'metal' ? 0.35 : 0.0,
      side: double ? THREE.DoubleSide : THREE.FrontSide
    });
  }

  function decal(key, map, double = false) {
    materials[key] = new THREE.MeshStandardMaterial({
      map,
      vertexColors: true,
      alphaTest: 0.5,
      roughness: 0.6,
      side: double ? THREE.DoubleSide : THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
  }

  surface('plaster', tex(drawPlaster, 256, 3));
  surface('stone', tex((g, S, r) => drawStoneRows(g, S, r, {
    hue: 32, sat: 7, lightMin: 44, lightMax: 66, rowMin: 26, rowMax: 46, mortar: '#5d5a52'
  }), 256, 2.4));
  surface('timber', tex(drawTimber, 256, 2));
  surface('slate', tex((g, S, r) => drawStoneRows(g, S, r, {
    hue: 210, sat: 5, lightMin: 36, lightMax: 54, rowMin: 30, rowMax: 50, mortar: '#2c3034'
  }), 256, 2.4), { double: true });
  surface('tile', tex(drawTiles, 256, 2), { double: true });
  surface('shingle', tex(drawShingles, 256, 1.6), { double: true });
  surface('metal', tex(drawMetal, 256, 2), { double: true, rough: 0.55 });
  surface('tar', tex(drawTar, 128, 3), { double: true });

  decal('window', tex((g, S, r, h) => drawWindow(g, S, h), 128, 1, { repeat: false, w: 128, h: 192 }));
  decal('shutter', tex((g, S, r, h) => drawShutters(g, S, h), 256, 1, { repeat: false, w: 256, h: 192 }));
  decal('door', tex((g, S, r, h) => drawDoor(g, S, h), 128, 1, { repeat: false, w: 128, h: 256 }));
  decal('railing', tex((g, S, r, h) => drawRailing(g, S, h), 256, 1, { repeat: false, w: 256, h: 64 }), true);

  // ---- geometry buckets ----------------------------------------------
  function bucket(key) {
    let b = buckets.get(key);
    if (!b) {
      b = { pos: [], nor: [], uv: [], col: [], idx: [] };
      buckets.set(key, b);
    }
    return b;
  }

  function vert(b, p, n, uv, c) {
    b.pos.push(p[0], p[1], p[2]);
    b.nor.push(n[0], n[1], n[2]);
    b.uv.push(uv[0], uv[1]);
    b.col.push(c[0], c[1], c[2]);
    return b.pos.length / 3 - 1;
  }

  // Quads / triangles wind themselves so the front face points along n.
  function quad(key, p0, p1, p2, p3, n, uv0, uv1, uv2, uv3, c) {
    const b = bucket(key);
    const flip = dot(cross(sub(p1, p0), sub(p2, p0)), n) < 0;
    const i0 = vert(b, p0, n, uv0, c);
    const i1 = vert(b, p1, n, uv1, c);
    const i2 = vert(b, p2, n, uv2, c);
    const i3 = vert(b, p3, n, uv3, c);
    if (!flip) b.idx.push(i0, i1, i2, i0, i2, i3);
    else b.idx.push(i0, i2, i1, i0, i3, i2);
  }

  function tri(key, p0, p1, p2, n, uv0, uv1, uv2, c) {
    const b = bucket(key);
    const flip = dot(cross(sub(p1, p0), sub(p2, p0)), n) < 0;
    const i0 = vert(b, p0, n, uv0, c);
    const i1 = vert(b, p1, n, uv1, c);
    const i2 = vert(b, p2, n, uv2, c);
    if (!flip) b.idx.push(i0, i1, i2);
    else b.idx.push(i0, i2, i1);
  }

  // Axis-aligned-in-(u,v) box: footprint centred at world (cx,cz), axes (ux,uz) and (vx,vz).
  function box(key, cx, cz, ax, sizeU, sizeV, y0, y1, c, { bottom = false, top = true } = {}) {
    const ux = ax.ux, uz = ax.uz, vx = -uz, vz = ux;
    const hu = sizeU / 2, hv = sizeV / 2;
    const P = (u, v, y) => [cx + ux * u + vx * v, y, cz + uz * u + vz * v];
    const h = y1 - y0;
    const sides = [
      [[-hu, -hv], [hu, -hv], [-uz * 0 - vx, 0, -vz], sizeU],
      [[hu, hv], [-hu, hv], [vx, 0, vz], sizeU],
      [[hu, -hv], [hu, hv], [ux, 0, uz], sizeV],
      [[-hu, hv], [-hu, -hv], [-ux, 0, -uz], sizeV]
    ];
    for (const [a, b2, n, len] of sides) {
      quad(key, P(a[0], a[1], y0), P(b2[0], b2[1], y0), P(b2[0], b2[1], y1), P(a[0], a[1], y1),
        norm(n), [0, y0], [len, y0], [len, y0 + h], [0, y0 + h], c);
    }
    if (top) {
      quad(key, P(-hu, -hv, y1), P(hu, -hv, y1), P(hu, hv, y1), P(-hu, hv, y1),
        [0, 1, 0], [0, 0], [sizeU, 0], [sizeU, sizeV], [0, sizeV], c);
    }
    if (bottom) {
      quad(key, P(-hu, -hv, y0), P(hu, -hv, y0), P(hu, hv, y0), P(-hu, hv, y0),
        [0, -1, 0], [0, 0], [sizeU, 0], [sizeU, sizeV], [0, sizeV], c);
    }
  }

  // ---- one building ---------------------------------------------------
  function add(rings, props = {}, id = 0) {
    if (!rings || !rings.length || rings[0].length < 4) return false;
    const rng = mulberry32(stableHash(id));

    const toPts = ring => {
      const pts = ring.map(c => project(c[0], c[1]));
      const f = pts[0];
      const l = pts[pts.length - 1];
      if (Math.abs(f.x - l.x) < 1e-6 && Math.abs(f.z - l.z) < 1e-6) pts.pop();
      return pts;
    };
    const outer = toPts(rings[0]);
    if (outer.length < 3) return false;
    const holes = rings.slice(1).map(toPts).filter(r => r.length >= 3);

    const signedArea = pts => {
      let a = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const q = pts[(i + 1) % pts.length];
        a += p.x * q.z - q.x * p.z;
      }
      return a / 2;
    };
    const area = Math.abs(signedArea(outer));
    if (area < 5) return false;

    // centre, ground
    let cx = 0, cz = 0;
    for (const p of outer) { cx += p.x; cz += p.z; }
    cx /= outer.length; cz /= outer.length;

    let gMin = Infinity, gSum = 0, gN = 0;
    const sampleGround = (x, z) => {
      const g = getGround(x, z);
      gMin = Math.min(gMin, g); gSum += g; gN++;
    };
    for (const p of outer) sampleGround(p.x, p.z);
    sampleGround(cx, cz);
    const baseY = gSum / gN + 0.12;
    const bottomY = gMin - 0.6;

    // style
    const styleName = pickStyle(props, area, baseY, rng);
    const S = STYLES[styleName];
    const detail = detailAt(cx, cz);

    // principal axes of the footprint
    let xx = 0, zz = 0, xz = 0;
    for (const p of outer) {
      const dx = p.x - cx, dz = p.z - cz;
      xx += dx * dx; zz += dz * dz; xz += dx * dz;
    }
    const ang = 0.5 * Math.atan2(2 * xz, xx - zz);
    const ux = Math.cos(ang), uz = Math.sin(ang);
    const vx = -uz, vz = ux;
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    for (const p of outer) {
      const u = (p.x - cx) * ux + (p.z - cz) * uz;
      const v = (p.x - cx) * vx + (p.z - cz) * vz;
      uMin = Math.min(uMin, u); uMax = Math.max(uMax, u);
      vMin = Math.min(vMin, v); vMax = Math.max(vMax, v);
    }
    const length = uMax - uMin;
    const width = vMax - vMin;
    const rectangularity = area / Math.max(1, length * width);

    // heights
    const explicit = explicitHeight(props);
    let floors, storeyH, wallH;
    if (explicit) {
      floors = Math.max(1, Math.round(explicit / S.storey));
      storeyH = explicit / floors;
      wallH = explicit;
    } else if (S.fixedH) {
      wallH = range(rng, S.fixedH);
      floors = Math.max(1, S.floors[0]);
      storeyH = wallH / floors;
    } else {
      floors = S.floors[0] + Math.floor(rng() * (S.floors[1] - S.floors[0] + 1));
      storeyH = S.storey;
      wallH = floors * storeyH;
    }
    wallH = clamp(wallH, 2.4, 26);
    const eaveY = baseY + wallH;

    // roof shape
    const osmRoof = String(props['roof:shape'] || '').toLowerCase();
    const canPitch =
      rectangularity >= 0.85 && outer.length <= 12 &&
      width >= 2.6 && width <= 30 && length <= 80;
    let roofType = 'flat';
    if (canPitch && osmRoof !== 'flat') {
      if (osmRoof === 'hipped' || osmRoof === 'pyramidal') roofType = 'hip';
      else if (osmRoof === 'gabled') roofType = 'gable';
      else if (S.roofShape === 'flat') roofType = rng() < S.flatChance ? 'flat' : 'gable';
      else if (S.roofShape === 'hip') roofType = rng() < S.hipChance ? 'hip' : 'gable';
      else roofType = (S.hipChance && rng() < S.hipChance) ? 'hip' : 'gable';
      if (length < width * 1.15 && roofType === 'gable') roofType = 'hip';
    }

    // materials / colours
    const wallKey = S.wall;
    const osmWall = parseOsmColour(props['building:colour']);
    let upperCol;
    if (wallKey === 'timber') {
      upperCol = styleName === 'barn' ? pick(rng, TIMBER_OLD)
        : rng() < 0.35 ? pick(rng, TIMBER_NEW) : pick(rng, TIMBER_AGED);
    } else {
      upperCol = osmWall || (styleName === 'church' || styleName === 'chapel'
        ? hex('#f4f1ea') : pick(rng, PLASTER));
    }
    upperCol = shade(upperCol, 0.92 + rng() * 0.12);

    let lowerKey = null, lowerH = 0;
    let lowerCol = shade(pick(rng, STONE_TINT), 0.9 + rng() * 0.15);
    if (styleName === 'chalet') {
      lowerKey = rng() < 0.45 ? 'stone' : 'plaster';
      lowerH = storeyH;
      if (lowerKey === 'plaster') lowerCol = osmWall || pick(rng, PLASTER);
    } else if (styleName === 'valley') {
      if (rng() < 0.5) { lowerKey = 'stone'; lowerH = range(rng, [0.7, 1.1]); }
    } else if (styleName === 'villa') {
      if (rng() < 0.6) { lowerKey = 'stone'; lowerH = range(rng, [0.9, 1.4]); }
    } else if (styleName === 'barn') {
      if (rng() < 0.85) { lowerKey = 'stone'; lowerH = Math.min(2.4, wallH * 0.5); }
    } else if (styleName === 'church' || styleName === 'chapel') {
      lowerKey = 'stone'; lowerH = 1.0;
    }
    if (lowerH >= wallH - 0.3) lowerH = wallH - 0.3;

    const roofKey = roofType === 'flat' ? 'tar' : pick(rng, S.roofMats);
    const roofCol = shade(
      roofKey === 'slate' ? pick(rng, SLATE)
        : roofKey === 'tile' ? pick(rng, TILE)
          : roofKey === 'shingle' ? pick(rng, SHINGLE)
            : roofKey === 'metal' ? pick(rng, METAL)
              : [0.62, 0.62, 0.62],
      0.9 + rng() * 0.2
    );

    // ---- walls ----
    const wallBands = [];
    if (lowerKey && lowerKey !== wallKey) {
      wallBands.push({ key: lowerKey, y0: bottomY, y1: baseY + lowerH, col: lowerCol });
      wallBands.push({ key: wallKey, y0: baseY + lowerH, y1: eaveY, col: upperCol });
    } else if (lowerKey) {
      wallBands.push({ key: wallKey, y0: bottomY, y1: eaveY, col: lowerKey === 'stone' ? lowerCol : upperCol });
    } else {
      wallBands.push({ key: wallKey, y0: bottomY, y1: eaveY, col: upperCol });
    }

    const edges = [];   // outer edges for windows
    const addRing = (pts, isHole) => {
      const sgn = Math.sign(signedArea(pts)) || 1;
      let s = 0;
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % pts.length];
        const dx = p1.x - p0.x, dz = p1.z - p0.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        const dirx = dx / len, dirz = dz / len;
        let nx = dirz * sgn, nz = -dirx * sgn;
        if (isHole) { nx = -nx; nz = -nz; }
        const n = [nx, 0, nz];

        for (const band of wallBands) {
          quad(band.key,
            [p0.x, band.y0, p0.z], [p1.x, band.y0, p1.z],
            [p1.x, band.y1, p1.z], [p0.x, band.y1, p0.z],
            n, [s, band.y0 - baseY], [s + len, band.y0 - baseY],
            [s + len, band.y1 - baseY], [s, band.y1 - baseY], band.col);
        }
        if (!isHole) edges.push({ p0, dirx, dirz, nx, nz, len });
        s += len;
      }
    };
    addRing(outer, false);
    for (const h of holes) addRing(h, true);

    // ---- roof ----
    const world = (u, v, y) => [cx + ux * u + vx * v, y, cz + uz * u + vz * v];
    let ridgeY = eaveY;
    let ridgeA = 0, ridgeB = 0;
    const vMid = (vMin + vMax) / 2;

    if (roofType === 'flat') {
      const contour = outer.map(p => new THREE.Vector2(p.x, p.z));
      const holeV = holes.map(h => h.map(p => new THREE.Vector2(p.x, p.z)));
      const all = contour.concat(...holeV);
      const tris = THREE.ShapeUtils.triangulateShape(contour, holeV);
      for (const t of tris) {
        const a = all[t[0]], b = all[t[1]], c = all[t[2]];
        tri('tar', [a.x, eaveY, a.y], [b.x, eaveY, b.y], [c.x, eaveY, c.y], [0, 1, 0],
          [a.x * 0.5, a.y * 0.5], [b.x * 0.5, b.y * 0.5], [c.x * 0.5, c.y * 0.5], roofCol);
      }
      // low parapet lip so flat roofs read as roofs
      if (styleName === 'industrial' || styleName === 'villa') {
        // (kept simple: walls already end at eaveY)
      }
    } else {
      const pitch = range(rng, S.pitch);
      const tanP = Math.tan((pitch * Math.PI) / 180);
      const eaveOv = range(rng, S.eave);
      const gableOv = range(rng, S.gable);
      const rise = clamp((width / 2) * tanP, 0.7, 7.5);
      const slope = rise / (width / 2);
      ridgeY = eaveY + rise;
      const yE = eaveY - eaveOv * slope;
      const slopeLen = Math.hypot(width / 2 + eaveOv, ridgeY - yE);
      const upN = p => { const n = norm(p); return n[1] < 0 ? [-n[0], -n[1], -n[2]] : n; };

      let uA, uB, rA, rB;
      if (roofType === 'gable') {
        uA = uMin - gableOv; uB = uMax + gableOv;
        rA = uA; rB = uB;
      } else {
        uA = uMin - eaveOv; uB = uMax + eaveOv;
        const half = width / 2;
        if (length > width) { rA = uMin + half; rB = uMax - half; }
        else { rA = rB = (uMin + uMax) / 2; }
      }
      ridgeA = rA; ridgeB = rB;

      const e1 = world(uA, vMin - eaveOv, yE);
      const e2 = world(uB, vMin - eaveOv, yE);
      const r2 = world(rB, vMid, ridgeY);
      const r1 = world(rA, vMid, ridgeY);
      const f1 = world(uA, vMax + eaveOv, yE);
      const f2 = world(uB, vMax + eaveOv, yE);
      const ulen = uB - uA;

      const nFront = upN(cross(sub(e2, e1), sub(r1, e1)));
      quad(roofKey, e1, e2, r2, r1, nFront, [0, 0], [ulen, 0], [ulen - (uB - rB), slopeLen], [rA - uA, slopeLen], roofCol);
      const nBack = upN(cross(sub(f2, f1), sub(r1, f1)));
      quad(roofKey, f1, f2, r2, r1, nBack, [0, 0], [ulen, 0], [ulen - (uB - rB), slopeLen], [rA - uA, slopeLen], roofCol);

      if (roofType === 'gable') {
        // gable end walls in the wall material
        for (const end of [-1, 1]) {
          const u = end < 0 ? uMin : uMax;
          const n = [ux * end, 0, uz * end];
          tri(wallKey,
            world(u, vMin, eaveY), world(u, vMax, eaveY), world(u, vMid, ridgeY), n,
            [0, eaveY - baseY], [width, eaveY - baseY], [width / 2, ridgeY - baseY], upperCol);
        }
      } else {
        const ea = world(uA, vMin - eaveOv, yE), eb = world(uA, vMax + eaveOv, yE);
        const ec = world(uB, vMin - eaveOv, yE), ed = world(uB, vMax + eaveOv, yE);
        const ra = world(rA, vMid, ridgeY), rb = world(rB, vMid, ridgeY);
        tri(roofKey, ea, eb, ra, upN(cross(sub(eb, ea), sub(ra, ea))), [0, 0], [width, 0], [width / 2, slopeLen], roofCol);
        tri(roofKey, ec, ed, rb, upN(cross(sub(ed, ec), sub(rb, ec))), [0, 0], [width, 0], [width / 2, slopeLen], roofCol);
      }

      // chimney
      if (detail >= 1 && S.chimney && rng() < S.chimney) {
        const cu = lerp(rA + 0.6, Math.max(rA + 0.6, rB - 0.6), rng());
        const cp = world(cu, vMid, 0);
        box('stone', cp[0], cp[2], { ux, uz }, 0.6, 0.6, ridgeY - 0.7, ridgeY + 1.1,
          shade(pick(rng, STONE_TINT), 0.75));
      }
    }

    // ---- church tower ----
    if (S.tower && roofType !== 'flat') {
      const t = clamp(width * 0.55, 3, 4.6);
      const end = rng() < 0.5 ? 1 : -1;
      const uc = end > 0 ? uMax + t / 2 - 0.2 : uMin - t / 2 + 0.2;
      const towerTop = eaveY + 7.5;
      const tp = world(uc, vMid, 0);
      const stoneTint = shade(pick(rng, STONE_TINT), 1.05);
      box('stone', tp[0], tp[2], { ux, uz }, t, t, bottomY, towerTop, stoneTint, { top: false });
      const spireH = 7;
      const hs = t / 2 + 0.2;
      const apex = [tp[0], towerTop + spireH, tp[2]];
      const corners = [[-hs, -hs], [hs, -hs], [hs, hs], [-hs, hs]].map(([u, v]) =>
        [tp[0] + ux * u + vx * v, towerTop, tp[2] + uz * u + vz * v]);
      const spireCol = shade(pick(rng, SLATE), 0.55);
      for (let i = 0; i < 4; i++) {
        const a = corners[i], b = corners[(i + 1) % 4];
        const n = norm(cross(sub(b, a), sub(apex, a)));
        tri('slate', a, b, apex, n[1] < 0 ? [-n[0], -n[1], -n[2]] : n,
          [0, 0], [t, 0], [t / 2, spireH], spireCol);
      }
      if (detail >= 1) {
        for (const [du, dv, nxv, nzv] of [
          [t / 2, 0, ux, uz], [-t / 2, 0, -ux, -uz], [0, t / 2, vx, vz], [0, -t / 2, -vx, -vz]
        ]) {
          const c0 = world(uc + du, vMid + dv, 0);
          const lx = -nzv, lz = nxv; // along the face
          const y0 = towerTop - 3.0, w = 0.8, h = 1.6, off = 0.04;
          const bl = [c0[0] + nxv * off - lx * w / 2, y0, c0[2] + nzv * off - lz * w / 2];
          const br = [c0[0] + nxv * off + lx * w / 2, y0, c0[2] + nzv * off + lz * w / 2];
          quad('window', bl, br, [br[0], y0 + h, br[2]], [bl[0], y0 + h, bl[2]],
            [nxv, 0, nzv], [0, 0], [1, 0], [1, 1], [0, 1], WHITE);
        }
      }
    }

    // ---- windows, shutters, door ----
    if (detail >= 1 && S.winSpacing < 90) {
      const winW = range(rng, S.winW);
      const winH = range(rng, S.winH);
      const useShutters = detail >= 2 && rng() < S.shutters;
      const shutterCol = pick(rng, SHUTTER);
      const sill = styleName === 'church' ? 1.8 : styleName === 'industrial' ? 1.6 : 0.95;

      const outsideGround = (edge, t, off) =>
        getGround(edge.p0.x + edge.dirx * t + edge.nx * off, edge.p0.z + edge.dirz * t + edge.nz * off);

      // pick one door position
      let door = null;
      if (styleName !== 'shed' && detail >= 1) {
        const candidates = edges
          .filter(e => e.len >= 2.4)
          .sort((a, b) => b.len - a.len)
          .slice(0, 4);
        for (const e of candidates) {
          const t = e.len * (0.3 + rng() * 0.4);
          if (outsideGround(e, t, 1.0) <= baseY + 0.45) {
            door = { e, t };
            break;
          }
        }
      }

      for (const e of edges) {
        const usable = e.len - 1.8;
        if (usable < winW) continue;
        const n = Math.floor(usable / S.winSpacing) + 1;
        const spacing = n > 1 ? Math.min(S.winSpacing, usable / (n - 1)) : 0;
        for (let k = 0; k < n; k++) {
          const t = e.len / 2 + (k - (n - 1) / 2) * spacing;
          for (let f = 0; f < floors; f++) {
            if (styleName === 'barn' && f === 0) continue;
            const y0 = baseY + f * storeyH + sill;
            if (y0 + winH > eaveY - 0.25) continue;
            if (f === 0 && door && door.e === e && Math.abs(door.t - t) < 1.1) continue;
            if (outsideGround(e, t, 0.8) > y0 - 0.1) continue;
            if (rng() < 0.07) continue;

            const off = 0.05;
            const pL = [e.p0.x + e.dirx * (t - winW / 2) + e.nx * off, y0, e.p0.z + e.dirz * (t - winW / 2) + e.nz * off];
            const pR = [e.p0.x + e.dirx * (t + winW / 2) + e.nx * off, y0, e.p0.z + e.dirz * (t + winW / 2) + e.nz * off];
            const nn = [e.nx, 0, e.nz];
            quad('window', pL, pR, [pR[0], y0 + winH, pR[2]], [pL[0], y0 + winH, pL[2]],
              nn, [0, 0], [1, 0], [1, 1], [0, 1], WHITE);

            if (useShutters) {
              const so = 0.03;
              const sw = winW * 2;
              const sL = [e.p0.x + e.dirx * (t - sw / 2) + e.nx * so, y0, e.p0.z + e.dirz * (t - sw / 2) + e.nz * so];
              const sR = [e.p0.x + e.dirx * (t + sw / 2) + e.nx * so, y0, e.p0.z + e.dirz * (t + sw / 2) + e.nz * so];
              quad('shutter', sL, sR, [sR[0], y0 + winH, sR[2]], [sL[0], y0 + winH, sL[2]],
                nn, [0, 0], [1, 0], [1, 1], [0, 1], shutterCol);
            }
          }
        }
      }

      if (door) {
        const { e, t } = door;
        const w = 1.0, h = 2.05, off = 0.04;
        const pL = [e.p0.x + e.dirx * (t - w / 2) + e.nx * off, baseY, e.p0.z + e.dirz * (t - w / 2) + e.nz * off];
        const pR = [e.p0.x + e.dirx * (t + w / 2) + e.nx * off, baseY, e.p0.z + e.dirz * (t + w / 2) + e.nz * off];
        quad('door', pL, pR, [pR[0], baseY + h, pR[2]], [pL[0], baseY + h, pL[2]],
          [e.nx, 0, e.nz], [0, 0], [1, 0], [1, 1], [0, 1], pick(rng, DOOR));
      }
    }

    // ---- chalet balcony on a gable end ----
    if (detail >= 2 && S.balcony && roofType === 'gable' && floors >= 2 && rng() < S.balcony && width >= 4.5) {
      const end = rng() < 0.5 ? 1 : -1;
      const depth = 1.25;
      const bw = Math.min(width * 0.72, 4.6);
      const uEnd = end > 0 ? uMax : uMin;
      const uc = uEnd + end * depth / 2;
      const bp = world(uc, vMid, 0);
      const y = baseY + storeyH;
      const wood = shade(pick(rng, TIMBER_AGED), 1.0);
      box('timber', bp[0], bp[2], { ux, uz }, depth, bw, y - 0.14, y, wood, { bottom: true });
      const railCol = shade(wood, 0.85);
      const rh = 0.95;
      const faces = [
        [uc + end * depth / 2, vMid - bw / 2, uc + end * depth / 2, vMid + bw / 2, [ux * end, 0, uz * end], bw],
        [uc - end * depth / 2, vMid - bw / 2, uc + end * depth / 2, vMid - bw / 2, [-vx, 0, -vz], depth],
        [uc - end * depth / 2, vMid + bw / 2, uc + end * depth / 2, vMid + bw / 2, [vx, 0, vz], depth]
      ];
      for (const [u0, v0, u1, v1, n, len] of faces) {
        const a = world(u0, v0, y), b = world(u1, v1, y);
        quad('railing', a, b, [b[0], y + rh, b[2]], [a[0], y + rh, a[2]], n,
          [0, 0], [len / 1.2, 0], [len / 1.2, 1], [0, 1], railCol);
      }
    }

    return true;
  }

  // ---- finish ---------------------------------------------------------
  function build(group) {
    let triangles = 0;
    for (const [key, b] of buckets) {
      if (!b.idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      geo.setIndex(b.idx);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, materials[key]);
      const isDecal = ['window', 'shutter', 'door', 'railing'].includes(key);
      mesh.castShadow = !isDecal;
      mesh.receiveShadow = !isDecal;
      mesh.name = `swiss-buildings-${key}`;
      group.add(mesh);
      built.push(mesh);
      triangles += b.idx.length / 3;
    }
    buckets.clear();
    return triangles;
  }

  function dispose() {
    for (const m of built) { m.parent?.remove(m); m.geometry.dispose(); }
    built = [];
    for (const k of Object.keys(materials)) materials[k].dispose();
    for (const t of textures) t.dispose();
    buckets.clear();
  }

  return { add, build, dispose, materials };
}
