// signs.js
// Procedural trackside signs for the Bernina Switchbacks simulator.
//
// Usage in the main simulator:
//   import { createRouteSigns } from './signs.js';
//
// After buildTrackFromGeoJSON() has created trainCurve, stationStops, and tunnels:
//   routeSigns?.dispose();
//   routeSigns = createRouteSigns({
//     THREE,
//     scene,
//     trainCurve,
//     stationStops,
//     routeEvents: ROUTE_EVENTS,
//     tunnels: TUNNELS
//   });
//
// In the animation loop:
//   routeSigns?.update(progress, direction);
//
// All distances are metres and all speed limits are km/h.

// Add manual speed signs here using the HUD percentage (`dist`, e.g. 1.6 = 1.6%).
const MANUAL_SIGNS = [
  { dist: 1.6, speed: 20 },
  { dist: 2.0, speed: 30 },
  { dist: 3.5, speed: 60 },
  { dist: 5.2, speed: 80 }
];

export function createRouteSigns({
  THREE,
  scene,
  trainCurve,
  stationStops = [],
  routeEvents = [],
  tunnels = [],
  manualSigns = MANUAL_SIGNS,
  options = {}
}) {
  if (!THREE || !scene || !trainCurve) {
    throw new Error('createRouteSigns requires THREE, scene and trainCurve.');
  }

  const CONFIG = {
    defaultSpeedKmh: 120,

    // Event zones: restriction begins this far before an event
    // and continues this far beyond it.
    eventApproachMetres: 260,
    eventClearanceMetres: 160,
    eventSpeedKmh: 30,

    // Tunnel zones: restriction begins before the portal and clears after exit.
    tunnelApproachMetres: 240,
    tunnelClearanceMetres: 120,
    tunnelSpeedKmh: 50,

    // Steep grade & tight bend advance warning buffers (metres before entry / after exit).
    terrainApproachMetres: 220,
    terrainClearanceMetres: 100,

    // Station countdown boards, measured from the station stop point.
    stationCountdowns: [
      { distance: 1000, speed: 80 },
      { distance: 600, speed: 60 },
      { distance: 300, speed: 40 },
      { distance: 100, speed: 30 }
    ],

    // Route-analysis sampling and smoothing.
    terrainSampleMetres: 20,
    gradeLookAheadMetres: 45,
    curveLookAheadMetres: 35,
    minimumTerrainZoneMetres: 60,
    mergeGapMetres: 65,

    // Illustrative game restrictions (gameplay values).
    gradeLimits: [
      { grade: 9.0, speed: 30 },
      { grade: 6.5, speed: 50 },
      { grade: 4.5, speed: 70 }
    ],
    curveLimits: [
      { radius: 90, speed: 30 },
      { radius: 150, speed: 50 },
      { radius: 250, speed: 70 }
    ],

    // Physical placement.
    sideOffset: 4.6,
    signCentreHeight: 2.45,
    postHeight: 3.35,
    visibilityAheadMetres: 1250,
    visibilityBehindMetres: 45,

    ...options
  };

  const routeLength = trainCurve.getLength();
  if (!Number.isFinite(routeLength) || routeLength < 10) {
    throw new Error('The route curve is too short to place signs.');
  }

  const group = new THREE.Group();
  group.name = 'ProceduralRouteSigns';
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

  // Normalizes normalized [0..1] progress or raw metre values into route metres.
  function toMetres(val) {
    if (!Number.isFinite(val)) return NaN;
    return val <= 1.0001 ? val * routeLength : val;
  }

  function makeTexture(kind, value, reason = '') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;

    const ctx = canvas.getContext('2d');

    if (kind === 'speed') {
      // European-style circular speed board.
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

      if (reason === 'clear') {
        ctx.font = 'bold 24px Arial, sans-serif';
        ctx.fillText('END', 128, 207);
      }
    } else {
      // Rectangular station countdown board.
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(8, 8, 240, 240);

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 12;
      ctx.strokeRect(8, 8, 240, 240);

      ctx.fillStyle = '#111827';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = 'bold 34px Arial, sans-serif';
      ctx.fillText('STATION', 128, 65);

      ctx.font = 'bold 112px Arial, sans-serif';
      ctx.fillText(String(value), 128, 160);

      ctx.font = 'bold 25px Arial, sans-serif';
      ctx.fillText('km/h', 128, 218);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    return texture;
  }

  function addOneSign({
    distance,
    direction,
    kind,
    value,
    reason = '',
    label = ''
  }) {
    if (distance < 2 || distance > routeLength - 2) return;

    const t = tAtDistance(distance);
    const point = pointAtDistance(distance);
    const tangent = tangentAtDistance(distance);

    // Horizontal right-hand vector relative to the direction of travel.
    const forwardSign = direction >= 0 ? 1 : -1;

    const right = new THREE.Vector3(
      tangent.z,
      0,
      -tangent.x
    )
      .normalize()
      .multiplyScalar(forwardSign);

    const signGroup = new THREE.Group();
    signGroup.name = `${kind}-sign-${Math.round(distance)}-${direction}`;

    const position = point.clone().addScaledVector(
      right,
      CONFIG.sideOffset
    );

    signGroup.position.set(position.x, point.y, position.z);

    // A plane's front normal is +Z. Face it towards an approaching train.
    const facing = tangent.clone().multiplyScalar(-forwardSign);
    signGroup.rotation.y = Math.atan2(facing.x, facing.z);

    const post = new THREE.Mesh(
      postGeometry,
      sharedMaterials.post
    );
    post.userData.sharedGeometry = true;
    post.position.set(0, CONFIG.postHeight / 2, 0);
    post.castShadow = true;
    post.receiveShadow = true;

    const foot = new THREE.Mesh(
      footGeometry,
      sharedMaterials.postFoot
    );
    foot.userData.sharedGeometry = true;
    foot.position.set(0, 0.06, 0);
    foot.castShadow = true;

    const texture = makeTexture(kind, value, reason);

    const boardMaterial = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.72,
      metalness: 0,
      side: THREE.DoubleSide
    });

    const boardGeometry = kind === 'station'
      ? new THREE.PlaneGeometry(1.18, 1.18)
      : new THREE.CircleGeometry(0.66, 40);

    const board = new THREE.Mesh(
      boardGeometry,
      boardMaterial
    );

    board.position.set(
      0,
      CONFIG.signCentreHeight,
      0.075
    );

    board.castShadow = true;
    board.receiveShadow = true;

    signGroup.add(post, foot, board);
    group.add(signGroup);

    const record = {
      mesh: signGroup,
      t,
      distance,
      direction: forwardSign,
      kind,
      value,
      reason,
      label
    };

    signRecords.push(record);
    return record;
  }

  function mergeZones(
    zones,
    mergeGap = CONFIG.mergeGapMetres
  ) {
    const sorted = zones
      .filter(z =>
        z.end > z.start &&
        z.speed < CONFIG.defaultSpeedKmh
      )
      .sort((a, b) => a.start - b.start);

    const merged = [];

    for (const zone of sorted) {
      const previous = merged[merged.length - 1];

      if (
        previous &&
        zone.start <= previous.end + mergeGap
      ) {
        previous.end = Math.max(previous.end, zone.end);
        previous.speed = Math.min(previous.speed, zone.speed);
        previous.reasons.add(zone.reason);
      } else {
        merged.push({
          start: zone.start,
          end: zone.end,
          speed: zone.speed,
          reasons: new Set([zone.reason])
        });
      }
    }

    return merged;
  }

  function addRestrictionSigns(zones, reasonPrefix) {
    const merged = mergeZones(zones);

    for (const zone of merged) {
      const reason = [...zone.reasons].join(', ');

      // Forward: restriction starts before the hazard (zone.start)
      // and clears after it (zone.end).
      addOneSign({
        distance: zone.start,
        direction: 1,
        kind: 'speed',
        value: zone.speed,
        reason,
        label: `${reasonPrefix} restriction`
      });

      addOneSign({
        distance: zone.end,
        direction: 1,
        kind: 'speed',
        value: CONFIG.defaultSpeedKmh,
        reason: 'clear',
        label: 'Restriction ends'
      });

      // Reverse: restriction starts before the hazard from the opposite side (zone.end)
      // and clears at zone.start.
      addOneSign({
        distance: zone.end,
        direction: -1,
        kind: 'speed',
        value: zone.speed,
        reason,
        label: `${reasonPrefix} restriction`
      });

      addOneSign({
        distance: zone.start,
        direction: -1,
        kind: 'speed',
        value: CONFIG.defaultSpeedKmh,
        reason: 'clear',
        label: 'Restriction ends'
      });

      speedZones.push({
        start: zone.start,
        end: zone.end,
        speed: zone.speed,
        reason
      });
    }
  }

  // ---------------------------------------------------------------
  // 1. Event restrictions (placed ahead of each event)
  // ---------------------------------------------------------------

  const eventZones = [];

  for (const event of routeEvents) {
    const rawAt = event.at ?? event.t ?? event.progress;
    if (!Number.isFinite(rawAt)) continue;

    const eventDistance = clampDistance(toMetres(rawAt));

    eventZones.push({
      start: Math.max(0, eventDistance - CONFIG.eventApproachMetres),
      end: Math.min(routeLength, eventDistance + CONFIG.eventClearanceMetres),
      speed: event.speed ?? CONFIG.eventSpeedKmh,
      reason: `event:${event.id || event.name || 'route event'}`
    });
  }

  // ---------------------------------------------------------------
  // 2. Tunnel restrictions (placed ahead of every tunnel portal)
  // ---------------------------------------------------------------

  const tunnelZones = [];

  for (const tunnel of tunnels) {
    const rawStart = tunnel.startT ?? tunnel.start ?? tunnel.t0 ?? tunnel.at;
    const rawEnd = tunnel.endT ?? tunnel.end ?? tunnel.t1 ?? rawStart;
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) continue;

    const d0 = clampDistance(toMetres(Math.min(rawStart, rawEnd)));
    const d1 = clampDistance(toMetres(Math.max(rawStart, rawEnd)));

    tunnelZones.push({
      start: Math.max(0, d0 - CONFIG.tunnelApproachMetres),
      end: Math.min(routeLength, d1 + CONFIG.tunnelClearanceMetres),
      speed: tunnel.speed ?? CONFIG.tunnelSpeedKmh,
      reason: `tunnel:${tunnel.name || tunnel.id || 'tunnel'}`
    });
  }

  // ---------------------------------------------------------------
  // 3. Station countdown boards
  // ---------------------------------------------------------------

  for (const station of stationStops) {
    if (!Number.isFinite(station.t)) continue;

    const stationDistance = clampDistance(
      station.t * routeLength
    );

    for (const countdown of CONFIG.stationCountdowns) {
      const forwardDistance =
        stationDistance - countdown.distance;

      const reverseDistance =
        stationDistance + countdown.distance;

      if (
        forwardDistance > 2 &&
        forwardDistance < routeLength - 2
      ) {
        addOneSign({
          distance: forwardDistance,
          direction: 1,
          kind: 'station',
          value: countdown.speed,
          reason: 'station approach',
          label: `${station.name} approach`
        });
      }

      if (
        reverseDistance > 2 &&
        reverseDistance < routeLength - 2
      ) {
        addOneSign({
          distance: reverseDistance,
          direction: -1,
          kind: 'station',
          value: countdown.speed,
          reason: 'station approach',
          label: `${station.name} approach`
        });
      }
    }
  }

  // ---------------------------------------------------------------
  // 4. Analyse the route for sustained gradients and tight curves
  // ---------------------------------------------------------------

  function circumradiusXZ(a, b, c) {
    const ab = Math.hypot(b.x - a.x, b.z - a.z);
    const bc = Math.hypot(c.x - b.x, c.z - b.z);
    const ca = Math.hypot(a.x - c.x, a.z - c.z);

    const twiceArea = Math.abs(
      (b.x - a.x) * (c.z - a.z) -
      (b.z - a.z) * (c.x - a.x)
    );

    if (twiceArea < 0.001) return Infinity;

    return (ab * bc * ca) / (2 * twiceArea);
  }

  function speedForGrade(gradeAbs) {
    for (const rule of CONFIG.gradeLimits) {
      if (gradeAbs >= rule.grade) {
        return rule.speed;
      }
    }
    return CONFIG.defaultSpeedKmh;
  }

  function speedForRadius(radius) {
    for (const rule of CONFIG.curveLimits) {
      if (radius < rule.radius) {
        return rule.speed;
      }
    }
    return CONFIG.defaultSpeedKmh;
  }

  const terrainZones = [];

  const sampleStep = CONFIG.terrainSampleMetres;
  const gradeWindow = CONFIG.gradeLookAheadMetres;
  const curveWindow = CONFIG.curveLookAheadMetres;

  for (
    let distance = curveWindow + gradeWindow;
    distance < routeLength - curveWindow - gradeWindow;
    distance += sampleStep
  ) {
    const centre = pointAtDistance(distance);
    const gradeBefore = pointAtDistance(distance - gradeWindow);
    const gradeAfter = pointAtDistance(distance + gradeWindow);

    const horizontalDistance = Math.hypot(
      gradeAfter.x - gradeBefore.x,
      gradeAfter.z - gradeBefore.z
    );

    const grade = horizontalDistance > 0.5
      ? Math.abs((gradeAfter.y - gradeBefore.y) / horizontalDistance) * 100
      : 0;

    const curveBefore = pointAtDistance(distance - curveWindow);
    const curveAfter = pointAtDistance(distance + curveWindow);

    const radius = circumradiusXZ(curveBefore, centre, curveAfter);

    const gradeSpeed = speedForGrade(grade);
    const curveSpeed = speedForRadius(radius);
    const limit = Math.min(gradeSpeed, curveSpeed);

    if (limit < CONFIG.defaultSpeedKmh) {
      const reasons = [];

      if (gradeSpeed === limit) {
        reasons.push(`grade ${grade.toFixed(1)}%`);
      }

      if (curveSpeed === limit) {
        reasons.push(`curve radius ${Math.round(radius)}m`);
      }

      terrainZones.push({
        start: Math.max(0, distance - sampleStep / 2),
        end: Math.min(routeLength, distance + sampleStep / 2),
        speed: limit,
        reason: reasons.join(' / ')
      });
    }
  }

  // Merge short gaps, filter noise, then expand each hazard zone by the
  // advance warning approach/clearance buffers so signs appear BEFORE the
  // steep gradient or tight bend begins.
  const bufferedTerrainZones = mergeZones(
    terrainZones,
    CONFIG.mergeGapMetres
  )
    .filter(zone => zone.end - zone.start >= CONFIG.minimumTerrainZoneMetres)
    .map(zone => ({
      start: Math.max(0, zone.start - CONFIG.terrainApproachMetres),
      end: Math.min(routeLength, zone.end + CONFIG.terrainClearanceMetres),
      speed: zone.speed,
      reason: [...zone.reasons].join(', ')
    }));

  // Combine event, tunnel, gradient, and bend restrictions before placing signs
  // so overlapping hazards merge cleanly into unified speed zones.
  addRestrictionSigns(
    [
      ...eventZones,
      ...tunnelZones,
      ...bufferedTerrainZones
    ],
    'Route'
  );

  // ---------------------------------------------------------------
  // 5. Manual speed signs using HUD percentage (`dist`, e.g. 1.6 = 1.6%)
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

    const isResumeLineSpeed = entry.speed >= CONFIG.defaultSpeedKmh;
    const reason = isResumeLineSpeed ? 'clear' : (entry.reason || 'manual speed sign');

    const dirs =
      entry.direction === 'both' || entry.direction === undefined
        ? [1, -1]
        : [entry.direction >= 0 ? 1 : -1];

    for (const dir of dirs) {
      addOneSign({
        distance,
        direction: dir,
        kind: 'speed',
        value: entry.speed,
        reason,
        label: entry.label || `Speed ${entry.speed} km/h`
      });
    }

    if (!isResumeLineSpeed && nextDistance > distance) {
      speedZones.push({
        start: distance,
        end: nextDistance,
        speed: entry.speed,
        reason
      });
    }
  });

  // Stable sort makes debugging and inspection easier.
  signRecords.sort(
    (a, b) =>
      a.distance - b.distance ||
      a.direction - b.direction
  );

  // ---------------------------------------------------------------
  // 6. Visibility and speed-limit lookup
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

  function getSpeedLimitAt(currentT, direction = 1) {
    const dir = direction >= 0 ? 1 : -1;

    const distance =
      THREE.MathUtils.clamp(currentT, 0, 1) *
      routeLength;

    let limit = CONFIG.defaultSpeedKmh;
    let reason = 'line speed';

    for (const zone of speedZones) {
      if (
        distance >= zone.start &&
        distance <= zone.end &&
        zone.speed < limit
      ) {
        limit = zone.speed;
        reason = zone.reason;
      }
    }

    for (const station of stationStops) {
      if (!Number.isFinite(station.t)) continue;

      const stationDistance =
        station.t * routeLength;

      const metresToStation =
        (stationDistance - distance) * dir;

      if (
        metresToStation < 0 ||
        metresToStation > 1000
      ) {
        continue;
      }

      let stationLimit = 80;

      if (metresToStation <= 100) {
        stationLimit = 30;
      } else if (metresToStation <= 300) {
        stationLimit = 40;
      } else if (metresToStation <= 600) {
        stationLimit = 60;
      }

      if (stationLimit < limit) {
        limit = stationLimit;
        reason = `${station.name} station approach`;
      }
    }

    return {
      speedKmh: limit,
      reason
    };
  }

  // ---------------------------------------------------------------
  // 7. Cleanup
  // ---------------------------------------------------------------

  function dispose() {
    scene.remove(group);

    group.traverse(object => {
      if (!object.isMesh) return;

      if (!object.userData.sharedGeometry) {
        object.geometry?.dispose();
      }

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

    sharedMaterials.post.dispose();
    sharedMaterials.postFoot.dispose();

    signRecords.length = 0;
    speedZones.length = 0;
  }

  // Start with signs visible in the forward direction near route origin.
  update(0, 1);

  return {
    group,
    signs: signRecords,
    speedZones,
    update,
    getSpeedLimitAt,
    dispose,
    routeLength
  };
}
