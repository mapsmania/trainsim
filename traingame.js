import { WeatherEffects } from './weather-effects.js';
import { UfoFlybyEvent } from './ufo-flyby.js';
import { RollingBoulderEvent } from './rolling-boulder.js';
import { BirdStrikeEvent } from './bird-strike.js';
import { LowCloudBankEvent } from './low-cloud-bank.js';
import { createRouteSigns } from './signs.js';
import { createSwissBuildings } from './swiss-buildings.js';
import { createHeightfield, sampleHeight, sampleOriginalHeight, fitTrackToTerrain } from './terrain-fit.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const GEOJSON_URL = 'alpy.geojson';
const BUILDINGS_URL = 'alpbuildings.geojson';
    const BOUNDS = {
      south: 46.315,
      west: 10.010,
      north: 46.385,
      east: 10.080
    };
    const ORIGIN = {
      lat: 46.350,
      lon: 10.045
    };
    const ZOOM = 13;

    const STATIONS = [
      { name: 'POSCHIAVO', lon: 10.0545, lat: 46.32465, isHalt: false },
      { name: 'PRIVILASCO', lon: 10.0574, lat: 46.3347, isHalt: true },
      { name: 'CADERA', lon: 10.0566, lat: 46.3518, isHalt: true },
      { name: 'CAVAGLIA', lon: 10.046274, lat: 46.3642466, isHalt: false }
    ];

    const routeProgressFillEl = document.getElementById('route-progress-fill');
    const routeTrainDotEl = document.getElementById('route-train-dot');
    const routeStationsEl = document.getElementById('route-stations');
    const tunnelBannerEl = document.getElementById('tunnel-banner');
    const tunnelNameLabelEl = document.getElementById('tunnelNameLabel');
    const tunnelExitLightEl = document.getElementById('tunnel-exit-light');
    tunnelExitLightEl.style.display = 'none';
    const stationStops = [];
    let tunnelSpans = [];

    const speedReadoutEl = document.getElementById('speedReadout');
    const targetSpeedReadoutEl = document.getElementById('targetSpeedReadout');
    const altimeterReadoutEl = document.getElementById('altimeterReadout');
    const gradeReadoutEl = document.getElementById('gradeReadout');
    const dirReadoutEl = document.getElementById('dirReadout');
    const progressReadoutEl = document.getElementById('progressReadout');
    const notchLabelEl = document.getElementById('notchLabel');
    const speedBarEl = document.getElementById('speedBar');
    const limitReadoutEl = document.getElementById('limitReadout');
    const limitRoundelEl = document.getElementById('limit-roundel');
    const speedWarningEl = document.getElementById('speed-warning');
    const speedWarningTextEl = document.getElementById('speedWarningText');
    const signalRowEl = document.getElementById('signal-row');
    const sigRedEl = document.getElementById('sigRed');
    const sigGreenEl = document.getElementById('sigGreen');
    const signalTextEl = document.getElementById('signalText');
    const paxRowEl = document.getElementById('pax-row');
    const paxCountEl = document.getElementById('paxCount');
    const paxDeltaEl = document.getElementById('paxDelta');
    const paxBarEl = document.getElementById('paxBar');
    const paxStatusEl = document.getElementById('paxStatus');
    const altBarEl = document.getElementById('altBar');
    const routeBarEl = document.getElementById('routeBar');

    function renderTransitLine() {
      routeStationsEl.innerHTML = '';
      stationStops.sort((a, b) => a.t - b.t);

      stationStops.forEach((st, idx) => {
        const stopEl = document.createElement('div');
        stopEl.className = 'station-stop' + (st.isHalt ? ' halt' : '');
        if (idx === 0) stopEl.classList.add('is-first');
        else if (idx === stationStops.length - 1) stopEl.classList.add('is-last');

        stopEl.style.left = `${(st.t * 100).toFixed(2)}%`;

        const pipEl = document.createElement('div');
        pipEl.className = 'station-pip';

        const nameEl = document.createElement('span');
        nameEl.className = 'station-name';
        nameEl.textContent = st.name.slice(0, 4);

        stopEl.appendChild(pipEl);
        stopEl.appendChild(nameEl);
        routeStationsEl.appendChild(stopEl);
        st.el = stopEl;
      });
    }

    function updateTransitProgress(currentT) {
      const pct = THREE.MathUtils.clamp(currentT * 100, 0, 100);
      routeProgressFillEl.style.width = `${pct}%`;
      routeTrainDotEl.style.left = `${pct}%`;

      for (const st of stationStops) {
        if (!st.el) continue;
        const isPassed = direction === 1 ? currentT >= st.t - 0.005 : currentT <= st.t + 0.005;
        st.el.classList.toggle('passed', isPassed);
      }
    }

    function getActiveTunnelAtT(currentT) {
      for (const span of tunnelSpans) {
        if (currentT >= span.tStart && currentT <= span.tEnd) {
          return span;
        }
      }
      return null;
    }

    let activeEvent = null;

    const TUNNELS = [];

    const ROUTE_EVENTS = [
      { id: 'ufo-1', at: 0.05, create: () => new UfoFlybyEvent({ duration: 11, scale: 1.15, side: 1 }) },
      { id: 'boulder-1', at: 0.07, create: () => new RollingBoulderEvent({ radius: 4.2, duration: 12, side: -1 }) }, 
      { id: 'birds-1', at: 0.09, create: () => new BirdStrikeEvent({ duration: 10, count: 22, side: -1, spread: 8})},   
      { id: 'birds-2', at: 0.102, create: () => new BirdStrikeEvent({ duration: 10, count: 22, side: -1, spread: 8})},            
      { id: 'boulder-2', at: 0.18, create: () => new RollingBoulderEvent({ radius: 4.2, duration: 12, side: -1 }) },
      { id: 'boulder-3', at: 0.28, create: () => new RollingBoulderEvent({ radius: 4.8, duration: 12, side: 1 }) },
      { id: 'ufo-2', at: 0.33, create: () => new UfoFlybyEvent({ duration: 11, scale: 1.15, side: -1 }) },      
      { id: 'ufo-3', at: 0.60, create: () => new UfoFlybyEvent({ duration: 10, scale: 1.0, side: 1 }) },
      {
        id: 'cloud-1',
        at: 0.104,
        create: () =>
          new LowCloudBankEvent({
            duration: 14,
            puffCount: 148,
            bankWidth: 230,
            bankDepth: 100,
            heightOffset: 14,
            driftSpeed: 7.5,
            side: 1,
            maxOpacity: 0.44
          })
      },
      {
        id: 'cloud-2',
        at: 0.72,
        create: () =>
          new LowCloudBankEvent({
            duration: 15,
            puffCount: 52,
            bankWidth: 250,
            bankDepth: 110,
            heightOffset: 18,
            driftSpeed: 6.5,
            side: -1,
            maxOpacity: 0.36
          })
      }      
    ];
      
    const firedEventIds = new Set();

    // --- Three.js Setup ---
    const DAY_SKY_HEX = 0x9ec5e6;
    const TUNNEL_SKY_HEX = 0x030406;
    const DAY_SUN_INTENSITY = 2.0;
    const TUNNEL_SUN_INTENSITY = 0.0;
    const DAY_HEMI_INTENSITY = 0.95;
    const TUNNEL_HEMI_INTENSITY = 0.0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(DAY_SKY_HEX);
    scene.fog = new THREE.FogExp2(DAY_SKY_HEX, 0.00011);

    const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 1, 25000);
    camera.position.set(0, 3200, 3500);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.localClippingEnabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = false;

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3f4e3c, DAY_HEMI_INTENSITY);
    scene.add(hemiLight);

    const SUN_OFFSET = new THREE.Vector3(1400, 1900, 950);
    const SHADOW_EXTENT = 180;
    const SHADOW_MAP_SIZE = 2048;

    const sun = new THREE.DirectionalLight(0xfffbeb, DAY_SUN_INTENSITY);
    const weather = new WeatherEffects(scene, camera, { sunLight: sun });

    document.getElementById('weatherSelect').addEventListener('change', (e) => {
      weather.setWeather(e.target.value, 0.75);
    });  

    sun.position.copy(SUN_OFFSET);
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    sun.shadow.camera.near = 200;
    sun.shadow.camera.far = 4500;
    sun.shadow.camera.left = -SHADOW_EXTENT;
    sun.shadow.camera.right = SHADOW_EXTENT;
    sun.shadow.camera.top = SHADOW_EXTENT;
    sun.shadow.camera.bottom = -SHADOW_EXTENT;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
    scene.add(sun.target);

    const _sunFocus = new THREE.Vector3();
    const _sunForward = new THREE.Vector3();
    const _daySkyColor = new THREE.Color(DAY_SKY_HEX);
    const _tunnelSkyColor = new THREE.Color(TUNNEL_SKY_HEX);
    const _exitWorldPos = new THREE.Vector3();
    const _exitProjected = new THREE.Vector3();
    let tunnelEnvBlend = 0;

    function updateSunShadowFocus() {
      camera.getWorldDirection(_sunForward);
      _sunFocus.copy(camera.position).addScaledVector(_sunForward, SHADOW_EXTENT * 0.45);

      const texelSize = (SHADOW_EXTENT * 2) / SHADOW_MAP_SIZE;
      _sunFocus.x = Math.round(_sunFocus.x / texelSize) * texelSize;
      _sunFocus.z = Math.round(_sunFocus.z / texelSize) * texelSize;

      sun.target.position.copy(_sunFocus);
      sun.position.copy(_sunFocus).add(SUN_OFFSET);
      sun.target.updateMatrixWorld();
    }

    const tunnelClipPlane = new THREE.Plane();
    const tunnelClipPlanes = [tunnelClipPlane];
    let tunnelClippingEnabled = false;

    function updateTunnelClippingMaterials(enabled) {
      if (tunnelClippingEnabled === enabled) return;
      tunnelClippingEnabled = enabled;
      const planes = enabled ? tunnelClipPlanes : [];

      const updateMaterial = (material) => {
        if (!material) return;
        material.clippingPlanes = planes;
        material.needsUpdate = true;
      };

      updateMaterial(terrainMeshMaterial);
      forestGroup.traverse((object) => {
        if (!object.material) return;
        if (Array.isArray(object.material)) object.material.forEach(updateMaterial);
        else updateMaterial(object.material);
      });
      buildingGroup.traverse((object) => {
        if (!object.material) return;
        if (Array.isArray(object.material)) object.material.forEach(updateMaterial);
        else updateMaterial(object.material);
      });
    }

    function updateTunnelAtmosphere(dt, activeTunnel, currentT) {
      // Keep the exterior world at daylight brightness. The tunnel shell itself
      // is deliberately unlit and dark, so the outside landscape remains visible
      // through the exit instead of the whole scene being blackened.
      tunnelEnvBlend = THREE.MathUtils.damp(tunnelEnvBlend, activeTunnel ? 1 : 0, 14.0, dt);
      scene.background.copy(_daySkyColor);
      if (scene.fog && scene.fog.color) {
        scene.fog.color.copy(_daySkyColor);
        scene.fog.density = 0.00011;
      }
      sun.intensity = DAY_SUN_INTENSITY;
      hemiLight.intensity = DAY_HEMI_INTENSITY;

      const label = activeTunnel?.name || 'TUNNEL';
      if (activeTunnel) {
        tunnelNameLabelEl.textContent = label;
        tunnelBannerEl.classList.add('active');
      } else {
        tunnelBannerEl.classList.remove('active');
      }

      // Only show the interior shell for the tunnel the train currently occupies.
      for (const span of tunnelSpans) {
        if (span.shell) span.shell.visible = span === activeTunnel;
      }

      if (activeTunnel && trainCurve) {
        // Clip away the terrain, trees and buildings on the train's side of the
        // exit plane. The positive half-space beyond the exit remains visible.
        const exitPoint = direction === 1 ? activeTunnel.endPoint : activeTunnel.startPoint;
        const exitTangent = direction === 1 ? activeTunnel.endTangent : activeTunnel.startTangent;
        const outward = exitTangent.clone().multiplyScalar(direction).normalize();
        const planePoint = exitPoint.clone().addScaledVector(outward, 0.8);
        tunnelClipPlane.setFromNormalAndCoplanarPoint(outward, planePoint);
        updateTunnelClippingMaterials(true);
      } else {
        updateTunnelClippingMaterials(false);
      }

      // The former screen-space glow is no longer needed: the real landscape
      // and sky are now rendered through the tunnel opening.
      tunnelExitLightEl.style.opacity = '0';
    }

    // --- Coordinate Helpers ---
    const METERS_PER_DEG_LAT = 111132.92;
    const METERS_PER_DEG_LON = 111412.84 * Math.cos(THREE.MathUtils.degToRad(ORIGIN.lat));

    function lonLatToLocal(lon, lat) {
      return {
        x: (lon - ORIGIN.lon) * METERS_PER_DEG_LON,
        z: -(lat - ORIGIN.lat) * METERS_PER_DEG_LAT
      };
    }

    function localToLonLat(x, z) {
      return [
        ORIGIN.lon + x / METERS_PER_DEG_LON,
        ORIGIN.lat - z / METERS_PER_DEG_LAT
      ];
    }

    // Height of the terrain MESH that is actually drawn (after the track formation is cut in).
    // Use this for everything placed on the ground: trees, buildings, stations, signs, events.
    function getTerrainHeight(x, z) {
      if (terrainField) return sampleHeight(terrainField, x, z);
      const [lon, lat] = localToLonLat(x, z);
      return getElevationAtLonLat(lon, lat);
    }

    // Height of the natural ground before any cutting / filling.
    function getOriginalTerrainHeight(x, z) {
      if (terrainField) return sampleOriginalHeight(terrainField, x, z);
      const [lon, lat] = localToLonLat(x, z);
      return getElevationAtLonLat(lon, lat);
    }

    const getGroundHeight = (x, z) => getTerrainHeight(x, z);

    function lonToTileX(lon, z) {
      return Math.floor(((lon + 180) / 360) * Math.pow(2, z));
    }

    function latToTileY(lat, z) {
      const rad = THREE.MathUtils.degToRad(lat);
      return Math.floor(
        ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z)
      );
    }

    function tileXToLon(x, z) {
      return (x / Math.pow(2, z)) * 360 - 180;
    }

    function tileYToLat(y, z) {
      const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
      return THREE.MathUtils.radToDeg(Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
    }

    // --- MapLibre Inset Map (OpenFreeMap Liberty) ---
    const minimap = new maplibregl.Map({
      container: 'minimap',
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [ORIGIN.lon, ORIGIN.lat],
      zoom: 12.2,
      pitch: 25,
      attributionControl: false,
      interactive: true
    });

    let minimapReady = false;
    let routeCoordsLonLat = [];
    let trainMarker = null;

    minimap.on('load', () => {
      minimapReady = true;

      minimap.addSource('full-route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: [] }
        }
      });

      minimap.addLayer({
        id: 'full-route-line',
        type: 'line',
        source: 'full-route',
        paint: {
          'line-color': '#ef4444',
          'line-width': 3.5,
          'line-opacity': 0.85
        }
      });

      minimap.addSource('traveled-route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: [] }
        }
      });

      minimap.addLayer({
        id: 'traveled-route-line',
        type: 'line',
        source: 'traveled-route',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 4.5
        }
      });

      const markerEl = document.createElement('div');
      markerEl.style.width = '14px';
      markerEl.style.height = '14px';
      markerEl.style.borderRadius = '50%';
      markerEl.style.background = '#facc15';
      markerEl.style.border = '2.5px solid #0f172a';
      markerEl.style.boxShadow = '0 0 8px rgba(0,0,0,0.75)';

      trainMarker = new maplibregl.Marker({ element: markerEl })
        .setLngLat([ORIGIN.lon, ORIGIN.lat])
        .addTo(minimap);

      if (routeCoordsLonLat.length > 1) {
        syncMinimapRoute();
      }
    });

    function syncMinimapRoute() {
      if (!minimapReady || routeCoordsLonLat.length < 2) return;
      const fullSource = minimap.getSource('full-route');
      if (fullSource) {
        fullSource.setData({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: routeCoordsLonLat }
        });
      }
      const bounds = new maplibregl.LngLatBounds();
      for (const pt of routeCoordsLonLat) bounds.extend(pt);
      minimap.fitBounds(bounds, { padding: 24, duration: 400 });
    }

    function updateMinimapPosition(lon, lat, currentT) {
      if (!minimapReady || !trainMarker || routeCoordsLonLat.length < 2) return;
      trainMarker.setLngLat([lon, lat]);
      minimap.panTo([lon, lat], { duration: 60 });

      const traveledSource = minimap.getSource('traveled-route');
      if (traveledSource) {
        const endIdx = Math.max(1, Math.floor(currentT * (routeCoordsLonLat.length - 1)));
        const slice = routeCoordsLonLat.slice(0, endIdx + 1);
        slice.push([lon, lat]);
        traveledSource.setData({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: slice }
        });
      }
    }

    // --- Mapterhorn Elevation Grid ---
    let demCanvas, demCtx, demData, demWidth, demHeight;
    let demLonMin, demLonMax, demLatMin, demLatMax;

    async function loadMapterhornDEM() {
      const xMin = lonToTileX(BOUNDS.west, ZOOM);
      const xMax = lonToTileX(BOUNDS.east, ZOOM);
      const yMin = latToTileY(BOUNDS.north, ZOOM);
      const yMax = latToTileY(BOUNDS.south, ZOOM);

      const cols = xMax - xMin + 1;
      const rows = yMax - yMin + 1;

      const tilePromises = [];
      for (let ty = yMin; ty <= yMax; ty++) {
        for (let tx = xMin; tx <= xMax; tx++) {
          const url = `https://tiles.mapterhorn.com/${ZOOM}/${tx}/${ty}.webp`;
          tilePromises.push(
            new Promise((resolve, reject) => {
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => resolve({ img, tx, ty });
              img.onerror = () => reject(new Error(`Failed to load tile ${ZOOM}/${tx}/${ty}`));
              img.src = url;
            })
          );
        }
      }

      const tiles = await Promise.all(tilePromises);
      const tileSize = tiles[0].img.width || 512;

      demWidth = cols * tileSize;
      demHeight = rows * tileSize;
      demCanvas = document.createElement('canvas');
      demCanvas.width = demWidth;
      demCanvas.height = demHeight;
      demCtx = demCanvas.getContext('2d', { willReadFrequently: true });

      for (const { img, tx, ty } of tiles) {
        demCtx.drawImage(img, (tx - xMin) * tileSize, (ty - yMin) * tileSize);
      }

      demData = demCtx.getImageData(0, 0, demWidth, demHeight).data;
      demLonMin = tileXToLon(xMin, ZOOM);
      demLonMax = tileXToLon(xMax + 1, ZOOM);
      demLatMax = tileYToLat(yMin, ZOOM);
      demLatMin = tileYToLat(yMax + 1, ZOOM);
    }

    function samplePixelElevation(px, py) {
      const cx = THREE.MathUtils.clamp(px, 0, demWidth - 1);
      const cy = THREE.MathUtils.clamp(py, 0, demHeight - 1);
      const idx = (cy * demWidth + cx) * 4;
      const r = demData[idx];
      const g = demData[idx + 1];
      const b = demData[idx + 2];
      return r * 256 + g + b / 256 - 32768;
    }

    function getElevationAtLonLat(lon, lat) {
      const u = ((lon - demLonMin) / (demLonMax - demLonMin)) * (demWidth - 1);
      const v = ((demLatMax - lat) / (demLatMax - demLatMin)) * (demHeight - 1);

      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const x1 = x0 + 1;
      const y1 = y0 + 1;
      const fx = u - x0;
      const fy = v - y0;

      const h00 = samplePixelElevation(x0, y0);
      const h10 = samplePixelElevation(x1, y0);
      const h01 = samplePixelElevation(x0, y1);
      const h11 = samplePixelElevation(x1, y1);

      const h0 = h00 * (1 - fx) + h10 * fx;
      const h1 = h01 * (1 - fx) + h11 * fx;
      return h0 * (1 - fy) + h1 * fy;
    }

    // --- Build 3D Terrain Mesh ---
    let terrainMeshMaterial = null;
    let terrainField = null;
    let terrainGeometry = null;

    function refreshTerrainMesh() {
      if (!terrainGeometry || !terrainField) return;
      const pos = terrainGeometry.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setY(i, terrainField.heights[i]);
      pos.needsUpdate = true;
      terrainGeometry.computeVertexNormals();
      terrainGeometry.computeBoundingBox();
      terrainGeometry.computeBoundingSphere();
    }

    function buildTerrainMesh() {
      const segX = 520;
      const segZ = 640;
      const sw = lonLatToLocal(BOUNDS.west, BOUNDS.south);
      const ne = lonLatToLocal(BOUNDS.east, BOUNDS.north);

      const width = ne.x - sw.x;
      const depth = sw.z - ne.z;
      const centerX = (sw.x + ne.x) / 2;
      const centerZ = (sw.z + ne.z) / 2;

      const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      const heights = new Float32Array(pos.count);
      const colors = new Float32Array(pos.count * 3);
      const color = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i) + centerX;
        const vz = pos.getZ(i) + centerZ;
        const [lon, lat] = localToLonLat(vx, vz);

        const elev = getElevationAtLonLat(lon, lat);
        pos.setXYZ(i, vx, elev, vz);
        heights[i] = elev;

        if (elev < 1200) color.setHex(0x3a6b35);
        else if (elev < 1850) color.setHex(0x588157);
        else if (elev < 2450) color.setHex(0x8c8a82);
        else color.setHex(0xf1f5f9);
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      terrainGeometry = geo;
      terrainField = createHeightfield({
        x0: sw.x,
        z0: ne.z,
        stepX: width / segX,
        stepZ: depth / segZ,
        cols: segX + 1,
        rows: segZ + 1,
        heights
      });

      // Sanity check: the grid maths must agree with the mesh's vertex order.
      for (const probe of [0, segX, Math.floor(pos.count / 2), pos.count - 1]) {
        const ix = probe % (segX + 1);
        const iz = Math.floor(probe / (segX + 1));
        const ex = terrainField.x0 + ix * terrainField.stepX;
        const ez = terrainField.z0 + iz * terrainField.stepZ;
        if (Math.abs(pos.getX(probe) - ex) > 0.5 || Math.abs(pos.getZ(probe) - ez) > 0.5) {
          console.warn('Terrain grid does not match mesh vertex order at', probe);
        }
      }

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02
      });
      terrainMeshMaterial = mat;

      const terrainMesh = new THREE.Mesh(geo, mat);
      terrainMesh.receiveShadow = true;
      scene.add(terrainMesh);
    }

    // --- Instanced Alpine Forest (Spruces & Golden Larches below treeline) ---
    const forestGroup = new THREE.Group();
    scene.add(forestGroup);

    function populateAlpineTrees(curve) {
      forestGroup.clear();
      if (!curve) return;

      const sw = lonLatToLocal(BOUNDS.west, BOUNDS.south);
      const ne = lonLatToLocal(BOUNDS.east, BOUNDS.north);

      const CELL_SIZE = 20;
      const CLEARANCE_SQ = 11.5 * 11.5;
      const trackGrid = new Map();

      const routeSamples = Math.max(800, Math.ceil(curve.getLength() / 4));
      const sampledPts = curve.getSpacedPoints(routeSamples);

      for (const pt of sampledPts) {
        const gx = Math.floor(pt.x / CELL_SIZE);
        const gz = Math.floor(pt.z / CELL_SIZE);
        const key = `${gx},${gz}`;
        if (!trackGrid.has(key)) trackGrid.set(key, []);
        trackGrid.get(key).push(pt);
      }

      function isNearTrack(x, z) {
        const gx = Math.floor(x / CELL_SIZE);
        const gz = Math.floor(z / CELL_SIZE);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const list = trackGrid.get(`${gx + dx},${gz + dz}`);
            if (!list) continue;
            for (const pt of list) {
              const d2 = (pt.x - x) ** 2 + (pt.z - z) ** 2;
              if (d2 < CLEARANCE_SQ) return true;
            }
          }
        }
        return false;
      }

      let seed = 46350;
      function rand() {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      }

      const TARGET_TREES = 6500;
      const MAX_ATTEMPTS = 42000;
      const placements = [];

      for (let attempt = 0; attempt < MAX_ATTEMPTS && placements.length < TARGET_TREES; attempt++) {
        const x = sw.x + rand() * (ne.x - sw.x);
        const z = ne.z + rand() * (sw.z - ne.z);
        const [lon, lat] = localToLonLat(x, z);
        const elev = getTerrainHeight(x, z);

        if (elev > 2050) continue;
        const densityProb = elev < 1650 ? 0.92 : Math.max(0.08, (2050 - elev) / 420);
        if (rand() > densityProb) continue;

        const hRight = getTerrainHeight(x + 9.2, z);
        const hUp = getTerrainHeight(x, z - 10.0);
        const slope = Math.hypot((hRight - elev) / 9.2, (hUp - elev) / 10.0);
        if (slope > 0.72) continue;

        if (isNearTrack(x, z)) continue;

        const treelineFactor = THREE.MathUtils.clamp((2120 - elev) / 700, 0.45, 1.15);
        const scale = (0.7 + rand() * 0.75) * treelineFactor;
        const rotY = rand() * Math.PI * 2;
        const isLarch = elev > 1550 && rand() < 0.24;

        placements.push({ x, y: elev, z, scale, rotY, isLarch });
      }

      function createConiferCrownGeometry() {
        const tiers = [
          { radius: 2.6, height: 5.2, yOffset: 3.6, radialSegs: 7 },
          { radius: 2.0, height: 4.6, yOffset: 6.2, radialSegs: 7 },
          { radius: 1.35, height: 4.0, yOffset: 8.6, radialSegs: 7 }
        ];

        const positions = [];
        const normals = [];
        const indices = [];
        let vertexOffset = 0;

        for (const t of tiers) {
          const cone = new THREE.ConeGeometry(t.radius, t.height, t.radialSegs, 1, false);
          cone.translate(0, t.yOffset, 0);
          const pos = cone.attributes.position;
          const norm = cone.attributes.normal;
          const idx = cone.index;

          for (let i = 0; i < pos.count; i++) {
            positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
            normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
          }
          for (let i = 0; i < idx.count; i++) {
            indices.push(idx.getX(i) + vertexOffset);
          }
          vertexOffset += pos.count;
          cone.dispose();
        }

        const merged = new THREE.BufferGeometry();
        merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        merged.setIndex(indices);
        return merged;
      }

      const crownGeo = createConiferCrownGeometry();
      const crownMat = new THREE.MeshStandardMaterial({
        roughness: 0.9,
        metalness: 0.0,
        flatShading: true
      });

      const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 2.2, 6);
      trunkGeo.translate(0, 1.0, 0);
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0x4a3525,
        roughness: 0.95
      });

      const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, placements.length);
      const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, placements.length);
      crownMesh.castShadow = true;
      trunkMesh.castShadow = true;

      const dummy = new THREE.Object3D();
      const treeColor = new THREE.Color();
      const sprucePalette = [0x1f4529, 0x265331, 0x2d6038, 0x1b3b24];
      const larchPalette = [0xb47b2b, 0xc68b33, 0x9c6b25];

      for (let i = 0; i < placements.length; i++) {
        const p = placements[i];
        dummy.position.set(p.x, p.y - 0.15, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.scale, p.scale, p.scale);
        dummy.updateMatrix();

        crownMesh.setMatrixAt(i, dummy.matrix);
        trunkMesh.setMatrixAt(i, dummy.matrix);

        const palette = p.isLarch ? larchPalette : sprucePalette;
        treeColor.setHex(palette[i % palette.length]);
        crownMesh.setColorAt(i, treeColor);
      }

      crownMesh.instanceMatrix.needsUpdate = true;
      trunkMesh.instanceMatrix.needsUpdate = true;
      if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
      crownMesh.computeBoundingSphere();
      trunkMesh.computeBoundingSphere();

      forestGroup.add(trunkMesh);
      forestGroup.add(crownMesh);
    }

    // --- Stitch All GeoJSON Rail Segments into One Full Route ---
    let trainCurve = null;
    let routeSigns = null;
    const trackGroup = new THREE.Group();
    scene.add(trackGroup);

    const stationGroup = new THREE.Group();
    scene.add(stationGroup);

    const tunnelGroup = new THREE.Group();
    scene.add(tunnelGroup);

    // --- OpenStreetMap building footprints ---
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);

    const buildingMaterials = [
      new THREE.MeshStandardMaterial({ color: 0xe6d8c1, roughness: 0.96 }),
      new THREE.MeshStandardMaterial({ color: 0xd9c39b, roughness: 0.96 }),
      new THREE.MeshStandardMaterial({ color: 0xc8b28e, roughness: 0.96 }),
      new THREE.MeshStandardMaterial({ color: 0xb8bba8, roughness: 0.96 }),
      new THREE.MeshStandardMaterial({ color: 0x9e9b8d, roughness: 0.96 }),
      new THREE.MeshStandardMaterial({ color: 0x654b38, roughness: 0.96 })
    ];

    const roofMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x343a40, roughness: 0.9, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x51483f, roughness: 0.94, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x45413d, roughness: 0.92, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: 0x795044, roughness: 0.92, side: THREE.DoubleSide })
    ];

    function stableBuildingHash(value) {
      const str = String(value);
      let hash = 2166136261;
      for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return hash >>> 0;
    }

    function chooseBuildingMaterials(properties, outer) {
      const kind = String(properties.building || '').toLowerCase();
      const material = String(properties['building:material'] || '').toLowerCase();
      const roofMaterial = String(properties['roof:material'] || '').toLowerCase();
      const seedValue = properties['@id'] || properties.id || `${outer[0][0].toFixed(6)},${outer[0][1].toFixed(6)}`;
      const hash = stableBuildingHash(seedValue);

      let wallIndex;
      if (['barn', 'farm_auxiliary', 'stable', 'cowshed'].includes(kind) || material.includes('wood')) {
        wallIndex = 5;
      } else if (kind === 'church' || kind === 'chapel' || material.includes('stone')) {
        wallIndex = 4;
      } else if (kind === 'industrial' || kind === 'warehouse' || kind === 'commercial') {
        wallIndex = 2;
      } else {
        wallIndex = hash % 4;
      }

      let roofIndex = hash % roofMaterials.length;
      if (roofMaterial.includes('tile')) roofIndex = 3;
      else if (roofMaterial.includes('wood')) roofIndex = 1;
      else if (roofMaterial.includes('slate') || roofMaterial.includes('metal')) roofIndex = 0;
      return { wallIndex, roofIndex };
    }

    function parseBuildingHeight(properties = {}) {
      const parseMetres = value => {
        if (value === undefined || value === null) return NaN;
        const match = String(value).replace(',', '.').match(/[0-9]+(?:\.[0-9]+)?/);
        return match ? Number(match[0]) : NaN;
      };
      const explicit = parseMetres(properties.height || properties['building:height']);
      if (Number.isFinite(explicit) && explicit > 1) return THREE.MathUtils.clamp(explicit, 2.5, 35);
      const levels = parseMetres(properties['building:levels']);
      if (Number.isFinite(levels) && levels > 0) return THREE.MathUtils.clamp(levels * 3.1, 2.5, 35);
      const kind = String(properties.building || '').toLowerCase();
      if (['garage', 'shed', 'hut', 'cabin'].includes(kind)) return 3.5;
      if (kind === 'church' || kind === 'chapel') return 12;
      return 7.2;
    }

    function makeBuildingRoofGeometry(outer, baseY, wallHeight, properties = {}) {
      const roofShape = String(properties['roof:shape'] || '').toLowerCase();
      if (roofShape === 'flat' || roofShape === 'pyramidal' || outer.length < 4) return null;

      const points = outer.slice(0, -1).map(c => {
        const p = lonLatToLocal(c[0], c[1]);
        return { x: p.x, z: p.z };
      });
      if (points.length < 4) return null;

      let cx = 0, cz = 0;
      for (const p of points) { cx += p.x; cz += p.z; }
      cx /= points.length; cz /= points.length;
      let xx = 0, zz = 0, xz = 0;
      for (const p of points) {
        const dx = p.x - cx, dz = p.z - cz;
        xx += dx * dx; zz += dz * dz; xz += dx * dz;
      }
      const angle = 0.5 * Math.atan2(2 * xz, xx - zz);
      const ux = Math.cos(angle), uz = Math.sin(angle);
      const vx = -uz, vz = ux;
      let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
      for (const p of points) {
        const dx = p.x - cx, dz = p.z - cz;
        const u = dx * ux + dz * uz;
        const v = dx * vx + dz * vz;
        uMin = Math.min(uMin, u); uMax = Math.max(uMax, u);
        vMin = Math.min(vMin, v); vMax = Math.max(vMax, v);
      }
      const length = uMax - uMin;
      const width = vMax - vMin;
      if (width < 2.8 || length < 3.2 || width > 65 || length > 100) return null;

      const overhang = Math.min(0.65, Math.max(0.22, width * 0.035));
      uMin -= overhang; uMax += overhang;
      vMin -= overhang; vMax += overhang;
      const vMid = (vMin + vMax) / 2;
      const eaveY = baseY + wallHeight;
      const pitchFactor = String(properties.building || '').toLowerCase() === 'industrial' ? 0.12 : 0.34;
      const rise = THREE.MathUtils.clamp(width * pitchFactor, 1.0, 4.8);
      const ridgeY = eaveY + rise;

      const world = (u, v, y) => [cx + ux * u + vx * v, y, cz + uz * u + vz * v];
      const positions = [];
      const tri = (a, b, c) => positions.push(...a, ...b, ...c);
      const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };

      const e1 = world(uMin, vMin, eaveY);
      const e2 = world(uMax, vMin, eaveY);
      const r1 = world(uMin, vMid, ridgeY);
      const r2 = world(uMax, vMid, ridgeY);
      const f1 = world(uMin, vMax, eaveY);
      const f2 = world(uMax, vMax, eaveY);

      quad(e1, e2, r2, r1);
      quad(r1, r2, f2, f1);
      tri(e1, r1, f1);
      tri(e2, f2, r2);

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.computeVertexNormals();
      return geometry;
    }

    function makeBuildingGeometry(rings, height, properties = {}) {
      if (!rings || !rings.length || rings[0].length < 4) return null;
      const toShapePoint = coord => {
        const local = lonLatToLocal(coord[0], coord[1]);
        return new THREE.Vector2(local.x, -local.z);
      };
      const outer = rings[0];
      const shape = new THREE.Shape();
      const first = toShapePoint(outer[0]);
      shape.moveTo(first.x, first.y);
      for (let i = 1; i < outer.length - 1; i++) {
        const pt = toShapePoint(outer[i]);
        shape.lineTo(pt.x, pt.y);
      }
      shape.closePath();

      for (let r = 1; r < rings.length; r++) {
        if (rings[r].length < 4) continue;
        const hole = new THREE.Path();
        const h0 = toShapePoint(rings[r][0]);
        hole.moveTo(h0.x, h0.y);
        for (let i = 1; i < rings[r].length - 1; i++) {
          const pt = toShapePoint(rings[r][i]);
          hole.lineTo(pt.x, pt.y);
        }
        hole.closePath();
        shape.holes.push(hole);
      }

      // Sample the real terrain mesh around the footprint so buildings sit properly on slopes:
      // floor at the average ground level, foundation reaching down to the lowest corner.
      let gMin = Infinity, gSum = 0, gCount = 0;
      const sampleGround = (x, z) => {
        const g = getTerrainHeight(x, z);
        gMin = Math.min(gMin, g);
        gSum += g;
        gCount++;
      };
      let cx = 0, cz = 0;
      for (let i = 0; i < outer.length - 1; i++) {
        const l = lonLatToLocal(outer[i][0], outer[i][1]);
        sampleGround(l.x, l.z);
        cx += l.x; cz += l.z;
      }
      sampleGround(cx / (outer.length - 1), cz / (outer.length - 1));

      const baseHeight = gSum / gCount + 0.12;
      const bottomY = gMin - 0.6;

      const wallGeometry = new THREE.ExtrudeGeometry(shape, {
        depth: baseHeight + height - bottomY,
        bevelEnabled: false,
        curveSegments: 1
      });
      wallGeometry.rotateX(-Math.PI / 2);
      wallGeometry.translate(0, bottomY, 0);
      wallGeometry.computeVertexNormals();

      const roofGeometry = makeBuildingRoofGeometry(outer, baseHeight, height, properties);
      return { wallGeometry, roofGeometry, baseHeight };
    }

    async function loadBuildingsFromUrl() {
      const response = await fetch(BUILDINGS_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status} fetching building footprints`);
      const geojson = await response.json();
      const features = geojson.type === 'FeatureCollection' ? geojson.features : [geojson];
      let added = 0;
      const wallsByMaterial = buildingMaterials.map(() => []);
      const roofsByMaterial = roofMaterials.map(() => []);
      const MAX_BUILDINGS = 12000;

      for (const feature of features) {
        if (added >= MAX_BUILDINGS) break;
        if (!feature.geometry) continue;
        const props = feature.properties || {};
        const height = parseBuildingHeight(props);
        const polygons = feature.geometry.type === 'Polygon'
          ? [feature.geometry.coordinates]
          : feature.geometry.type === 'MultiPolygon'
            ? feature.geometry.coordinates
            : [];

        for (const rings of polygons) {
          if (added >= MAX_BUILDINGS) break;
          const outer = rings && rings[0];
          if (!outer || outer.length < 4) continue;
          const xs = outer.map(c => c[0]);
          const ys = outer.map(c => c[1]);
          const lon = xs.reduce((a, b) => a + b, 0) / xs.length;
          const lat = ys.reduce((a, b) => a + b, 0) / ys.length;
          if (lon < BOUNDS.west || lon > BOUNDS.east || lat < BOUNDS.south || lat > BOUNDS.north) continue;

          const made = makeBuildingGeometry(rings, height, props);
          if (!made) continue;
          const palette = chooseBuildingMaterials(props, outer);
          wallsByMaterial[palette.wallIndex].push(made.wallGeometry);
          if (made.roofGeometry) {
            roofsByMaterial[palette.roofIndex].push(made.roofGeometry);
          }
          added++;
        }
      }

      for (let i = 0; i < wallsByMaterial.length; i++) {
        if (!wallsByMaterial[i].length) continue;
        const merged = mergeGeometries(wallsByMaterial[i], false);
        for (const geometry of wallsByMaterial[i]) geometry.dispose();
        if (merged) {
          const wallMesh = new THREE.Mesh(merged, buildingMaterials[i]);
          wallMesh.castShadow = true;
          wallMesh.receiveShadow = true;
          buildingGroup.add(wallMesh);
        }
      }
      for (let i = 0; i < roofsByMaterial.length; i++) {
        if (!roofsByMaterial[i].length) continue;
        const merged = mergeGeometries(roofsByMaterial[i], false);
        for (const geometry of roofsByMaterial[i]) geometry.dispose();
        if (merged) {
          const roofMesh = new THREE.Mesh(merged, roofMaterials[i]);
          roofMesh.castShadow = true;
          roofMesh.receiveShadow = true;
          buildingGroup.add(roofMesh);
        }
      }

      return added;
    }

    function distMeters(a, b) {
      const dx = (a.lon - b.lon) * METERS_PER_DEG_LON;
      const dy = (a.lat - b.lat) * METERS_PER_DEG_LAT;
      return Math.hypot(dx, dy);
    }

    function stitchLineStrings(features) {
      const remaining = [];
      for (const f of features) {
        if (!f.geometry) continue;
        const props = f.properties || {};
        const isTunnel = props.tunnel === 'yes';
        const tunnelName = props['tunnel:name'] || props.name || 'Tunnel';

        const toTaggedCoords = (coordList) =>
          coordList.map(([lon, lat]) => ({ lon, lat, isTunnel, tunnelName }));

        if (f.geometry.type === 'LineString' && f.geometry.coordinates.length > 1) {
          remaining.push(toTaggedCoords(f.geometry.coordinates));
        } else if (f.geometry.type === 'MultiLineString') {
          for (const part of f.geometry.coordinates) {
            if (part.length > 1) remaining.push(toTaggedCoords(part));
          }
        }
      }

      if (!remaining.length) {
        return { coords: [], segmentCount: 0, joinedCount: 0, disconnectedCount: 0 };
      }

      const totalSegments = remaining.length;
      remaining.sort((a, b) => {
        const maxLatA = Math.max(a[0].lat, a[a.length - 1].lat);
        const maxLatB = Math.max(b[0].lat, b[b.length - 1].lat);
        return maxLatB - maxLatA;
      });

      let chain = remaining.shift();
      if (chain[0].lat < chain[chain.length - 1].lat) chain.reverse();

      const MAX_JOIN_GAP_METRES = 120;

      while (remaining.length) {
        let bestIdx = -1;
        let bestMode = null;
        let bestDist = Infinity;
        const head = chain[0];
        const tail = chain[chain.length - 1];

        for (let i = 0; i < remaining.length; i++) {
          const seg = remaining[i];
          const candidates = [
            { d: distMeters(tail, seg[0]), mode: 'append' },
            { d: distMeters(tail, seg[seg.length - 1]), mode: 'appendRev' },
            { d: distMeters(head, seg[seg.length - 1]), mode: 'prepend' },
            { d: distMeters(head, seg[0]), mode: 'prependRev' }
          ];

          for (const candidate of candidates) {
            if (candidate.d < bestDist) {
              bestDist = candidate.d;
              bestIdx = i;
              bestMode = candidate.mode;
            }
          }
        }

        if (bestIdx < 0 || bestDist > MAX_JOIN_GAP_METRES) break;

        const seg = remaining.splice(bestIdx, 1)[0];
        if (bestMode === 'append') chain = chain.concat(seg.slice(1));
        else if (bestMode === 'appendRev') chain = chain.concat(seg.reverse().slice(1));
        else if (bestMode === 'prepend') chain = seg.slice(0, -1).concat(chain);
        else if (bestMode === 'prependRev') chain = seg.reverse().slice(0, -1).concat(chain);
      }

      return {
        coords: chain,
        segmentCount: totalSegments,
        joinedCount: totalSegments - remaining.length,
        disconnectedCount: remaining.length
      };
    }

    function densifyTrackPoints(points, maxSpacing = 8) {
      const dense = [];
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const b = points[i + 1];
        const distance = a.distanceTo(b);
        const steps = Math.max(1, Math.ceil(distance / maxSpacing));

        for (let step = 0; step < steps; step++) {
          dense.push(a.clone().lerp(b, step / steps));
        }
      }
      dense.push(points[points.length - 1].clone());
      return dense;
    }

    function buildTrackFromGeoJSON(geojson) {
      trackGroup.clear();
      tunnelGroup.clear();
      tunnelSpans = [];

      const features = geojson.type === 'FeatureCollection' ? geojson.features : [geojson];
      const { coords } = stitchLineStrings(features);

      coords.reverse();

      if (coords.length < 4) {
        console.warn('Could not find enough connected railway track points.');
        return;
      }

      const rawPoints = coords.map(({ lon, lat }) => {
        const { x, z } = lonLatToLocal(lon, lat);
        const y = getElevationAtLonLat(lon, lat);
        return new THREE.Vector3(x, y, z);
      });

      const rawRuns = [];
      let i = 0;
      while (i < coords.length) {
        if (!coords[i].isTunnel) {
          i++;
          continue;
        }
        const startIdx = i;
        const name = coords[startIdx].tunnelName || 'Tunnel';
        while (i + 1 < coords.length && coords[i + 1].isTunnel) {
          i++;
        }
        const endIdx = i;
        rawRuns.push({ startIdx, endIdx, name });
        i++;
      }

      // Dense track points, each flagged if it lies inside a tunnel so the terrain
      // is never cut through a mountain.
      const dense = [];
      for (let k = 0; k < rawPoints.length - 1; k++) {
        const a = rawPoints[k];
        const b = rawPoints[k + 1];
        const inTunnel = Boolean(coords[k].isTunnel && coords[k + 1].isTunnel);
        const steps = Math.max(1, Math.ceil(a.distanceTo(b) / 8));
        for (let st = 0; st < steps; st++) {
          const p = a.clone().lerp(b, st / steps);
          dense.push({ x: p.x, y: p.y, z: p.z, tunnel: inTunnel });
        }
      }
      const lastRaw = rawPoints[rawPoints.length - 1];
      dense.push({
        x: lastRaw.x, y: lastRaw.y, z: lastRaw.z,
        tunnel: Boolean(coords[coords.length - 1].isTunnel)
      });

      if (terrainField) {
        // Smooth the profile, level a formation into the terrain along the track
        // (wider at stations), then snap the track to the mesh that is drawn.
        const stationXZ = STATIONS.map(s => lonLatToLocal(s.lon, s.lat));
        const fit = fitTrackToTerrain(terrainField, dense, stationXZ);
        refreshTerrainMesh();
        console.info(`Terrain fitted to track (${fit.changedVertices} vertices adjusted).`);
      } else {
        for (const p of dense) if (!p.tunnel) p.y += 0.85;
      }

      const densePoints = dense.map(p => new THREE.Vector3(p.x, p.y, p.z));
      trainCurve = new THREE.CatmullRomCurve3(
        densePoints,
        false,
        'centripetal',
        0.5
      );

      const sampled = trainCurve.getSpacedPoints(600);
      routeCoordsLonLat = sampled.map((pt) => localToLonLat(pt.x, pt.z));
      syncMinimapRoute();

      const routeLength = trainCurve.getLength();
      const sampleSpacing = 1.5;
      const sampleCount = Math.max(100, Math.min(12000, Math.ceil(routeLength / sampleSpacing)));
      const sleeperSpacing = 0.65;
      const sleeperCount = Math.max(2, Math.floor(routeLength / sleeperSpacing));
      const railGauge = 1.435;
      const railOffset = railGauge / 2;

      const up = new THREE.Vector3(0, 1, 0);
      const basisMatrix = new THREE.Matrix4();
      const sleeperQuaternion = new THREE.Quaternion();
      const sleeperScale = new THREE.Vector3(1, 1, 1);
      const instanceMatrix = new THREE.Matrix4();

      function routeFrame(t) {
        const point = trainCurve.getPointAt(THREE.MathUtils.clamp(t, 0, 1));
        const tangent = trainCurve.getTangentAt(THREE.MathUtils.clamp(t, 0, 1)).normalize();
        let lateral = new THREE.Vector3().crossVectors(up, tangent).normalize();
        if (lateral.lengthSq() < 0.0001) lateral.set(1, 0, 0);
        const vertical = new THREE.Vector3().crossVectors(tangent, lateral).normalize();
        return { point, tangent, lateral, vertical };
      }

      function findClosestCurveT(localPt) {
        let bestT = 0;
        let bestDistanceSq = Infinity;
        const checks = Math.max(1200, Math.ceil(routeLength / 3));
        for (let c = 0; c <= checks; c++) {
          const t = c / checks;
          const p = trainCurve.getPointAt(t);
          const d2 = (p.x - localPt.x) ** 2 + (p.z - localPt.z) ** 2;
          if (d2 < bestDistanceSq) {
            bestDistanceSq = d2;
            bestT = t;
          }
        }
        return bestT;
      }

      const portalStoneMat = new THREE.MeshStandardMaterial({ color: 0x4b525c, roughness: 0.92 });

      function createPortalMesh(tangent) {
        const portal = new THREE.Group();
        const yaw = Math.atan2(tangent.x, tangent.z);
        portal.rotation.y = yaw;

        const pillarW = 1.1;
        const archH = 5.4;
        const depth = 2.2;
        const spanW = 5.6;

        const leftPillar = new THREE.Mesh(
          new THREE.BoxGeometry(pillarW, archH, depth),
          portalStoneMat
        );
        leftPillar.position.set(-spanW / 2 + pillarW / 2, archH / 2 - 0.85, 0);
        leftPillar.castShadow = true;
        leftPillar.receiveShadow = true;

        const rightPillar = new THREE.Mesh(
          new THREE.BoxGeometry(pillarW, archH, depth),
          portalStoneMat
        );
        rightPillar.position.set(spanW / 2 - pillarW / 2, archH / 2 - 0.85, 0);
        rightPillar.castShadow = true;
        rightPillar.receiveShadow = true;

        const lintel = new THREE.Mesh(
          new THREE.BoxGeometry(spanW + 0.6, 1.1, depth + 0.3),
          portalStoneMat
        );
        lintel.position.set(0, archH - 0.35, 0);
        lintel.castShadow = true;
        lintel.receiveShadow = true;

        // Leave the aperture open. The actual landscape beyond the tunnel is
        // rendered through it; there is no black backing panel.
        portal.add(leftPillar, rightPillar, lintel);
        return portal;
      }

      function createTunnelInterior(tStart, tEnd, frameAt) {
        const geometry = new THREE.BufferGeometry();
        const positions = [];
        const indices = [];
        const length = Math.max(1, trainCurve.getLength() * (tEnd - tStart));
        const steps = Math.max(8, Math.ceil(length / 2.5));
        const halfWidth = 2.8;
        const wallHeight = 3.0;
        const roofRise = 1.7;
        const profile = [
          [-halfWidth, 0.12],
          [-halfWidth, wallHeight]
        ];

        // Rounded arched roof, running from the left wall to the right wall.
        const archSegments = 14;
        for (let i = 0; i <= archSegments; i++) {
          const angle = Math.PI - (i / archSegments) * Math.PI;
          profile.push([
            Math.cos(angle) * halfWidth,
            wallHeight + Math.sin(angle) * roofRise
          ]);
        }
        profile.push([halfWidth, 0.12]);

        for (let step = 0; step <= steps; step++) {
          const t = THREE.MathUtils.lerp(tStart, tEnd, step / steps);
          const frame = frameAt(t);
          for (const [side, height] of profile) {
            const world = frame.point.clone()
              .addScaledVector(frame.lateral, side)
              .addScaledVector(frame.vertical, height);
            positions.push(world.x, world.y, world.z);
          }
        }

        const ringSize = profile.length;
        for (let step = 0; step < steps; step++) {
          for (let j = 0; j < ringSize - 1; j++) {
            const a = step * ringSize + j;
            const b = (step + 1) * ringSize + j;
            const c = (step + 1) * ringSize + j + 1;
            const d = step * ringSize + j + 1;
            indices.push(a, b, d, b, c, d);
          }
        }

        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();

        const interiorMaterial = new THREE.MeshBasicMaterial({
          color: 0x171d26,
          side: THREE.DoubleSide,
          roughness: 1.0
        });
        const shell = new THREE.Mesh(geometry, interiorMaterial);
        shell.frustumCulled = false;
        shell.visible = false;
        return shell;
      }

      for (const run of rawRuns) {
        const startLocal = rawPoints[run.startIdx];
        const endLocal = rawPoints[run.endIdx];
        const tA = findClosestCurveT(startLocal);
        const tB = findClosestCurveT(endLocal);
        const tStart = Math.min(tA, tB);
        const tEnd = Math.max(tA, tB);

        const entryFrame = routeFrame(tStart);
        const entryPortal = createPortalMesh(entryFrame.tangent);
        entryPortal.position.copy(entryFrame.point);
        tunnelGroup.add(entryPortal);

        const exitFrame = routeFrame(tEnd);
        const exitPortal = createPortalMesh(exitFrame.tangent);
        exitPortal.position.copy(exitFrame.point);
        tunnelGroup.add(exitPortal);

        const shell = createTunnelInterior(tStart, tEnd, routeFrame);
        tunnelGroup.add(shell);

        tunnelSpans.push({
          name: run.name,
          tStart,
          tEnd,
          startPoint: entryFrame.point.clone(),
          startTangent: entryFrame.tangent.clone(),
          endPoint: exitFrame.point.clone(),
          endTangent: exitFrame.tangent.clone(),
          shell
        });
      }

      function addStation(name, lon, lat, isHalt = false) {
        const target = lonLatToLocal(lon, lat);
        const bestT = findClosestCurveT(target);

        stationStops.push({ name, t: bestT, isHalt, el: null });

        const { point, tangent, lateral } = routeFrame(bestT);

        const testRight = point.clone().addScaledVector(lateral, 6);
        const testLeft = point.clone().addScaledVector(lateral, -6);
        const groundHere = getOriginalTerrainHeight(point.x, point.z);
        const dropRight = Math.abs(getOriginalTerrainHeight(testRight.x, testRight.z) - groundHere);
        const dropLeft = Math.abs(getOriginalTerrainHeight(testLeft.x, testLeft.z) - groundHere);
        const side = dropRight <= dropLeft ? 1 : -1;

        const yaw = Math.atan2(tangent.x, tangent.z);
        const station = new THREE.Group();
        station.position.copy(point);
        station.rotation.y = yaw;

        const platformLen = isHalt ? 24 : 42;
        const platformMat = new THREE.MeshStandardMaterial({ color: 0xaaa9a2, roughness: 0.95 });
        const wallMat = new THREE.MeshStandardMaterial({ color: 0xd8d0bd, roughness: 0.9 });
        const roofMat = new THREE.MeshStandardMaterial({ color: 0x554b43, roughness: 0.85 });

        const platformHeight = 18.0;
        const platform = new THREE.Mesh(
          new THREE.BoxGeometry(4.6, platformHeight, platformLen),
          platformMat
        );
        platform.position.set(side * 3.9, 0.04 - platformHeight / 2, 0);
        platform.castShadow = true;
        platform.receiveShadow = true;
        station.add(platform);

        const edge = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.035, platformLen - 1),
          new THREE.MeshStandardMaterial({ color: 0xe8dfbd, roughness: 0.8 })
        );
        edge.position.set(side * 1.7, 0.06, 0);
        station.add(edge);

        const bldgOffsetX = side * (isHalt ? 7.2 : 10.2);
        const worldBldgPos = new THREE.Vector3(bldgOffsetX, 0, -2)
          .applyAxisAngle(up, yaw)
          .add(point);
        const groundY = getTerrainHeight(worldBldgPos.x, worldBldgPos.z);
        const floorLocalY = THREE.MathUtils.clamp(groundY - point.y, -4.0, 2.0);

        const bldgW = isHalt ? 4.2 : 8.5;
        const bldgH = isHalt ? 3.0 : 4.0;
        const bldgD = isHalt ? 5.5 : 10.0;

        const plinthHeight = 18.0;
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(bldgW + 0.3, plinthHeight, bldgD + 0.3),
          new THREE.MeshStandardMaterial({ color: 0x6b6860, roughness: 0.98 })
        );
        plinth.position.set(bldgOffsetX, floorLocalY - plinthHeight / 2, -2);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        station.add(plinth);

        const building = new THREE.Mesh(new THREE.BoxGeometry(bldgW, bldgH, bldgD), wallMat);
        building.position.set(bldgOffsetX, floorLocalY + bldgH / 2, -2);
        building.castShadow = true;
        building.receiveShadow = true;
        station.add(building);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(bldgW + 0.7, 0.55, bldgD + 0.8), roofMat);
        roof.position.set(bldgOffsetX, floorLocalY + bldgH + 0.25, -2);
        roof.castShadow = true;
        roof.receiveShadow = true;
        station.add(roof);

        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#17212b';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 58px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name, 256, 66);

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
        sign.position.set(bldgOffsetX, floorLocalY + bldgH + 2.8, -2);
        sign.scale.set(16, 4.0, 1);
        station.add(sign);

        stationGroup.add(station);
      }

      stationGroup.clear();
      stationStops.length = 0;
      for (const s of STATIONS) addStation(s.name, s.lon, s.lat, s.isHalt);

      renderTransitLine();
      updateTransitProgress(0);

      const ballastGeometry = new THREE.BoxGeometry(3.0, 0.24, sampleSpacing + 0.12);
      const ballastMaterial = new THREE.MeshStandardMaterial({
        color: 0x77736b, roughness: 1.0, metalness: 0.0
      });
      const ballast = new THREE.InstancedMesh(ballastGeometry, ballastMaterial, sampleCount + 1);
      ballast.receiveShadow = true;
      ballast.frustumCulled = false;

      const sleeperGeometry = new THREE.BoxGeometry(2.55, 0.16, 0.24);
      const sleeperMaterial = new THREE.MeshStandardMaterial({
        color: 0x514b43, roughness: 0.96, metalness: 0.02
      });
      const sleepers = new THREE.InstancedMesh(sleeperGeometry, sleeperMaterial, sleeperCount + 1);
      sleepers.castShadow = true;
      sleepers.receiveShadow = true;
      sleepers.frustumCulled = false;

      for (let i = 0; i <= sampleCount; i++) {
        const t = i / sampleCount;
        const { point, tangent, lateral, vertical } = routeFrame(t);
        basisMatrix.makeBasis(lateral, vertical, tangent);
        sleeperQuaternion.setFromRotationMatrix(basisMatrix);

        const ballastPosition = point.clone().addScaledVector(vertical, -0.22);
        instanceMatrix.compose(ballastPosition, sleeperQuaternion, sleeperScale);
        ballast.setMatrixAt(i, instanceMatrix);
      }
      ballast.instanceMatrix.needsUpdate = true;
      trackGroup.add(ballast);

      for (let i = 0; i <= sleeperCount; i++) {
        const t = i / sleeperCount;
        const { point, tangent, lateral, vertical } = routeFrame(t);
        basisMatrix.makeBasis(lateral, vertical, tangent);
        sleeperQuaternion.setFromRotationMatrix(basisMatrix);
        const sleeperPosition = point.clone().addScaledVector(vertical, -0.10);
        instanceMatrix.compose(sleeperPosition, sleeperQuaternion, sleeperScale);
        sleepers.setMatrixAt(i, instanceMatrix);
      }
      sleepers.instanceMatrix.needsUpdate = true;
      trackGroup.add(sleepers);

      function makeRailCurve(side) {
        const railPoints = [];
        const railSamples = Math.max(200, Math.min(12000, Math.ceil(routeLength / 1.0)));
        for (let i = 0; i <= railSamples; i++) {
          const { point, lateral, vertical } = routeFrame(i / railSamples);
          point.addScaledVector(lateral, side * railOffset);
          point.addScaledVector(vertical, 0.055);
          railPoints.push(point);
        }
        return new THREE.CatmullRomCurve3(railPoints, false, 'centripetal', 0.5);
      }

      const railMaterial = new THREE.MeshStandardMaterial({
        color: 0x9da6ad, roughness: 0.32, metalness: 0.82
      });
      for (const side of [-1, 1]) {
        const railCurve = makeRailCurve(side);
        const railGeometry = new THREE.TubeGeometry(
          railCurve,
          Math.max(200, Math.min(16000, Math.ceil(routeLength * 2))),
          0.055,
          8,
          false
        );
        const railMesh = new THREE.Mesh(railGeometry, railMaterial);
        railMesh.castShadow = true;
        trackGroup.add(railMesh);
      }

      populateAlpineTrees(trainCurve);

      progress = 0;
      suspensionDistance = 0;
      cameraBank = 0;
    }

    async function loadGeoJSONFromUrl() {
  const res = await fetch(GEOJSON_URL);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${GEOJSON_URL}`);
  }

  const data = await res.json();

  buildTrackFromGeoJSON(data);

  TUNNELS.length = 0;

  routeSigns?.dispose();

  routeSigns = createRouteSigns({
    THREE,
    scene,
    trainCurve,
    getGroundHeight
  });

  routeSigns.update(progress, direction);
}

    // --- Procedural Web Audio Railway Engine ---
    const railAudio = {
      ctx: null,
      masterGain: null,
      motorGain: null,
      humOsc: null,
      whineOsc: null,
      whineFilter: null,
      rumbleGain: null,
      rumbleFilter: null,
      thumpOsc: null,
      thumpGain: null,
      enabled: true,
      initialized: false,
      lastJointPhase: 0,

      init() {
        if (this.initialized) {
          if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
          }
          return;
        }

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        this.ctx = ctx;

        const masterGain = ctx.createGain();
        masterGain.gain.value = this.enabled ? 0.28 : 0.0;
        masterGain.connect(ctx.destination);
        this.masterGain = masterGain;

        const motorGain = ctx.createGain();
        motorGain.gain.value = 0.0;
        const motorFilter = ctx.createBiquadFilter();
        motorFilter.type = 'lowpass';
        motorFilter.frequency.value = 260;

        const humOsc = ctx.createOscillator();
        humOsc.type = 'sawtooth';
        humOsc.frequency.value = 66;
        humOsc.connect(motorFilter);
        motorFilter.connect(motorGain);
        motorGain.connect(masterGain);
        humOsc.start();

        const whineFilter = ctx.createBiquadFilter();
        whineFilter.type = 'bandpass';
        whineFilter.frequency.value = 420;
        whineFilter.Q.value = 5.5;

        const whineOsc = ctx.createOscillator();
        whineOsc.type = 'triangle';
        whineOsc.frequency.value = 340;
        whineOsc.connect(whineFilter);
        whineFilter.connect(motorGain);
        whineOsc.start();

        const bufferSize = ctx.sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.03 * white) / 1.03;
          data[i] = lastOut * 3.2;
        }

        const noiseSource = ctx.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        noiseSource.loop = true;

        const rumbleFilter = ctx.createBiquadFilter();
        rumbleFilter.type = 'lowpass';
        rumbleFilter.frequency.value = 180;

        const rumbleGain = ctx.createGain();
        rumbleGain.gain.value = 0.0;

        noiseSource.connect(rumbleFilter);
        rumbleFilter.connect(rumbleGain);
        rumbleGain.connect(masterGain);
        noiseSource.start();

        const thumpOsc = ctx.createOscillator();
        thumpOsc.type = 'sine';
        thumpOsc.frequency.value = 58;

        const thumpGain = ctx.createGain();
        thumpGain.gain.value = 0.0;

        thumpOsc.connect(thumpGain);
        thumpGain.connect(masterGain);
        thumpOsc.start();

        this.motorGain = motorGain;
        this.humOsc = humOsc;
        this.whineOsc = whineOsc;
        this.whineFilter = whineFilter;
        this.rumbleGain = rumbleGain;
        this.rumbleFilter = rumbleFilter;
        this.thumpOsc = thumpOsc;
        this.thumpGain = thumpGain;
        this.initialized = true;
      },

      setEnabled(nextEnabled) {
        this.enabled = nextEnabled;
        if (!this.initialized && this.enabled) {
          this.init();
        }
        if (this.ctx && this.masterGain) {
          const now = this.ctx.currentTime;
          this.masterGain.gain.setTargetAtTime(this.enabled ? 0.28 : 0.0, now, 0.05);
        }
      },

      triggerJointThump(speedRatio) {
        if (!this.ctx || !this.thumpGain || !this.thumpOsc || !this.enabled) return;
        const now = this.ctx.currentTime;
        const peak = THREE.MathUtils.clamp(0.04 + speedRatio * 0.14, 0.03, 0.18);
        this.thumpOsc.frequency.setValueAtTime(52 + speedRatio * 24, now);
        this.thumpOsc.frequency.exponentialRampToValueAtTime(28, now + 0.065);

        this.thumpGain.gain.cancelScheduledValues(now);
        this.thumpGain.gain.setValueAtTime(0.0001, now);
        this.thumpGain.gain.linearRampToValueAtTime(peak, now + 0.008);
        this.thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      },

      update(speedKmh, isPaused, distanceMeters, inTunnel = false) {
        if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;

        const now = this.ctx.currentTime;
        const activeSpeed = isPaused ? 0 : Math.max(0, speedKmh);
        const speedRatio = THREE.MathUtils.clamp(activeSpeed / 120, 0, 1);

        const humFreq = 58 + speedRatio * 95;
        const whineFreq = (260 + speedRatio * 740) * (inTunnel ? 0.72 : 1.0);
        const motorLevel = isPaused ? 0.01 : (0.06 + speedRatio * 0.14) * (inTunnel ? 0.85 : 1.0);

        this.humOsc.frequency.setTargetAtTime(humFreq, now, 0.08);
        this.whineOsc.frequency.setTargetAtTime(whineFreq, now, 0.08);
        this.whineFilter.frequency.setTargetAtTime(whineFreq * 1.15, now, 0.08);
        this.motorGain.gain.setTargetAtTime(motorLevel, now, 0.08);

        const rumbleCutoff = (120 + speedRatio * 520) * (inTunnel ? 0.78 : 1.0);
        const rumbleLevel = isPaused ? 0.0 : (0.08 + speedRatio * 0.34) * (inTunnel ? 1.25 : 1.0);
        this.rumbleFilter.frequency.setTargetAtTime(rumbleCutoff, now, 0.08);
        this.rumbleGain.gain.setTargetAtTime(THREE.MathUtils.clamp(rumbleLevel, 0, 0.55), now, 0.08);

        const JOINT_SPACING = 14;
        const jointPhase = Math.floor(distanceMeters / JOINT_SPACING);
        if (!isPaused && activeSpeed > 3 && jointPhase !== this.lastJointPhase) {
          this.lastJointPhase = jointPhase;
          this.triggerJointThump(speedRatio * (inTunnel ? 1.2 : 1.0));
        }
      }
    };

    // --- Cab Throttle / Brake Lever & Controls ---
    let paused = false;
    let direction = 1;
    let progress = 0;
    let targetSpeedKmh = 0;
    let currentSpeedKmh = 0;
    let leverNormalized = 0; // +1 = Full Power, 0 = Hold/Coast, -1 = Full Brake
    let isDraggingLever = false;
    let cameraBank = 0;
    let suspensionDistance = 0;

    const MAX_SPEED_KMH = 120;
    const MIN_SPEED_KMH = 0;

    const leverHousing = document.getElementById('leverHousing');
    const leverHandle = document.getElementById('lever-handle');

    function updateLeverVisuals() {
      const pct = THREE.MathUtils.clamp(50 - leverNormalized * 38, 12, 88);
      leverHandle.style.top = `${pct}%`;

      if (leverNormalized > 0.12) {
        const notch = Math.ceil(leverNormalized * 4);
        leverHandle.textContent = `P${notch}`;
        leverHandle.style.background = 'linear-gradient(180deg, #0284c7 0%, #0369a1 65%, #075985 100%)';
        leverHandle.style.borderColor = '#7dd3fc';
        notchLabelEl.textContent = `POWER P${notch}`;
        notchLabelEl.style.color = '#38bdf8';
      } else if (leverNormalized < -0.12) {
        const notch = Math.ceil(Math.abs(leverNormalized) * 4);
        leverHandle.textContent = notch === 4 ? 'EMG' : `B${notch}`;
        leverHandle.style.background = 'linear-gradient(180deg, #ef4444 0%, #b91c1c 65%, #7f1d1d 100%)';
        leverHandle.style.borderColor = '#fca5a5';
        notchLabelEl.textContent = notch === 4 ? 'EMERG BRAKE' : `BRAKE B${notch}`;
        notchLabelEl.style.color = '#f87171';
      } else {
        leverHandle.textContent = 'HOLD';
        leverHandle.style.background = 'linear-gradient(180deg, #475569 0%, #334155 65%, #1e293b 100%)';
        leverHandle.style.borderColor = '#94a3b8';
        notchLabelEl.textContent = `HOLD · ${Math.round(targetSpeedKmh)} KM/H`;
        notchLabelEl.style.color = '#94a3b8';
      }
      targetSpeedReadoutEl.textContent = Math.round(targetSpeedKmh);
    }

    function setLeverFromPointer(clientY) {
      const rect = leverHousing.getBoundingClientRect();
      const relY = (clientY - rect.top) / rect.height;
      const raw = THREE.MathUtils.clamp((0.5 - relY) / 0.38, -1, 1);
      leverNormalized = Math.abs(raw) < 0.1 ? 0 : raw;
      updateLeverVisuals();
    }

    leverHousing.addEventListener('pointerdown', (e) => {
      isDraggingLever = true;
      leverHousing.setPointerCapture(e.pointerId);
      setLeverFromPointer(e.clientY);
    });

    leverHousing.addEventListener('pointermove', (e) => {
      if (!isDraggingLever) return;
      setLeverFromPointer(e.clientY);
    });

    leverHousing.addEventListener('pointerup', (e) => {
      if (!isDraggingLever) return;
      isDraggingLever = false;
      leverHousing.releasePointerCapture(e.pointerId);
      leverNormalized = 0;
      updateLeverVisuals();
    });

    document.getElementById('accelBtn').addEventListener('click', () => {
      targetSpeedKmh = THREE.MathUtils.clamp(targetSpeedKmh + 10, MIN_SPEED_KMH, MAX_SPEED_KMH);
      leverNormalized = 0.65;
      updateLeverVisuals();
      setTimeout(() => {
        if (!isDraggingLever) {
          leverNormalized = 0;
          updateLeverVisuals();
        }
      }, 280);
    });

    document.getElementById('brakeBtn').addEventListener('click', () => {
      targetSpeedKmh = THREE.MathUtils.clamp(targetSpeedKmh - 12, MIN_SPEED_KMH, MAX_SPEED_KMH);
      leverNormalized = -0.7;
      updateLeverVisuals();
      setTimeout(() => {
        if (!isDraggingLever) {
          leverNormalized = 0;
          updateLeverVisuals();
        }
      }, 280);
    });

    document.getElementById('coastBtn').addEventListener('click', () => {
      leverNormalized = 0;
      targetSpeedKmh = currentSpeedKmh;
      updateLeverVisuals();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        targetSpeedKmh = THREE.MathUtils.clamp(targetSpeedKmh + 5, MIN_SPEED_KMH, MAX_SPEED_KMH);
        leverNormalized = 0.6;
        updateLeverVisuals();
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        targetSpeedKmh = THREE.MathUtils.clamp(targetSpeedKmh - 6, MIN_SPEED_KMH, MAX_SPEED_KMH);
        leverNormalized = -0.65;
        updateLeverVisuals();
      } else if (e.key === ' ') {
        e.preventDefault();
        document.getElementById('togglePauseBtn').click();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (['w', 'W', 'ArrowUp', 's', 'S', 'ArrowDown'].includes(e.key)) {
        leverNormalized = 0;
        updateLeverVisuals();
      }
    });

    const reverseBtn = document.getElementById('reverseBtn');
    const reverseTextEl = document.getElementById('reverseText');
    reverseBtn.addEventListener('click', () => {
      direction *= -1;
      const isRev = direction === -1;
      reverseBtn.classList.toggle('reversed', isRev);
      reverseTextEl.textContent = isRev ? '⇄ Reverse (REV)' : '⇄ Reverse (FWD)';
      dirReadoutEl.textContent = isRev ? 'SOUTHBOUND ↓' : 'NORTHBOUND ↑';
    });

    const soundBtn = document.getElementById('soundBtn');
    soundBtn.addEventListener('click', () => {
      railAudio.setEnabled(!railAudio.enabled);
      soundBtn.classList.toggle('active', railAudio.enabled);
      soundBtn.textContent = railAudio.enabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
    });

    document.getElementById('togglePauseBtn').addEventListener('click', (e) => {
      paused = !paused;
      controls.enabled = paused;
      if (paused && trainCurve) {
        const ahead = trainCurve.getPointAt(
          THREE.MathUtils.clamp(progress + 0.01 * direction, 0, 1)
        );
        controls.target.copy(ahead);
      }
      e.target.textContent = paused ? '▶ Resume' : '⏸ Pause';
    });

    window.addEventListener('pointerdown', () => railAudio.init(), { once: true });
    window.addEventListener('keydown', () => railAudio.init(), { once: true });

    updateLeverVisuals();

    // --- Animation Loop ---
    const clock = new THREE.Clock();
    const EYE_HEIGHT = 2.6;
    const lastLookAhead = 0.006;
    let lastMinimapUpdate = 0;

    function wrapProgress(value) {
      return ((value % 1) + 1) % 1;
    }

    // --- Signals & passenger boarding HUD ---
    function updateSignalHud(dt) {
      if (!routeSigns) return;
      const s = routeSigns.updateSignals(progress, direction, currentSpeedKmh, dt);
      const sg = s.signal;

      const showSignal = s.spad || (sg && sg.distance <= s.hudRange);
      const stn = sg && sg.station ? `${sg.station} · ` : '';
      signalRowEl.classList.toggle('hidden', !showSignal);

      if (showSignal) {
        const isRed = s.spad || sg.state === 'red';
        sigRedEl.classList.toggle('lit', isRed);
        sigGreenEl.classList.toggle('lit', !isRed);
        signalTextEl.className = '';

        if (s.spad) {
          signalTextEl.textContent = 'Signal passed at danger!';
          signalTextEl.classList.add('spad');
        } else if (sg.state === 'green') {
          signalTextEl.textContent = `${stn}Signal clear — proceed`;
          signalTextEl.classList.add('clear');
        } else if (sg.dwelling) {
          signalTextEl.textContent = `${stn}Stopped — clears in ${Math.ceil(sg.holdRemaining)} s`;
          signalTextEl.classList.add('danger');
        } else if (sg.distance <= s.stopWindow) {
          signalTextEl.textContent = `${stn}Stop (${Math.round(sg.distance)} m)`;
          signalTextEl.classList.add('danger');
        } else {
          signalTextEl.textContent = `${stn || 'Signal at danger · '}${Math.round(sg.distance)} m`;
          signalTextEl.classList.add('danger');
        }
      }

      const px = s.passengers;
      paxCountEl.textContent = px.onboard;
      paxBarEl.style.width = `${Math.min(100, (px.onboard / px.capacity) * 100)}%`;
      paxDeltaEl.textContent = (px.alighted || px.boarded)
        ? `−${px.alighted}  +${px.boarded}`
        : '';

      const statusText = {
        'doors-open': '🚪 Doors open',
        'exchange': '🧳 Passengers boarding',
        'closing': '🚪 Doors closing',
        'ready': '✔ Doors closed — ready',
        'holding': '⏱ Holding at signal',
        'idle': 'In service'
      };
      paxStatusEl.textContent = statusText[px.phase];
      paxRowEl.classList.toggle('active', px.phase === 'doors-open' || px.phase === 'exchange');
      paxRowEl.classList.toggle('closing', px.phase === 'closing');
    }

    // --- Speed limit advisory (too fast / too slow) ---
    let advisoryState = 'ok';
    let advisoryCandidate = 'ok';
    let advisoryTimer = 0;
    const ADVISORY_DELAY_S = 1.2; // violation must persist this long before warning shows

    function updateSpeedAdvisory(dt) {
      const status = (!paused && routeSigns)
        ? routeSigns.getSpeedStatus(progress, direction, currentSpeedKmh)
        : null;

      if (!status || status.state === 'none') {
        limitRoundelEl.classList.add('hidden');
        speedWarningEl.className = '';
        speedReadoutEl.classList.remove('over', 'under');
        advisoryState = advisoryCandidate = 'ok';
        advisoryTimer = 0;
        return;
      }

      limitRoundelEl.classList.remove('hidden');
      limitReadoutEl.textContent = status.limitKmh;

      // Debounce so brief excursions / transitions don't flicker
      if (status.state === advisoryCandidate) {
        advisoryTimer += dt;
      } else {
        advisoryCandidate = status.state;
        advisoryTimer = 0;
      }
      if (status.state === 'ok' || advisoryTimer >= ADVISORY_DELAY_S) {
        advisoryState = status.state;
      }

      speedReadoutEl.classList.toggle('over', advisoryState === 'fast');
      speedReadoutEl.classList.toggle('under', advisoryState === 'slow');
      speedWarningEl.className = advisoryState === 'ok' ? '' : advisoryState;

      if (advisoryState === 'fast') {
        const target = Math.round(status.approaching === 'down' || status.approaching === 'stop'
          ? status.maxKmh / 1.1 : status.limitKmh);
        speedWarningTextEl.textContent = status.approaching === 'stop'
          ? 'Too fast — stop at signal'
          : `Too fast — limit ${target}`;
      } else if (advisoryState === 'slow') {
        speedWarningTextEl.textContent = `Too slow — limit ${status.limitKmh}`;
      }
    }

    function animate(now = 0) {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);

      let activeTunnel = null;

      if (trainCurve && !paused) {
        if (Math.abs(leverNormalized) > 0.12) {
          const rateKmhPerSec = leverNormalized > 0 ? 28 : 38;
          targetSpeedKmh = THREE.MathUtils.clamp(
            targetSpeedKmh + leverNormalized * rateKmhPerSec * dt,
            MIN_SPEED_KMH,
            MAX_SPEED_KMH
          );
          targetSpeedReadoutEl.textContent = Math.round(targetSpeedKmh);
        }

        const damping = targetSpeedKmh < currentSpeedKmh ? 2.4 : 1.6;
        currentSpeedKmh = THREE.MathUtils.damp(
          currentSpeedKmh,
          targetSpeedKmh,
          damping,
          dt
        );

        const speedMetresPerSecond = currentSpeedKmh / 3.6;
        const routeLength = trainCurve.getLength();

        if (routeLength > 0) {
          progress = wrapProgress(
            progress + (speedMetresPerSecond * dt / routeLength) * direction
          );
          suspensionDistance += speedMetresPerSecond * dt;
        }

        activeTunnel = getActiveTunnelAtT(progress);

        const pos = trainCurve.getPointAt(progress);
        const lookT = wrapProgress(progress + lastLookAhead * direction);
        const lookPt = trainCurve.getPointAt(lookT);

        const horizDist = Math.hypot(lookPt.x - pos.x, lookPt.z - pos.z);
        const gradePct = horizDist > 0.1 ? ((lookPt.y - pos.y) / horizDist) * 100 : 0;

        const tangentBefore = trainCurve
          .getTangentAt(wrapProgress(progress - 0.004 * direction))
          .multiplyScalar(direction)
          .normalize();
        const tangentAfter = trainCurve
          .getTangentAt(wrapProgress(progress + 0.004 * direction))
          .multiplyScalar(direction)
          .normalize();

        const crossY =
          tangentBefore.z * tangentAfter.x -
          tangentBefore.x * tangentAfter.z;
        const dot = THREE.MathUtils.clamp(tangentBefore.dot(tangentAfter), -1, 1);
        const headingChange = Math.atan2(crossY, dot);
        const targetBank = THREE.MathUtils.clamp(
          -headingChange * 5.5,
          -0.14,
          0.14
        );
        cameraBank = THREE.MathUtils.damp(cameraBank, targetBank, 3.0, dt);

        const suspension =
          Math.sin(suspensionDistance * 0.75) * 0.035 +
          Math.sin(suspensionDistance * 1.9) * 0.012;

        camera.position.set(
          pos.x,
          pos.y + EYE_HEIGHT + suspension,
          pos.z
        );
        camera.lookAt(
          lookPt.x,
          lookPt.y + EYE_HEIGHT * 0.9,
          lookPt.z
        );
        camera.rotateZ(cameraBank);

        const elevMeters = Math.round(pos.y);
        speedReadoutEl.textContent = Math.round(currentSpeedKmh);
        altimeterReadoutEl.textContent = elevMeters;
        gradeReadoutEl.textContent = `${gradePct >= 0 ? '+' : ''}${gradePct.toFixed(1)}%`;
        progressReadoutEl.textContent = `DIST ${(progress * 100).toFixed(1)}%`;

        speedBarEl.style.width = `${THREE.MathUtils.clamp((currentSpeedKmh / MAX_SPEED_KMH) * 100, 0, 100)}%`;
        const altNorm = THREE.MathUtils.clamp((elevMeters - 1000) / 750, 0, 1);
        altBarEl.style.width = `${altNorm * 100}%`;
        routeBarEl.style.width = `${progress * 100}%`;
        updateTransitProgress(progress);
        routeSigns?.update(progress, direction);
        updateSpeedAdvisory(dt);
        updateSignalHud(dt);

        if (now - lastMinimapUpdate > 80) {
          lastMinimapUpdate = now;
          const [lon, lat] = localToLonLat(pos.x, pos.z);
          updateMinimapPosition(lon, lat, progress);
        }
            } else if (paused) {
        if (trainCurve) activeTunnel = getActiveTunnelAtT(progress);
        controls.update();
      }

      // Update route signs
      routeSigns?.update(progress, direction);
      if (paused) updateSpeedAdvisory(dt);

      updateTunnelAtmosphere(dt, activeTunnel, progress);

      if (progress < 0.02) {
        firedEventIds.clear();
      }

      for (const item of ROUTE_EVENTS) {
        if (!firedEventIds.has(item.id) && Math.abs(progress - item.at) < 0.015) {
          firedEventIds.add(item.id);
          if (activeEvent) {
            activeEvent.dispose();
            activeEvent = null;
          }
          activeEvent = item.create();
          activeEvent.start({
            scene,
            camera,
            getGroundHeight,
            progress,
            speedKmh: currentSpeedKmh,
            direction
          });
          break;
        }
      }

      if (activeEvent && !paused) {
        const stillRunning = activeEvent.update(dt, {
          scene,
          camera,
          progress,
          speedKmh: currentSpeedKmh,
          direction
        });
        if (!stillRunning) {
          activeEvent = null;
        }
      }

      railAudio.update(currentSpeedKmh, paused, suspensionDistance, Boolean(activeTunnel));
      updateSunShadowFocus();
      renderer.render(scene, camera);
      weather.update(dt, { speedKmh: currentSpeedKmh, direction });
    }

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // --- Boot ---
    try {
      await loadMapterhornDEM();
      buildTerrainMesh();
      await loadGeoJSONFromUrl();
      try {
        await loadBuildingsFromUrl();
      } catch (buildingError) {
        console.warn('Building footprints could not be loaded:', buildingError);
      }
    } catch (err) {
      console.error('Startup error:', err);
    }

    window.triggerUfo = (side) => {
      if (activeEvent) {
        activeEvent.dispose();
      }
      activeEvent = new UfoFlybyEvent({ duration: 11, scale: 1.15, side });
      activeEvent.start({ scene, camera });
    };

    window.triggerBoulder = (side = -1) => {
      if (activeEvent) activeEvent.dispose();
      activeEvent = new RollingBoulderEvent({ radius: 4.5, duration: 12, side });
      activeEvent.start({ scene, camera, getGroundHeight });
    };
      
    animate();
