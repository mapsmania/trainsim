// speed-plan.js
// Generates the trackside speed-sign array (same format as MANUAL_SIGNS in signs.js)
// from the shape of the route, instead of typing positions by hand.
//
// The rules:
//   * 40 km/h is the lowest speed limit (stops, speed 0, are separate).
//   * 40 km/h through stations and tunnels (and a short distance either side), and for
//     the first stretch of the line (a standing start).
//   * Tight curves cap the speed: tighter curve, lower limit.
//   * Limits are worked back from those slow points: one step up (20 km/h) for every
//     `stepMetres` of distance away from the slow point, up to 120. So you slow down
//     gradually approaching a station, tunnel or tight curve, and speed up gradually
//     leaving it, into straight track.
//
// Limits are direction-specific: a sign tells you the limit for the NEXT stretch in
// the direction you are travelling, so forward and reverse drivers get their own signs.
//
//   const plan = generateSpeedSigns({
//     routeLength,                       // metres
//     getTangent: (s) => ({ x, z }),     // track direction at s metres along the route
//     stations: [{ name, t }],
//     tunnels: [{ tStart, tEnd }],
//   });
//   plan.signs   -> array to pass to createRouteSigns({ manualSigns: plan.signs })

// Gameplay details for each stop (what used to be in MANUAL_SIGNS), keyed by station name.
export const STOP_DETAILS = {
  POSCHIAVO: { dwell: 8, alight: [0, 0], board: [30, 45], terminusDir: -1 },
  PRIVILASCO: { dwell: 5, alight: [0.1, 0.2], board: [2, 8] },
  CADERA: { dwell: 5, alight: [0.1, 0.25], board: [3, 10] },
  CAVAGLIA: { dwell: 10, alight: [0.25, 0.4], board: [4, 12], terminusDir: 1 }
};

// The final signal at the very end of the line (not a platform station)
export const END_OF_LINE = { dist: 99.5, station: 'END OF LINE', passengers: false, dwell: 4 };

const DEFAULTS = {
  sampleMetres: 10,         // resolution of the speed profile
  minKmh: 40,
  maxKmh: 120,
  stepKmh: 20,              // limits move in steps of this size
  stepMetres: 300,          // distance over which the limit changes by one step (also the HUD's braking approach)
  startZoneMetres: 200,     // 40 km/h for the first stretch of the line (a standing start)
  stationZoneMetres: 120,   // 40 km/h this far either side of a station
  tunnelPadMetres: 60,      // 40 km/h this far before and after a tunnel
  postStopSignMetres: 160,  // a "40" board beyond each stop (from the station centre): far enough that a train pulling
                            // away from standstill has reached ~40 km/h by the time "too slow" starts to apply
  minSegmentMetres: 300,    // no stretch shorter than the braking approach (= stepMetres), so the HUD's ramps never overlap
  curveWindowMetres: 30,    // curvature is measured over +/- this distance
  // [radius in metres below which the limit applies, limit km/h]; anything gentler is unrestricted
  curveLimits: [[90, 40], [150, 60], [260, 80], [450, 100]],
  firstSignDist: 0.1,       // % along the route for the opening sign (forward)
  lastSignDist: 99.9        // % along the route for the opening sign (reverse)
};

const wrapAngle = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

