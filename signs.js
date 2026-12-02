// signs.js
// Trackside speed signs for the Bernina Switchbacks simulator,
// placed directly from MANUAL_SIGNS using HUD route percentage (`dist`).
//
// Usage in the main simulator:
//   import { createRouteSigns } from './signs.js';
//
// After buildTrackFromGeoJSON() has created trainCurve:
//   routeSigns?.dispose();
//   routeSigns = createRouteSigns({
//     THREE,
//     scene,
//     trainCurve,
//     stations,           // [{ name, t, platformLength }] so stop signals sit at the platform ends
//     manualSigns         // optional: e.g. generateSpeedSigns(...).signs from speed-plan.js
//   });
//
// In the animation loop:
//   routeSigns?.update(progress, direction);
//
// All distances are metres and all speed limits are km/h.

// FALLBACK ONLY. The simulator normally generates its signs from the route itself (see
// speed-plan.js) and passes them in as `manualSigns`; this hand-typed array is used only if
// that is not supplied. Entries may also carry `direction: 1 | -1` (omit for both directions).
//
// Add speed signs here using the HUD percentage (`dist`, e.g. 1.6 = 1.6%).
// Entries with speed 0 become signals. Add a `station` name to label the stop on the HUD,
// Optional per-stop fields: station (name), dwell (seconds), alight [minFraction, maxFraction],
// board [minPeople, maxPeople], terminusDir (1 or -1: everyone alights when arriving in that
// direction, nobody boards), passengers: false (signal stop with no boarding).
const MANUAL_SIGNS = [
  { dist: 0.1, speed: 20 },
  { dist: 0.5, speed: 30 },
  { dist: 1.2, speed: 40 },
  { dist: 1.5, speed: 60 },
  { dist: 2.1, speed: 40 },
  { dist: 2.8, speed: 20 },
  { dist: 3.5, speed: 0, station: 'POSCHIAVO', dwell: 8, alight: [0, 0], board: [30, 45], terminusDir: -1 },
  { dist: 3.7, speed: 20 },
  { dist: 4.5, speed: 40 },
  { dist: 5, speed: 60 },
  { dist: 5.8, speed: 20 },
  { dist: 6.4, speed: 40 },
  { dist: 7.0, speed: 60 },
  { dist: 7.7, speed: 80 },
  { dist: 8.7, speed: 100 },
  { dist: 9.1, speed: 80 },
  { dist: 9.5, speed: 60 },
  { dist: 9.8, speed: 40 },
  { dist: 10.1, speed: 20 },
  { dist: 10.3, speed: 0, station: 'PRIVILASCO', dwell: 5, alight: [0.1, 0.2], board: [2, 8] },
  { dist: 10.8, speed: 40 },
  { dist: 11.5, speed: 60 },
  { dist: 12.5, speed: 80 },
  { dist: 13.5, speed: 100 },
  { dist: 14.8, speed: 80 },
  { dist: 15.2, speed: 60 },
  { dist: 15.5, speed: 40 },
  { dist: 16, speed: 20 },
  { dist: 16.5, speed: 20 },
  { dist: 17, speed: 40 },
  { dist: 17.5, speed: 60 },
  { dist: 18, speed: 80 },
  { dist: 18.5, speed: 60 },
  { dist: 19, speed: 40 },
  { dist: 19.3, speed: 20 },
  { dist: 19.7, speed: 40 },
  { dist: 20.4, speed: 20 },
  { dist: 20.1, speed: 40 },
  { dist: 21.1, speed: 0, station: 'CADERA', dwell: 5, alight: [0.1, 0.25], board: [3, 10] },
  { dist: 21.5, speed: 20 },
  { dist: 22, speed: 40 },
  { dist: 23, speed: 60 },
  { dist: 24, speed: 80 },
  { dist: 25, speed: 100 },
  { dist: 25.4, speed: 80 },
  { dist: 25.8, speed: 60 },
  { dist: 26.2, speed: 40 },
  { dist: 26.5, speed: 20 },
  { dist: 27.2, speed: 40 },
  { dist: 28, speed: 40 },
  { dist: 28.5, speed: 20 },
  { dist: 30, speed: 40 },
  { dist: 32, speed: 60 },
  { dist: 34, speed: 80 },
  { dist: 36, speed: 100 },
  { dist: 38, speed: 120 },
  { dist: 40, speed: 100 },
  { dist: 41, speed: 80 },
  { dist: 43, speed: 60 },
  { dist: 44.5, speed: 40 },
  { dist: 45, speed: 20 },
  { dist: 46, speed: 40 },
  { dist: 46.5, speed: 60 },
  { dist: 47.7, speed: 80 },
  { dist: 49, speed: 100 },
  { dist: 50, speed: 120 },
  { dist: 54, speed: 100 },
  { dist: 55, speed: 80 },
  { dist: 55.5, speed: 60 },
  { dist: 56, speed: 40 },
  { dist: 56.5, speed: 20 },
  { dist: 57.2, speed: 40 },
  { dist: 57.8, speed: 60 },
  { dist: 58.9, speed: 40 },
  { dist: 60, speed: 20 },
  { dist: 60.5, speed: 0, station: 'CAVAGLIA', dwell: 10, alight: [0.25, 0.4], board: [4, 12], terminusDir: 1 },
  { dist: 61, speed: 40 },
  { dist: 62.2, speed: 60 },
  { dist: 63.2, speed: 80 },
  { dist: 64.2, speed: 60 },
  { dist: 65.5, speed: 40 },
  { dist: 67, speed: 20 },
  { dist: 69, speed: 40 },
  { dist: 71.4, speed: 60 },
  { dist: 73, speed: 80 },
  { dist: 74.5, speed: 60 },
  { dist: 75.5, speed: 40 },
  { dist: 75.8, speed: 20 },
  { dist: 77.2, speed: 40 },
  { dist: 78.2, speed: 60 },
  { dist: 81.4, speed: 40 },
  { dist: 82.8, speed: 20 },
  { dist: 84.5, speed: 40 },
  { dist: 85.5, speed: 60 },
  { dist: 86.5, speed: 40 },
  { dist: 87.8, speed: 20 },
  { dist: 89.1, speed: 40 },
  { dist: 90, speed: 60 },
  { dist: 90.8, speed: 40 },
  { dist: 92.8, speed: 60 },
  { dist: 94.5, speed: 80 },
  { dist: 95.6, speed: 100 },
  { dist: 96.5, speed: 80 },
  { dist: 97.5, speed: 60 },
  { dist: 98.5, speed: 40 },
  { dist: 99, speed: 20 },
  { dist: 99.5, speed: 0, station: 'END OF LINE', passengers: false, dwell: 4 }
];

