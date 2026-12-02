// Randomised event schedule for one journey.
//
// Stations and tunnels are FIXED events. This fills the gaps between them with
// random events (ufo, boulder, birds, cloud) and short weather spells (rain, snow)
// so that no stretch of the journey longer than `gapMax` (2.5%) goes without
// something happening.
//
// Positions are `t` values: fractions (0..1) of the route.
//
//   const schedule = generateEventSchedule({
//     routeLength,                                  // metres
//     stations: [{ t }],                            // fixed events
//     tunnels:  [{ tStart, tEnd }],                 // fixed events (cover their length)
//   });
//   schedule.discrete  -> [{ id, type, at, side }]
//   schedule.weather   -> [{ id, type, from, to, intensity }]   (rain / snow spells)
//   fixedEvents: [{ id, type, at, side, config }]   hand-placed events (kept exactly as given;
//                                                   random ones are scheduled around them)
//   schedule.maxGap    -> largest event-free stretch left (fraction of the route)
//   schedule.unfilledGaps -> gaps that could not be filled (usually none)

const DEFAULTS = {
  gapMax: 0.025,             // longest event-free stretch allowed
  edgeMargin: 0.01,          // no random events this close to the very start / end
  minSeparation: 0.01,       // keeps one event from overlapping the next (must be < gapMax / 2)
  weatherLength: [0.012, 0.025], // a rain/snow spell lasts this fraction of the route
  weatherMinGap: 0.05,       // clear weather between two spells
  weatherMaxCoverage: 0.3,   // at most this much of the route is wet/snowy
  // Metres to keep clear of stations and tunnels (the boulder spawns ~145 m ahead
  // of the train, so it needs the most room).
  keepOut: {
    default: { station: 150, tunnel: 120 },
    boulder: { station: 320, tunnel: 320 },
    weather: { station: 100, tunnel: 100 }
  },
  weights: { ufo: 0.7, boulder: 1, birds: 1, cloud: 1, rain: 1, snow: 1 }
};

const WEATHER = new Set(['rain', 'snow']);
const EPS = 1e-9;

// ---------- small interval helpers ----------
function mergeIntervals(list) {
  const sorted = list.filter(([a, b]) => b >= a).map(([a, b]) => [a, b]).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + EPS) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

function complement(blocked, lo, hi) {
  const free = [];
  let cursor = lo;
  for (const [a, b] of mergeIntervals(blocked)) {
    if (a > cursor) free.push([cursor, Math.min(a, hi)]);
    cursor = Math.max(cursor, b);
    if (cursor >= hi) break;
  }
  if (cursor < hi) free.push([cursor, hi]);
  return free.filter(([a, b]) => b - a > 1e-6);
}

function intersect(list, lo, hi) {
  const out = [];
  for (const [a, b] of list) {
    const s = Math.max(a, lo);
    const e = Math.min(b, hi);
    if (e - s > 1e-6) out.push([s, e]);
  }
  return out;
}

function subtract(list, forbidden) {
  let out = list;
  for (const [fa, fb] of forbidden) {
    const next = [];
    for (const [a, b] of out) {
      if (fb <= a || fa >= b) {
        next.push([a, b]);
        continue;
      }
      if (fa > a) next.push([a, fa]);
      if (fb < b) next.push([fb, b]);
    }
    out = next;
  }
  return out.filter(([a, b]) => b - a > 1e-6);
}

function pickFromIntervals(list, rng) {
  const total = list.reduce((sum, [a, b]) => sum + (b - a), 0);
  if (total <= 1e-6) return null;
  let r = rng() * total;
  for (const [a, b] of list) {
    if (r <= b - a) return a + r;
    r -= b - a;
  }
  const last = list[list.length - 1];
  return last[1];
}

function weightedOrder(weights, rng) {
  // Weighted random order without replacement; zero-weight types are dropped.
  const pool = Object.entries(weights).filter(([, w]) => w > 0);
  const order = [];
  while (pool.length) {
    const total = pool.reduce((s, [, w]) => s + w, 0);
    let r = rng() * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx++) {
      if (r <= pool[idx][1]) break;
      r -= pool[idx][1];
    }
    order.push(pool[idx][0]);
    pool.splice(idx, 1);
  }
  return order;
}

