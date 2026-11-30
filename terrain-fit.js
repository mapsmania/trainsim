// terrain-fit.js
// Keeps the track, and everything built on the ground, sitting exactly on the terrain mesh.
//
// Why things used to float or sink:
//  1. Objects were placed using the raw DEM, but the terrain MESH is only sampled every
//     ~10-12 m and drawn as triangles, so on steep slopes the two disagree by metres.
//  2. The track was lifted by a fixed 0.85 m, and the ground beside it was never levelled,
//     so on a side-slope the bed hung in the air on one side and was buried on the other.
//
// This module fixes both:
//  - sampleHeight() reproduces the mesh triangles exactly (use it for ALL placement).
//  - fitTrackToTerrain() smooths the track profile, cuts / fills a formation into the
//    terrain along it (not through tunnels), then snaps the track to the final mesh.
//
// Pure maths: no THREE, no DOM.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = t => t * t * (3 - 2 * t);

export const DEFAULT_FIT = {
  trackOffset: 0.28,      // track reference point above the ground (ballast underside sits ~0.06 m into it)
  innerRadius: 9,         // fully levelled half-width (m)
  stationInnerRadius: 16, // wider terrace around stations (m)
  minBlend: 8,            // minimum distance over which the cut/fill fades out (m)
  slopeBlend: 22,         // extra fade distance per 1.0 of cross-slope (steeper = wider)
  maxRadius: 34,          // hard limit on cut/fill reach (m)
  stationHalfLength: 34,  // station zone either side of the stop (m)
  preSmooth: 24,          // smoothing radius for the DEM profile (m)
  postSmooth: 12,         // smoothing radius after snapping (m)
  subSample: 3            // spacing of the samples used to carve (m)
};

export function createHeightfield({ x0, z0, stepX, stepZ, cols, rows, heights }) {
  return {
    x0, z0, stepX, stepZ, cols, rows,
    heights,
    original: Float32Array.from(heights)
  };
}

// Exact height of the rendered mesh at (x, z).
// Matches THREE.PlaneGeometry's triangulation: (a,b,d) and (b,c,d), diagonal b-d.
export function sampleHeight(hf, x, z, arr = hf.heights) {
  const u = clamp((x - hf.x0) / hf.stepX, 0, hf.cols - 1.000001);
  const v = clamp((z - hf.z0) / hf.stepZ, 0, hf.rows - 1.000001);
  const ix = Math.floor(u);
  const iz = Math.floor(v);
  const fx = u - ix;
  const fz = v - iz;
  const i = iz * hf.cols + ix;

  const hA = arr[i];
  const hD = arr[i + 1];
  const hB = arr[i + hf.cols];
  const hC = arr[i + hf.cols + 1];

  if (fx + fz <= 1) return hA + fx * (hD - hA) + fz * (hB - hA);
  return hC + (1 - fx) * (hB - hC) + (1 - fz) * (hD - hC);
}

export function sampleOriginalHeight(hf, x, z) {
  return sampleHeight(hf, x, z, hf.original);
}

function cumulativeDistance(pts) {
  const s = new Float64Array(pts.length);
  for (let i = 1; i < pts.length; i++) {
    s[i] = s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  return s;
}

// Moving average of y along the route, ignoring tunnel points.
function smoothProfile(pts, s, radius) {
  const src = pts.map(p => p.y);
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].tunnel) continue;
    let sum = 0;
    let n = 0;
    for (let j = i; j >= 0 && s[i] - s[j] <= radius; j--) {
      if (!pts[j].tunnel) { sum += src[j]; n++; }
    }
    for (let j = i + 1; j < pts.length && s[j] - s[i] <= radius; j++) {
      if (!pts[j].tunnel) { sum += src[j]; n++; }
    }
    if (n) pts[i].y = sum / n;
  }
}

function markStations(pts, s, stations, halfLength) {
  for (const st of stations) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - st.x, pts[i].z - st.z);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) continue;
    for (let i = 0; i < pts.length; i++) {
      if (Math.abs(s[i] - s[best]) <= halfLength) pts[i].station = true;
    }
  }
}