export function generateSpeedSigns(input) {
  const { routeLength, getTangent, stations = [], tunnels = [] } = input;
  const cfg = { ...DEFAULTS, ...(input.options || {}) };
  const ds = cfg.sampleMetres;
  const L = routeLength;
  const n = Math.floor(L / ds) + 1;
  const sAt = (i) => Math.min(i * ds, L);

  // ---------- 1. base cap: the most each point of track allows, ignoring distance ----------
  const cap = new Array(n).fill(cfg.maxKmh);
  const curveCap = new Array(n).fill(cfg.maxKmh);
  const forced = new Array(n).fill(false); // inside a station / tunnel zone

  // Tight curves: radius from the change of heading over a short window
  const W = cfg.curveWindowMetres;
  const heading = (s) => {
    const t = getTangent(Math.min(L, Math.max(0, s)));
    return Math.atan2(t.x, t.z);
  };
  for (let i = 0; i < n; i++) {
    const s = sAt(i);
    const s0 = Math.max(0, s - W);
    const s1 = Math.min(L, s + W);
    const span = s1 - s0;
    if (span < W) continue;
    const dpsi = Math.abs(wrapAngle(heading(s1) - heading(s0)));
    if (dpsi < 1e-4) continue;
    const radius = span / dpsi;
    for (const [limitRadius, kmh] of cfg.curveLimits) {
      if (radius < limitRadius) {
        curveCap[i] = kmh;
        break;
      }
    }
    cap[i] = Math.min(cap[i], curveCap[i]);
  }

  // Stations and tunnels: slow zones
  const zones = [];
  for (const st of stations) {
    const c = st.t * L;
    zones.push([c - cfg.stationZoneMetres, c + cfg.stationZoneMetres]);
  }
  zones.push([0, cfg.startZoneMetres]);
  zones.push([END_OF_LINE.dist / 100 * L - cfg.stationZoneMetres, END_OF_LINE.dist / 100 * L + cfg.stationZoneMetres]);
  for (const tn of tunnels) {
    const a = Math.min(tn.tStart, tn.tEnd) * L;
    const b = Math.max(tn.tStart, tn.tEnd) * L;
    // pad so the zone is never shorter than a minimum stretch
    const pad = Math.max(cfg.tunnelPadMetres, (cfg.minSegmentMetres - (b - a)) / 2);
    zones.push([a - pad, b + pad]);
  }
  for (let i = 0; i < n; i++) {
    const s = sAt(i);
    for (const [a, b] of zones) {
      if (s >= a && s <= b) {
        cap[i] = Math.min(cap[i], cfg.minKmh);
        forced[i] = true;
      }
    }
  }

  // ---------- 2. work back from the slow points: the limit rises by one step per stepMetres ----------
  const gain = (cfg.stepKmh / cfg.stepMetres) * ds; // km/h gained per sample
  const ramp = cap.slice();
  for (let i = 1; i < n; i++) ramp[i] = Math.min(ramp[i], ramp[i - 1] + gain);
  for (let i = n - 2; i >= 0; i--) ramp[i] = Math.min(ramp[i], ramp[i + 1] + gain);

  const q = ramp.map((r) => {
    const stepped = cfg.stepKmh * Math.floor(r / cfg.stepKmh + 1e-9);
    return Math.min(cfg.maxKmh, Math.max(cfg.minKmh, stepped));
  });

  // ---------- 3. group into stretches, absorbing any that are too short to be worth a sign ----------
  let segs = [];
  for (let i = 0; i < n; i++) {
    const last = segs[segs.length - 1];
    if (last && last.v === q[i]) {
      last.end = i + 1;
      last.forced = last.forced || forced[i];
    } else {
      segs.push({ start: i, end: i + 1, v: q[i], forced: forced[i] });
    }
  }
  const minSamples = Math.ceil(cfg.minSegmentMetres / ds);
  const mergeEqualNeighbours = () => {
    const out = [];
    for (const sg of segs) {
      const last = out[out.length - 1];
      if (last && last.v === sg.v) {
        last.end = sg.end;
        last.forced = last.forced || sg.forced;
      } else out.push({ ...sg });
    }
    segs = out;
  };
  for (let guard = 0; guard < 5000; guard++) {
    let idx = -1;
    let shortest = Infinity;
    segs.forEach((sg, i) => {
      const len = sg.end - sg.start;
      if (!sg.forced && len < minSamples && len < shortest) {
        shortest = len;
        idx = i;
      }
    });
    if (idx < 0) break;
    const left = segs[idx - 1];
    const right = segs[idx + 1];
    const sg = segs[idx];
    if (!left && !right) break;
    if (!left) sg.v = right.v;
    else if (!right) sg.v = left.v;
    else {
      const spike = sg.v > left.v && sg.v > right.v;
      sg.v = spike ? Math.max(left.v, right.v) : Math.min(left.v, right.v);
    }
    mergeEqualNeighbours();
  }

  // ---------- 4. turn the stretches into signs ----------
  const pct = (metres) => Math.round((metres / L) * 100 * 1000) / 1000;
  const signs = [];

  // Forward: the board at the start of each stretch shows that stretch's limit
  signs.push({ dist: cfg.firstSignDist, speed: segs[0].v, direction: 1 });
  for (let k = 1; k < segs.length; k++) {
    signs.push({ dist: pct(segs[k].start * ds), speed: segs[k].v, direction: 1 });
  }
  // Reverse: a driver heading back meets each boundary from the other side, so the
  // board shows the limit of the stretch BEHIND it (the one they are about to enter)
  signs.push({ dist: cfg.lastSignDist, speed: segs[segs.length - 1].v, direction: -1 });
  for (let k = 1; k < segs.length; k++) {
    signs.push({ dist: pct(segs[k].start * ds), speed: segs[k - 1].v, direction: -1 });
  }

  // Stops, plus an explicit 40 just beyond each stop signal in either direction
  for (const st of stations) {
    const c = st.t * L;
    signs.push({
      dist: Math.round(st.t * 100 * 1000) / 1000,
      speed: 0,
      station: st.name,
      ...(STOP_DETAILS[st.name] || {})
    });
    signs.push({ dist: pct(c + cfg.postStopSignMetres), speed: cfg.minKmh, direction: 1 });
    signs.push({ dist: pct(c - cfg.postStopSignMetres), speed: cfg.minKmh, direction: -1 });
  }
  signs.push({ dist: END_OF_LINE.dist, speed: 0, station: END_OF_LINE.station, passengers: false, dwell: END_OF_LINE.dwell });

  signs.sort((a, b) => a.dist - b.dist || (a.direction ?? 0) - (b.direction ?? 0));

  // ---------- diagnostics ----------
  const profile = segs.map((sg) => ({ from: sg.start * ds, to: Math.min(L, sg.end * ds), kmh: sg.v }));
  let excessMetres = 0;
  let maxExcess = 0;
  const kmhOf = new Array(n);
  segs.forEach((sg) => { for (let i = sg.start; i < sg.end; i++) kmhOf[i] = sg.v; });
  for (let i = 0; i < n; i++) {
    const over = kmhOf[i] - cap[i];
    if (over > 0) {
      excessMetres += ds;
      maxExcess = Math.max(maxExcess, over);
    }
  }
  const share = {};
  for (let i = 0; i < n; i++) share[kmhOf[i]] = (share[kmhOf[i]] || 0) + 1 / n;

  return {
    signs,
    profile,
    // Pass to createRouteSigns({ options: { advisory: plan.advisory } }): the HUD's braking
    // approach equals the step length, so the ramps for consecutive limits never overlap.
    advisory: { approachMetres: cfg.stepMetres },
    stats: {
      boundaries: segs.length - 1,
      share,                 // fraction of the route at each limit
      overCapMetres: excessMetres,   // metres where a short slow spot was smoothed over
      maxOverCapKmh: maxExcess
    }
  };
}