export function createRouteSigns({
  THREE,
  scene,
  trainCurve,
  getGroundHeight = null,
  stations = [],
  manualSigns = MANUAL_SIGNS,
  options = {}
}) {
  if (!THREE || !scene || !trainCurve) {
    throw new Error('createRouteSigns requires THREE, scene and trainCurve.');
  }

  const CONFIG = {
    defaultSpeedKmh: 120,
    sideOffset: 4.6,
    signCentreHeight: 2.45,
    postHeight: 3.35,
    visibilityAheadMetres: 1250,
    visibilityBehindMetres: 45,
    ...options
  };

  // Speed-advisory tuning (used by getSpeedStatus)
  // Signal / station-stop tuning (speed 0 entries become signals)
  const SIGNALS = {
    dwellSeconds: 7,          // how long you must stand at the red before it clears
    stopWindowMetres: 80,     // must be stopped within this distance BEFORE the signal
    stopSpeedKmh: 1.5,        // below this counts as "stopped"
    resetMetres: 60,          // signal returns to red once you're this far past it
    hudRangeMetres: 800,      // signal shows on the HUD within this range
    startingPassengers: 0,
    passengerCapacity: 160,
    ...(options.signals || {})
  };

  const ADVISORY = {
    tolerance: 0.10,        // +/-10% before a warning shows
    minToleranceKmh: 3,     // ...but never tighter than 3 km/h (matters for the 40 km/h zones)
    approachMetres: 350,    // start braking / accelerating this far before the next sign
    accelGraceMetres: 250,  // after passing a HIGHER limit, "too slow" ramps in over this distance
    ...(options.advisory || {})
  };

  const routeLength = trainCurve.getLength();
  if (!Number.isFinite(routeLength) || routeLength < 10) {
    throw new Error('The route curve is too short to place signs.');
  }

  const group = new THREE.Group();
  group.name = 'ManualRouteSigns';
  scene.add(group);

  const signRecords = [];
  const speedZones = [];

  const sharedMaterials = {
    post: new THREE.MeshStandardMaterial({
      color: 0x555b60,
      roughness: 0.82,
      metalness: 0.25
    }),
    postFoot: new THREE.MeshStandardMaterial({
      color: 0x343a40,
      roughness: 0.9
    })
  };

  const postGeometry = new THREE.CylinderGeometry(
    0.055, 0.075, CONFIG.postHeight, 8
  );

  const footGeometry = new THREE.BoxGeometry(0.34, 0.12, 0.34);
  const boardGeometry = new THREE.CircleGeometry(0.66, 40);

  // Signal assets
  const SIGNAL_POST_H = 3.7;
  const signalPostGeometry = new THREE.CylinderGeometry(0.07, 0.09, SIGNAL_POST_H, 8);
  const signalHousingGeometry = new THREE.BoxGeometry(0.55, 1.25, 0.32);
  const signalLampGeometry = new THREE.SphereGeometry(0.17, 16, 12);
  const signalHousingMaterial = new THREE.MeshStandardMaterial({
    color: 0x0d1013, roughness: 0.6, metalness: 0.3
  });

  const signalGlowTexture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  const signalRecords = [];
  let onboard = SIGNALS.startingPassengers;
  let lastStop = null;   // { alighted, boarded, until }
  let sigClock = 0;
  let spadUntil = 0;

  // Put posts on the actual terrain (falls back to just below the rail level)
  function groundAt(x, z, railY) {
    return typeof getGroundHeight === 'function'
      ? getGroundHeight(x, z) - 0.03
      : railY - 0.3;
  }

  function clampDistance(distance) {
    return THREE.MathUtils.clamp(distance, 0, routeLength);
  }

  function tAtDistance(distance) {
    return clampDistance(distance) / routeLength;
  }

  // Stations supplied by the simulator: centre (t along the curve) and platform length.
  // A stop entry with a matching `station` name has its signal placed relative to the
  // platform; anything else falls back to its HUD percentage (`dist`).
  const stationsByName = new Map(
    stations.map((s) => [String(s.name).toUpperCase(), s])
  );
  const SIGNAL_PLATFORM_MARGIN = options.signalPlatformMargin ?? 3; // metres beyond the platform end

  // Where a stop's signal stands for one direction of travel: just past the FAR end of
  // the platform as the train approaches (so the cab stops alongside the platform).
  function stopSignalDistance(entry, dir) {
    const st = entry.station
      ? stationsByName.get(String(entry.station).toUpperCase())
      : null;
    if (!st || !Number.isFinite(st.t)) {
      return clampDistance((entry.dist / 100) * routeLength);
    }
    const halfPlatform = (st.platformLength ?? 0) / 2;
    return clampDistance(st.t * routeLength + dir * (halfPlatform + SIGNAL_PLATFORM_MARGIN));
  }

  function pointAtDistance(distance) {
    return trainCurve.getPointAt(tAtDistance(distance));
  }

  function tangentAtDistance(distance) {
    const t = tAtDistance(distance);
    return trainCurve.getTangentAt(t).normalize();
  }

  function makeSpeedTexture(value, isClear = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;

    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(128, 128, 116, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 17;
    ctx.strokeStyle = '#d71920';
    ctx.stroke();

    ctx.fillStyle = '#101820';
    ctx.font = 'bold 100px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(value), 128, 132);

    if (isClear) {
      ctx.font = 'bold 24px Arial, sans-serif';
      ctx.fillText('END', 128, 207);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    return texture;
  }

  function addOneSign({
    distance,
    direction,
    value,
    isClear = false,
    label = ''
  }) {
    if (distance < 2 || distance > routeLength - 2) return;

    const t = tAtDistance(distance);
    const point = pointAtDistance(distance);
    const tangent = tangentAtDistance(distance);

    const forwardSign = direction >= 0 ? 1 : -1;

    const right = new THREE.Vector3(
      tangent.z,
      0,
      -tangent.x
    )
      .normalize()
      .multiplyScalar(forwardSign);

    const signGroup = new THREE.Group();
    signGroup.name = `speed-sign-${Math.round(distance)}-${direction}`;

    const position = point.clone().addScaledVector(
      right,
      CONFIG.sideOffset
    );

    signGroup.position.set(position.x, groundAt(position.x, position.z, point.y), position.z);

    // A circle's front normal is +Z. Face it towards an approaching train.
    const facing = tangent.clone().multiplyScalar(-forwardSign);
    signGroup.rotation.y = Math.atan2(facing.x, facing.z);

    const post = new THREE.Mesh(
      postGeometry,
      sharedMaterials.post
    );
    post.position.set(0, CONFIG.postHeight / 2, 0);
    post.castShadow = true;
    post.receiveShadow = true;

    const foot = new THREE.Mesh(
      footGeometry,
      sharedMaterials.postFoot
    );
    foot.position.set(0, 0.06, 0);
    foot.castShadow = true;

    const texture = makeSpeedTexture(value, isClear);

    const boardMaterial = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.72,
      metalness: 0,
      side: THREE.DoubleSide
    });

    const board = new THREE.Mesh(
      boardGeometry,
      boardMaterial
    );
    board.position.set(0, CONFIG.signCentreHeight, 0.075);
    board.castShadow = true;
    board.receiveShadow = true;

    signGroup.add(post, foot, board);
    group.add(signGroup);

    const record = {
      mesh: signGroup,
      t,
      distance,
      direction: forwardSign,
      value,
      isClear,
      label
    };

    signRecords.push(record);
    return record;
  }

  function setSignalState(sg, state) {
    sg.state = state;
    const red = state === 'red';
    sg.redMat.emissiveIntensity = red ? 2.4 : 0.03;
    sg.greenMat.emissiveIntensity = red ? 0.03 : 2.4;
    sg.redGlow.material.opacity = red ? 0.95 : 0;
    sg.greenGlow.material.opacity = red ? 0 : 0.95;
  }

  function addOneSignal({ distance, direction, label = 'Signal', stop = {} }) {
    if (distance < 2 || distance > routeLength - 2) return;

    const point = pointAtDistance(distance);
    const tangent = tangentAtDistance(distance);
    const forwardSign = direction >= 0 ? 1 : -1;

    const right = new THREE.Vector3(tangent.z, 0, -tangent.x)
      .normalize()
      .multiplyScalar(forwardSign);

    const g = new THREE.Group();
    g.name = `signal-${Math.round(distance)}-${direction}`;

    const position = point.clone().addScaledVector(right, 3.9);
    g.position.set(position.x, groundAt(position.x, position.z, point.y), position.z);

    const facing = tangent.clone().multiplyScalar(-forwardSign);
    g.rotation.y = Math.atan2(facing.x, facing.z);

    const post = new THREE.Mesh(signalPostGeometry, sharedMaterials.post);
    post.position.set(0, SIGNAL_POST_H / 2, 0);
    post.castShadow = true;

    const foot = new THREE.Mesh(footGeometry, sharedMaterials.postFoot);
    foot.position.set(0, 0.06, 0);

    const housingY = SIGNAL_POST_H - 0.1;
    const housing = new THREE.Mesh(signalHousingGeometry, signalHousingMaterial);
    housing.position.set(0, housingY, 0.05);
    housing.castShadow = true;

    const redMat = new THREE.MeshStandardMaterial({
      color: 0x330404, emissive: 0xff2a1a, emissiveIntensity: 2.4, roughness: 0.4
    });
    const greenMat = new THREE.MeshStandardMaterial({
      color: 0x04260f, emissive: 0x22ff66, emissiveIntensity: 0.03, roughness: 0.4
    });

    const redLamp = new THREE.Mesh(signalLampGeometry, redMat);
    redLamp.position.set(0, housingY + 0.32, 0.2);
    const greenLamp = new THREE.Mesh(signalLampGeometry, greenMat);
    greenLamp.position.set(0, housingY - 0.32, 0.2);

    const makeGlow = (colour, y) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: signalGlowTexture,
        color: colour,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      }));
      sprite.scale.set(2.4, 2.4, 1);
      sprite.position.set(0, y, 0.35);
      return sprite;
    };
    const redGlow = makeGlow(0xff3322, housingY + 0.32);
    const greenGlow = makeGlow(0x33ff77, housingY - 0.32);

    g.add(post, foot, housing, redLamp, greenLamp, redGlow, greenGlow);
    group.add(g);

    const record = {
      mesh: g,
      t: tAtDistance(distance),
      distance,
      direction: forwardSign,
      value: 0,
      isSignal: true,
      label,
      station: stop.station || null,
      stop,
      dwell: stop.dwell ?? SIGNALS.dwellSeconds,
      state: 'red',
      dwellT: 0,
      plan: null,
      prevAhead: undefined,
      redMat, greenMat, redGlow, greenGlow
    };
    setSignalState(record, 'red');

    signRecords.push(record);
    signalRecords.push(record);
    return record;
  }

  // ---------------------------------------------------------------
  // Manual speed signs using HUD percentage (`dist`, e.g. 1.6 = 1.6%)
  // ---------------------------------------------------------------

  const sortedManualSigns = [...manualSigns]
    .filter(s => Number.isFinite(s.dist) && Number.isFinite(s.speed))
    .sort((a, b) => a.dist - b.dist);

  const forwardEntries = sortedManualSigns.filter(
    (e) => e.direction === undefined || e.direction === 'both' || e.direction >= 0
  );
  sortedManualSigns.forEach((entry, index) => {
    const distance = clampDistance((entry.dist / 100) * routeLength);
    const nextEntry = forwardEntries[forwardEntries.indexOf(entry) + 1];
    const nextDistance = nextEntry
      ? clampDistance((nextEntry.dist / 100) * routeLength)
      : routeLength;

    const isClear = entry.speed >= CONFIG.defaultSpeedKmh;
    const dirs =
      entry.direction === 'both' || entry.direction === undefined
        ? [1, -1]
        : [entry.direction >= 0 ? 1 : -1];

    const isStop = entry.speed <= 0;

    for (const dir of dirs) {
      if (isStop) {
        // 0 km/h entries become red/green signals instead of speed boards
        addOneSignal({
          distance: stopSignalDistance(entry, dir),
          direction: dir,
          label: entry.label || 'Signal',
          stop: entry
        });
      } else {
        addOneSign({
          distance,
          direction: dir,
          value: entry.speed,
          isClear,
          label: entry.label || (isClear ? 'Line speed' : `Speed ${entry.speed} km/h`)
        });
      }
    }

    // speedZones describe the forward direction only
    if (!isClear && !isStop && nextDistance > distance && forwardEntries.includes(entry)) {
      speedZones.push({
        start: distance,
        end: nextDistance,
        speed: entry.speed,
        label: entry.label || `Speed ${entry.speed} km/h`
      });
    }
  });

  signRecords.sort(
    (a, b) =>
      a.distance - b.distance ||
      a.direction - b.direction
  );

  // ---------------------------------------------------------------
  // Visibility and speed-limit lookup
  // ---------------------------------------------------------------

  function update(currentT, direction = 1) {
    const dir = direction >= 0 ? 1 : -1;

    const currentDistance =
      THREE.MathUtils.clamp(currentT, 0, 1) *
      routeLength;

    for (const sign of signRecords) {
      if (sign.direction !== dir) {
        sign.mesh.visible = false;
        continue;
      }

      const ahead =
        (sign.distance - currentDistance) * dir;

      sign.mesh.visible =
        ahead >= -CONFIG.visibilityBehindMetres &&
        ahead <= CONFIG.visibilityAheadMetres;
    }
  }

  function getSpeedLimitAt(currentT) {
    const distance =
      THREE.MathUtils.clamp(currentT, 0, 1) *
      routeLength;

    let limit = CONFIG.defaultSpeedKmh;
    let label = 'Line speed';

    for (const zone of speedZones) {
      if (
        distance >= zone.start &&
        distance <= zone.end &&
        zone.speed < limit
      ) {
        limit = zone.speed;
        label = zone.label;
      }
    }

    return {
      speedKmh: limit,
      label
    };
  }

  // ---------------------------------------------------------------
  // Speed advisory (too fast / too slow) with approach allowances
  // ---------------------------------------------------------------
  // A sign applies from its position to the next sign IN THE DIRECTION OF TRAVEL.
  // A 0 km/h sign is treated as a stopping point: you must be slow when you
  // reach it, but the section after it is judged against the next sign's
  // limit and "too slow" is never reported there (you're allowed to stand).

  // Stop signals stand at a different place for each direction of travel (far end of
  // the platform as you approach), so each direction gets its own sorted list.
  // A sign may be for one direction only (`direction: 1` or `-1`); the rest are for both.
  const appliesTo = (entry, dir) =>
    entry.direction === undefined || entry.direction === 'both' ||
    (entry.direction >= 0 ? 1 : -1) === dir;
  const buildLimitList = (dir) => sortedManualSigns
    .filter(e => appliesTo(e, dir))
    .map(e => ({
      distance: e.speed <= 0
        ? stopSignalDistance(e, dir)
        : clampDistance((e.dist / 100) * routeLength),
      speed: e.speed
    }))
    .sort((a, b) => a.distance - b.distance);
  const limitLists = { 1: buildLimitList(1), [-1]: buildLimitList(-1) };

  function getSpeedStatus(currentT, direction = 1, speedKmh = 0) {
    const dir = direction >= 0 ? 1 : -1;
    const limitList = limitLists[dir];
    const d = clampDistance(currentT * routeLength);
    const o = ADVISORY;

    // idx = most recently passed sign in the direction of travel
    let idx = -1;
    if (dir === 1) {
      for (let i = 0; i < limitList.length; i++) {
        if (limitList[i].distance <= d) idx = i; else break;
      }
    } else {
      for (let i = limitList.length - 1; i >= 0; i--) {
        if (limitList[i].distance >= d) idx = i; else break;
      }
    }

    const none = {
      state: 'none', limitKmh: null, minKmh: 0, maxKmh: Infinity,
      nextLimitKmh: null, distanceToNextMetres: null, approaching: null
    };
    if (idx < 0) return none;

    const prev = limitList[idx];
    const next = limitList[idx + dir] || null;
    const prevPrev = limitList[idx - dir] || null;

    const distPrev = (d - prev.distance) * dir;
    const distNext = next ? (next.distance - d) * dir : Infinity;
    const prevIsStop = prev.speed <= 0;

    // Effective limit for this section
    const limit = prevIsStop
      ? (next ? next.speed : CONFIG.defaultSpeedKmh)
      : prev.speed;

    let maxRef = limit;
    let minRef = prevIsStop ? 0 : limit;
    let approaching = null;

    // A stop whose signal has already cleared to green is no longer a restriction
    const nextStopCleared = next && next.speed <= 0 &&
      isSignalGreen(next.distance, dir);

    // Approaching the next sign: allow the driver to start changing speed early
    if (next && !nextStopCleared && distNext < o.approachMetres) {
      const f = THREE.MathUtils.clamp(distNext / o.approachMetres, 0, 1);
      if (next.speed < limit) {
        // Lower limit ahead: the allowed maximum ramps down to it. The minimum drops
        // straight to the NEW limit for the whole braking zone. "Brake for N" must
        // never be followed by "too slow" once you are at N, however far from the sign.
        maxRef = next.speed + (limit - next.speed) * f;
        minRef = Math.min(minRef, next.speed);
        approaching = next.speed <= 0 ? 'stop' : 'down';
      } else if (next.speed > limit) {
        // Higher limit ahead: allowed to begin accelerating early
        maxRef = limit + (next.speed - limit) * (1 - f);
        approaching = 'up';
      }
    }

    // Closing on a stop: never report "too slow" (you're allowed to stand and wait)
    if (next && next.speed <= 0 && distNext < o.approachMetres + SIGNALS.stopWindowMetres) {
      minRef = 0;
    }

    // Just passed a higher limit: give time to accelerate before "too slow"
    // (Not when a lower limit or stop is already ahead: there the floor is that limit,
    // and a ramp up toward the current limit would contradict "brake for N".)
    if (!prevIsStop && prevPrev && prevPrev.speed > 0 &&
        approaching !== 'down' && approaching !== 'stop' &&
        prev.speed > prevPrev.speed && distPrev < o.accelGraceMetres) {
      const g = distPrev / o.accelGraceMetres;
      minRef = prevPrev.speed + (prev.speed - prevPrev.speed) * g;
    }

    const upper = Math.max(maxRef * (1 + o.tolerance), maxRef + o.minToleranceKmh);
    const lower = minRef > 0
      ? Math.min(minRef * (1 - o.tolerance), minRef - o.minToleranceKmh)
      : -Infinity;

    let state = 'ok';
    if (speedKmh > upper) state = 'fast';
    else if (speedKmh < lower) state = 'slow';

    // Warning text. Both messages quote real sign values (never the moving braking
    // curve) and agree with the roundel, so they cannot contradict each other.
    const overCurrentLimit = speedKmh > Math.max(limit * (1 + o.tolerance), limit + o.minToleranceKmh);
    let fastMessage = `Too fast — limit ${Math.round(limit)}`;
    if (approaching === 'stop' && !overCurrentLimit) {
      fastMessage = 'Too fast — stop at signal';
    } else if (approaching === 'down' && !overCurrentLimit) {
      fastMessage = `Too fast — brake for ${Math.round(next.speed)}`;
    } else if (approaching === 'up') {
      const target = Math.max(limit, Math.min(next.speed, Math.ceil(maxRef / 5) * 5));
      fastMessage = `Too fast — limit ${Math.round(target)}`;
    }
    // In a braking zone the floor is the upcoming limit, so that is what "too slow" refers to.
    const slowMessage = approaching === 'down'
      ? `Too slow — maintain ${Math.round(next.speed)}`
      : `Too slow — limit ${Math.round(limit)}`;

    return {
      state,
      limitKmh: limit,
      maxKmh: upper,
      minKmh: Math.max(0, lower),
      nextLimitKmh: next ? next.speed : null,
      distanceToNextMetres: next ? distNext : null,
      approaching,
      fastMessage,
      slowMessage
    };
  }

  // ---------------------------------------------------------------
  // Signals: red on approach, hold for a few seconds, then green.
  // Also drives the passenger boarding display.
  // ---------------------------------------------------------------

  function isSignalGreen(distance, dir) {
    for (const sg of signalRecords) {
      if (sg.direction === dir && Math.abs(sg.distance - distance) < 1) {
        return sg.state === 'green';
      }
    }
    return false;
  }

  const ease = x => x * x * (3 - 2 * x);
  const clamp01 = x => THREE.MathUtils.clamp(x, 0, 1);

  function randBetween(range, fallback) {
    const [a, b] = Array.isArray(range) ? range : fallback;
    return a + Math.random() * (b - a);
  }

  function makePlan(sg) {
    const start = onboard;
    const stop = sg.stop || {};

    if (stop.passengers === false) {
      return { start, alight: 0, board: 0, none: true, committed: false };
    }

    const isTerminus = stop.terminusDir !== undefined &&
      Number(stop.terminusDir) === sg.direction;
    const alight = isTerminus
      ? start
      : Math.round(start * randBetween(stop.alight, [0.25, 0.5]));
    const room = SIGNALS.passengerCapacity - (start - alight);
    const board = isTerminus
      ? 0
      : Math.max(0, Math.min(room, Math.round(randBetween(stop.board, [8, 29]))));
    return { start, alight, board, none: false, committed: false };
  }

  function planAt(plan, p) {
    const a = ease(clamp01((p - 0.1) / 0.35));
    const b = ease(clamp01((p - 0.3) / 0.5));
    return {
      count: Math.round(plan.start - plan.alight * a + plan.board * b),
      alighted: Math.round(plan.alight * a),
      boarded: Math.round(plan.board * b)
    };
  }

  function resetSignal(sg) {
    if (sg.plan && !sg.plan.committed) {
      // Left before the doors finished: keep whatever had happened so far
      const q = planAt(sg.plan, clamp01(sg.dwellT / sg.dwell));
      onboard = q.count;
    }
    sg.plan = null;
    sg.dwellT = 0;
    if (sg.state !== 'red') setSignalState(sg, 'red');
  }

  function updateSignals(currentT, direction = 1, speedKmh = 0, dt = 0) {
    const dir = direction >= 0 ? 1 : -1;
    const d = clampDistance(currentT * routeLength);
    sigClock += dt;

    let nearest = null;
    let nearestAhead = Infinity;

    for (const sg of signalRecords) {
      if (sg.direction !== dir) continue;
      const ahead = (sg.distance - d) * dir;

      // Crossing a red signal
      if (sg.prevAhead !== undefined && sg.prevAhead >= 0 && ahead < 0 &&
          sg.state === 'red' && speedKmh > 5) {
        spadUntil = sigClock + 5;
      }
      sg.prevAhead = ahead;

      if (ahead < -SIGNALS.resetMetres && (sg.state !== 'red' || sg.plan)) {
        resetSignal(sg);
      }
      if (ahead >= 0 && ahead < nearestAhead) {
        nearest = sg;
        nearestAhead = ahead;
      }
    }

    let phase = 'idle';
    let alighted = 0;
    let boarded = 0;
    let shown = onboard;
    let dwelling = false;

    if (nearest && nearestAhead <= SIGNALS.stopWindowMetres) {
      const stopped = speedKmh < SIGNALS.stopSpeedKmh;

      if (nearest.state === 'red' && stopped) {
        if (!nearest.plan) nearest.plan = makePlan(nearest);
        nearest.dwellT += dt;
        dwelling = true;

        if (nearest.dwellT >= nearest.dwell) {
          const q = planAt(nearest.plan, 1);
          onboard = q.count;
          nearest.plan.committed = true;
          lastStop = { alighted: q.alighted, boarded: q.boarded, until: sigClock + 12 };
          setSignalState(nearest, 'green');
        }
      }

      if (nearest.plan) {
        const p = clamp01(nearest.dwellT / nearest.dwell);
        const q = planAt(nearest.plan, p);
        shown = nearest.plan.committed ? onboard : q.count;
        alighted = q.alighted;
        boarded = q.boarded;
        if (nearest.plan.committed) phase = 'ready';
        else if (nearest.plan.none) phase = 'holding';
        else if (p < 0.1) phase = 'doors-open';
        else if (p < 0.85) phase = 'exchange';
        else phase = 'closing';
      }
    }

    if (phase === 'idle' && lastStop && sigClock < lastStop.until) {
      alighted = lastStop.alighted;
      boarded = lastStop.boarded;
    }

    return {
      signal: nearest ? {
        distance: nearestAhead,
        state: nearest.state,
        station: nearest.station,
        dwelling,
        holdRemaining: Math.max(0, nearest.dwell - nearest.dwellT)
      } : null,
      spad: sigClock < spadUntil,
      stopWindow: SIGNALS.stopWindowMetres,
      hudRange: SIGNALS.hudRangeMetres,
      passengers: {
        onboard: shown,
        capacity: SIGNALS.passengerCapacity,
        phase,
        alighted,
        boarded
      }
    };
  }

  // ---------------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------------

  function dispose() {
    scene.remove(group);

    group.traverse(object => {
      if (!object.isMesh && !object.isSprite) return;

      if (Array.isArray(object.material)) {
        object.material.forEach(material => {
          material.map?.dispose();
          material.dispose();
        });
      } else {
        object.material?.map?.dispose();
        object.material?.dispose();
      }
    });

    postGeometry.dispose();
    footGeometry.dispose();
    boardGeometry.dispose();
    signalPostGeometry.dispose();
    signalHousingGeometry.dispose();
    signalLampGeometry.dispose();
    signalHousingMaterial.dispose();
    signalGlowTexture.dispose();

    sharedMaterials.post.dispose();
    sharedMaterials.postFoot.dispose();

    signRecords.length = 0;
    signalRecords.length = 0;
    speedZones.length = 0;
  }

  update(0, 1);

  return {
    group,
    signs: signRecords,
    speedZones,
    update,
    getSpeedLimitAt,
    getSpeedStatus,
    updateSignals,
    dispose,
    routeLength
  };
}
