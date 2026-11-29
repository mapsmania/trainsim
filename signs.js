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
  { dist: 14.5, speed: 120 },
  { dist: 14.8, speed: 100 },
  { dist: 15.2, speed: 80 },
  { dist: 15.5, speed: 60 },
  { dist: 16, speed: 40 },
  { dist: 16.5, speed: 20 }
  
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
    dispose,
    routeLength
  };
}