function carve(hf, pts, o) {
  const { cols, rows, x0, z0, stepX, stepZ } = hf;
  const weight = new Float32Array(cols * rows);
  const bed = new Float32Array(cols * rows);

  const stamp = (x, y, z, dx, dz, station) => {
    const len = Math.hypot(dx, dz) || 1;
    const lx = dz / len;
    const lz = -dx / len;

    // Cross-slope of the ORIGINAL ground decides how far the cut/fill must reach.
    const hL = sampleOriginalHeight(hf, x + lx * 8, z + lz * 8);
    const hR = sampleOriginalHeight(hf, x - lx * 8, z - lz * 8);
    const crossSlope = Math.abs(hL - hR) / 16;

    const inner = station ? o.stationInnerRadius : o.innerRadius;
    const outer = clamp(
      inner + o.minBlend + crossSlope * o.slopeBlend,
      inner + o.minBlend,
      Math.max(o.maxRadius, inner + o.minBlend)
    );

    const ixMin = Math.max(0, Math.floor((x - outer - x0) / stepX));
    const ixMax = Math.min(cols - 1, Math.ceil((x + outer - x0) / stepX));
    const izMin = Math.max(0, Math.floor((z - outer - z0) / stepZ));
    const izMax = Math.min(rows - 1, Math.ceil((z + outer - z0) / stepZ));

    for (let iz = izMin; iz <= izMax; iz++) {
      const vz = z0 + iz * stepZ;
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const d = Math.hypot(x0 + ix * stepX - x, vz - z);
        if (d >= outer) continue;
        const w = d <= inner ? 1 : 1 - smoothstep((d - inner) / (outer - inner));
        const idx = iz * cols + ix;
        if (w > weight[idx]) {
          weight[idx] = w;
          bed[idx] = y;
        }
      }
    }
  };

  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    if (a.tunnel) continue;
    const b = pts[i + 1];
    const prev = pts[i - 1];

    if (b && !b.tunnel) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const n = Math.max(1, Math.ceil(len / o.subSample));
      for (let k = 0; k < n; k++) {
        const f = k / n;
        stamp(a.x + dx * f, a.y + (b.y - a.y) * f, a.z + dz * f, dx, dz, a.station || b.station);
      }
    } else {
      const dx = prev ? a.x - prev.x : 1;
      const dz = prev ? a.z - prev.z : 0;
      stamp(a.x, a.y, a.z, dx, dz, a.station);
    }
  }

  let changed = 0;
  for (let i = 0; i < weight.length; i++) {
    if (weight[i] <= 0) continue;
    hf.heights[i] = hf.original[i] + (bed[i] - hf.original[i]) * weight[i];
    changed++;
  }
  return changed;
}

// Inside tunnels the track just runs straight between the portals' heights.
function fillTunnels(pts, s) {
  let i = 0;
  while (i < pts.length) {
    if (!pts[i].tunnel) { i++; continue; }
    const start = i;
    while (i < pts.length && pts[i].tunnel) i++;
    const end = i - 1;
    const before = pts[start - 1];
    const after = pts[end + 1];
    const yA = before ? before.y : after ? after.y : pts[start].y;
    const yB = after ? after.y : yA;
    const sA = before ? s[start - 1] : s[start];
    const sB = after ? s[end + 1] : s[end];
    for (let k = start; k <= end; k++) {
      const f = sB > sA ? (s[k] - sA) / (sB - sA) : 0;
      pts[k].y = yA + (yB - yA) * clamp(f, 0, 1);
    }
  }
}

/**
 * pts: [{ x, y, z, tunnel }]  (y = ground height at the track, from the DEM)
 * stations: [{ x, z }]
 * Mutates pts[].y and hf.heights. Returns { changedVertices }.
 */
export function fitTrackToTerrain(hf, pts, stations = [], options = {}) {
  const o = { ...DEFAULT_FIT, ...options };
  hf.heights.set(hf.original);

  const s = cumulativeDistance(pts);
  for (const p of pts) p.station = false;
  markStations(pts, s, stations, o.stationHalfLength);

  smoothProfile(pts, s, o.preSmooth);
  const changedVertices = carve(hf, pts, o);

  // Snap to the mesh that is actually rendered, then remove facet ripple.
  for (const p of pts) {
    if (!p.tunnel) p.y = sampleHeight(hf, p.x, p.z);
  }
  smoothProfile(pts, s, o.postSmooth);
  for (const p of pts) {
    if (!p.tunnel) p.y += o.trackOffset;
  }

  fillTunnels(pts, s);
  return { changedVertices };
}
