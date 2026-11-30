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
//     trainCurve
//   });
//
// In the animation loop:
//   routeSigns?.update(progress, direction);
//
// All distances are metres and all speed limits are km/h.

// Add speed signs here using the HUD percentage (`dist`, e.g. 1.6 = 1.6%).
const MANUAL_SIGNS = [
  { dist: 0.1, speed: 20 },
  { dist: 0.5, speed: 30 },
  { dist: 1.2, speed: 40 },
  { dist: 1.5, speed: 60 },
  { dist: 2.1, speed: 40 },
  { dist: 2.8, speed: 20 },
  { dist: 3.5, speed: 0 },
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
  { dist: 10.3, speed: 0 },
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
  { dist: 60.5, speed: 0 },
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
  { dist: 99.5, speed: 0 }
];

export function createRouteSigns({
  THREE,
  scene,
  trainCurve,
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
  const ADVISORY = {
    tolerance: 0.10,        // +/-10% before a warning shows
    minToleranceKmh: 3,     // ...but never tighter than 3 km/h (matters for 20/40 zones)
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

  function clampDistance(distance) {
    return THREE.MathUtils.clamp(distance, 0, routeLength);
  }

  function tAtDistance(distance) {
    return clampDistance(distance) / routeLength;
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

    signGroup.position.set(position.x, point.y, position.z);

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

  // ---------------------------------------------------------------
  // Manual speed signs using HUD percentage (`dist`, e.g. 1.6 = 1.6%)
  // ---------------------------------------------------------------

  const sortedManualSigns = [...manualSigns]
    .filter(s => Number.isFinite(s.dist) && Number.isFinite(s.speed))
    .sort((a, b) => a.dist - b.dist);

  sortedManualSigns.forEach((entry, index) => {
    const distance = clampDistance((entry.dist / 100) * routeLength);
    const nextEntry = sortedManualSigns[index + 1];
    const nextDistance = nextEntry
      ? clampDistance((nextEntry.dist / 100) * routeLength)
      : routeLength;

    const isClear = entry.speed >= CONFIG.defaultSpeedKmh;
    const dirs =
      entry.direction === 'both' || entry.direction === undefined
        ? [1, -1]
        : [entry.direction >= 0 ? 1 : -1];

    for (const dir of dirs) {
      addOneSign({
        distance,
        direction: dir,
        value: entry.speed,
        isClear,
        label: entry.label || (isClear ? 'Line speed' : `Speed ${entry.speed} km/h`)
      });
    }

    if (!isClear && nextDistance > distance) {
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

  const limitList = sortedManualSigns.map(e => ({
    distance: clampDistance((e.dist / 100) * routeLength),
    speed: e.speed
  }));

  function getSpeedStatus(currentT, direction = 1, speedKmh = 0) {
    const dir = direction >= 0 ? 1 : -1;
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

    // Approaching the next sign: allow the driver to start changing speed early
    if (next && distNext < o.approachMetres) {
      const f = THREE.MathUtils.clamp(distNext / o.approachMetres, 0, 1);
      if (next.speed < limit) {
        // Lower limit ahead: allowed speed ramps down to it, and "too slow" relaxes
        maxRef = next.speed + (limit - next.speed) * f;
        minRef = Math.min(minRef, maxRef);
        approaching = next.speed <= 0 ? 'stop' : 'down';
      } else if (next.speed > limit) {
        // Higher limit ahead: allowed to begin accelerating early
        maxRef = limit + (next.speed - limit) * (1 - f);
        approaching = 'up';
      }
    }

    // Just passed a higher limit: give time to accelerate before "too slow"
    if (!prevIsStop && prevPrev && prevPrev.speed > 0 &&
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

    return {
      state,
      limitKmh: limit,
      maxKmh: upper,
      minKmh: Math.max(0, lower),
      nextLimitKmh: next ? next.speed : null,
      distanceToNextMetres: next ? distNext : null,
      approaching
    };
  }

  // ---------------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------------

  function dispose() {
    scene.remove(group);

    group.traverse(object => {
      if (!object.isMesh) return;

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

    sharedMaterials.post.dispose();
    sharedMaterials.postFoot.dispose();

    signRecords.length = 0;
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
    dispose,
    routeLength
  };
}