export function generateEventSchedule(input) {
  const {
    routeLength,
    stations = [],
    tunnels = [],
    fixedEvents = [],
    rng = Math.random
  } = input;
  const cfg = {
    ...DEFAULTS,
    ...(input.options || {}),
    keepOut: { ...DEFAULTS.keepOut, ...((input.options || {}).keepOut || {}) },
    weights: { ...DEFAULTS.weights, ...((input.options || {}).weights || {}) }
  };
  const { gapMax, edgeMargin, minSeparation } = cfg;

  // Fixed events and the stretch each one occupies
  const anchors = [];
  for (const s of stations) anchors.push([s.t, s.t]);
  for (const tn of tunnels) anchors.push([Math.min(tn.tStart, tn.tEnd), Math.max(tn.tStart, tn.tEnd)]);
  for (const ev of fixedEvents) anchors.push([ev.at, ev.at]);

  // Where each kind of event may go: everything except the keep-out zones around
  // stations and tunnels (cached per keep-out profile).
  const freeCache = new Map();
  const freeFor = (profile) => {
    if (freeCache.has(profile)) return freeCache.get(profile);
    const k = cfg.keepOut[profile] || cfg.keepOut.default;
    const kStation = k.station / routeLength;
    const kTunnel = k.tunnel / routeLength;
    const blocked = [
      ...stations.map((s) => [s.t - kStation, s.t + kStation]),
      ...tunnels.map((tn) => [Math.min(tn.tStart, tn.tEnd) - kTunnel, Math.max(tn.tStart, tn.tEnd) + kTunnel])
    ];
    const free = complement(blocked, edgeMargin, 1 - edgeMargin);
    freeCache.set(profile, free);
    return free;
  };
  const profileOf = (type) => (WEATHER.has(type) ? 'weather' : type === 'boulder' ? 'boulder' : 'default');

  const placed = []; // random events placed so far (discrete + weather)

  function findGaps() {
    const merged = mergeIntervals(anchors);
    const gaps = [];
    let cursor = 0;
    for (const [a, b] of merged) {
      if (a - cursor > EPS) gaps.push([cursor, a]);
      cursor = Math.max(cursor, b);
    }
    if (1 - cursor > EPS) gaps.push([cursor, 1]);
    return gaps;
  }

  const gapKey = ([a, b]) => `${a.toFixed(4)}:${b.toFixed(4)}`;

  // Window (in t) in which an event's START may fall so the gap shrinks sensibly.
  function startWindow(gap, lengthOfEvent) {
    const [a, b] = gap;
    const g = b - a;
    let lo = a + (a <= EPS ? 0 : minSeparation);
    let hi = b - minSeparation - lengthOfEvent;
    hi = Math.min(hi, a + 0.97 * gapMax);                 // left sub-gap must stay within gapMax
    // One event can only satisfy BOTH sides if the gap is small enough; otherwise place
    // it near the left edge and let the next pass fill what remains.
    if (g - lengthOfEvent <= 2 * 0.97 * gapMax) lo = Math.max(lo, b - lengthOfEvent - 0.97 * gapMax);
    return [lo, hi];
  }

  function placeDiscrete(type, gap) {
    const [a, b] = gap;
    const g = b - a;
    const [lo, hi] = startWindow(gap, 0);
    if (hi - lo < 1e-6) return null;
    const free = freeFor(profileOf(type));

    // Prefer the middle part of the allowed window so spacing stays even
    let pLo = lo;
    let pHi = hi;
    if (g > 2 * 0.97 * gapMax) {
      pLo = Math.max(lo, a + 0.55 * gapMax);
      pHi = Math.min(hi, a + 0.95 * gapMax);
    } else {
      const mid = (lo + hi) / 2;
      const half = (hi - lo) * 0.3;
      pLo = mid - half;
      pHi = mid + half;
    }
    const preferred = intersect(free, pLo, pHi);
    const options = preferred.length ? preferred : intersect(free, lo, hi);
    const at = pickFromIntervals(options, rng);
    if (at === null) return null;
    return { kind: 'discrete', type, at, from: at, to: at };
  }

  function placeWeather(type, gap) {
    const [lenMin, lenMax] = cfg.weatherLength;
    const free = freeFor('weather');
    const existing = placed.filter((e) => e.kind === 'weather');

    for (const len of [lenMin + rng() * (lenMax - lenMin), lenMin]) {
      const [lo, hi] = startWindow(gap, len);
      if (hi - lo < 1e-6) continue;
      // The whole spell [from, from + len] must sit inside one free stretch
      let options = [];
      for (const [fa, fb] of free) {
        if (fb - fa >= len) options.push([fa, fb - len]);
      }
      options = intersect(options, lo, hi);
      // ...and keep clear weather between spells
      options = subtract(options, existing.map((w) => [w.from - cfg.weatherMinGap - len, w.to + cfg.weatherMinGap]));
      const from = pickFromIntervals(options, rng);
      if (from !== null) return { kind: 'weather', type, at: from + len / 2, from, to: from + len };
    }
    return null;
  }

  function typeWeights(gap) {
    const centre = (gap[0] + gap[1]) / 2;
    const weights = { ...cfg.weights };
    // The line climbs from ~1000 m to ~1700 m: snow is likelier high up, rain low down
    weights.snow *= 0.3 + 1.7 * centre;
    weights.rain *= 1.5 - centre;
    // Avoid the same event type twice in a row
    const neighbours = [...fixedEvents, ...placed]
      .filter((e) => Math.abs(e.at - centre) < 0.12)
      .sort((x, y) => Math.abs(x.at - centre) - Math.abs(y.at - centre))
      .slice(0, 2);
    for (const n of neighbours) weights[n.type] *= 0.1;
    // Cap how much of the journey is wet or snowy
    const wetNow = placed.filter((e) => e.kind === 'weather').reduce((s, e) => s + (e.to - e.from), 0);
    if (wetNow + cfg.weatherLength[0] > cfg.weatherMaxCoverage) {
      weights.rain = 0;
      weights.snow = 0;
    }
    return weights;
  }

  const skipped = new Set();
  for (let guard = 0; guard < 500; guard++) {
    const candidates = findGaps()
      .filter((gap) => gap[1] - gap[0] > gapMax + EPS && !skipped.has(gapKey(gap)))
      .sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]));
    if (!candidates.length) break;

    const gap = candidates[0];
    let result = null;
    for (const type of weightedOrder(typeWeights(gap), rng)) {
      result = WEATHER.has(type) ? placeWeather(type, gap) : placeDiscrete(type, gap);
      if (result) {
        result.type = type;
        break;
      }
    }
    if (!result) {
      skipped.add(gapKey(gap)); // nowhere legal to put anything here
      continue;
    }
    placed.push(result);
    anchors.push([result.from, result.to]);
  }

  // ---------- output ----------
  placed.sort((x, y) => x.from - y.from);
  const discrete = fixedEvents.map((e) => ({ ...e, side: e.side ?? (rng() < 0.5 ? -1 : 1), fixed: true }));
  const weather = [];
  const counters = {};
  for (const e of placed) {
    counters[e.type] = (counters[e.type] || 0) + 1;
    const id = `${e.type}-${counters[e.type]}`;
    if (e.kind === 'weather') {
      const intensity = e.type === 'rain' ? 0.55 + rng() * 0.35 : 0.5 + rng() * 0.35;
      weather.push({ id, type: e.type, from: e.from, to: e.to, intensity });
    } else {
      discrete.push({ id, type: e.type, at: e.at, side: rng() < 0.5 ? -1 : 1 });
    }
  }

  discrete.sort((x, y) => x.at - y.at);

  const remaining = findGaps();
  const unfilledGaps = remaining.filter((g) => g[1] - g[0] > gapMax + EPS);
  const maxGap = remaining.reduce((m, g) => Math.max(m, g[1] - g[0]), 0);
  return { discrete, weather, maxGap, unfilledGaps };
}
