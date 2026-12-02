import { WeatherEffects } from './weather-effects.js';
import { UfoFlybyEvent } from './ufo-flyby.js';
import { RollingBoulderEvent } from './rolling-boulder.js';
import { BirdStrikeEvent } from './bird-strike.js';
import { LowCloudBankEvent } from './low-cloud-bank.js';
import { generateEventSchedule } from './event-schedule.js';
import { createRouteSigns } from './signs.js';
import { generateSpeedSigns } from './speed-plan.js';
import { createSwissBuildings } from './swiss-buildings.js';
import { createHeightfield, sampleHeight, sampleOriginalHeight, fitTrackToTerrain } from './terrain-fit.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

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
      // offsetAlongM moves the stop further along the line (direction of increasing distance)
      { name: 'CADERA', lon: 10.0566, lat: 46.3518, isHalt: true, offsetAlongM: 50 },
      { name: 'CAVAGLIA', lon: 10.046274, lat: 46.3642466, isHalt: false }
    ];

    // Every platform is the same length, so signals can sit at a consistent point
    // (the far end, as the train approaches) at every stop.
    const PLATFORM_LENGTH = 42;

    const routeProgressFillEl = document.getElementById('route-progress-fill');
    const routeTrainDotEl = document.getElementById('route-train-dot');
    const routeStationsEl = document.getElementById('route-stations');
    const tunnelBannerEl = document.getElementById('tunnel-banner');
    const tunnelNameLabelEl = document.getElementById('tunnelNameLabel');
    const tunnelExitLightEl = document.getElementById('tunnel-exit-light');
    tunnelExitLightEl.style.display = 'none';

    // --- Intro splash: shows loading progress, then waits for the player to start ---
    const splashEl = document.getElementById('splash');
    const splashBarEl = document.getElementById('splashBar');
    const splashStatusEl = document.getElementById('splashStatus');
    const splashStartBtn = document.getElementById('splashStart');
    // While true the simulation is frozen (dt = 0) so nothing happens behind the splash.
    let awaitingStart = true;

    function setSplashProgress(pct, text) {
      splashBarEl.style.width = `${pct}%`;
      splashStatusEl.textContent = text;
    }

    // Heavy loading steps block the main thread; yield a frame so the splash repaints first.
    const paintSplash = () => new Promise((resolve) => {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    });

    function setSplashReady(ok) {
      splashStartBtn.disabled = false;
      if (ok) {
        setSplashProgress(100, 'Ready');
        splashStartBtn.textContent = 'Start driving';
      } else {
        splashBarEl.style.width = '100%';
        splashStatusEl.textContent = 'Could not load the map data. Check your connection and reload.';
        splashStatusEl.classList.add('error');
        splashStartBtn.textContent = 'Reload';
        splashStartBtn.dataset.mode = 'reload';
      }
      splashStartBtn.focus();
    }

    splashStartBtn.addEventListener('click', () => {
      if (splashStartBtn.disabled || !awaitingStart) return;
      if (splashStartBtn.dataset.mode === 'reload') {
        location.reload();
        return;
      }
      awaitingStart = false;
      railAudio.init(); // the click is the user gesture browsers need for audio
      splashEl.classList.add('closing');
      setTimeout(() => splashEl.remove(), 700);
    });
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

    // Random events are scheduled per journey by event-schedule.js (between the fixed
    // station and tunnel events). These build the actual event objects.
    const EVENT_FACTORIES = {
      // ev.config (fixed events only) overrides the randomised defaults
      ufo: (ev) => new UfoFlybyEvent({
        duration: ev.config?.duration ?? 10 + Math.random() * 1.5,
        scale: ev.config?.scale ?? 1.0 + Math.random() * 0.15,
        side: ev.side
      }),
      boulder: (ev) => new RollingBoulderEvent({
        radius: ev.config?.radius ?? 4.2 + Math.random() * 0.6,
        duration: ev.config?.duration ?? 12,
        side: ev.side
      }),
      birds: (ev) => new BirdStrikeEvent({ duration: 10, count: 22, side: ev.side, spread: 8 }),
      cloud: (ev) => new LowCloudBankEvent(Math.random() < 0.5
        ? { duration: 14, puffCount: 148, bankWidth: 230, bankDepth: 100, heightOffset: 14,
            driftSpeed: 7.5, side: ev.side, maxOpacity: 0.44 }
        : { duration: 15, puffCount: 52, bankWidth: 250, bankDepth: 110, heightOffset: 18,
            driftSpeed: 6.5, side: ev.side, maxOpacity: 0.36 })
    };
    const EVENT_TRIGGER_WINDOW = 0.004; // how close (fraction of route) before an event fires

    // Hand-placed events that happen on every journey. The random events are scheduled
    // around them (they count towards the gap rule), so the early part of the line is lively.
    const FIXED_EVENTS = [
      { id: 'ufo-start', type: 'ufo', at: 0.05, side: 1, config: { duration: 11, scale: 1.15 } },
      { id: 'boulder-start-1', type: 'boulder', at: 0.07, side: -1, config: { radius: 4.2, duration: 12 } },
      { id: 'boulder-start-2', type: 'boulder', at: 0.18, side: -1, config: { radius: 4.2, duration: 12 } }
    ];

    let eventSchedule = { discrete: [], weather: [] };

    const firedEventIds = new Set();

    // --- Three.js Setup ---
    const DAY_SKY_HEX = 0x9ec5e6;
    const DAY_HAZE_HEX = 0xa8cce8;
    const TUNNEL_SKY_HEX = 0x030406;
    const DAY_SUN_INTENSITY = 2.0;
    const TUNNEL_SUN_INTENSITY = 0.0;
    const DAY_HEMI_INTENSITY = 0.95;
    const TUNNEL_HEMI_INTENSITY = 0.0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(DAY_SKY_HEX);
    scene.fog = new THREE.FogExp2(DAY_HAZE_HEX, 0.000105);

    const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 1, 25000);
    camera.position.set(0, 3200, 3500);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.localClippingEnabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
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

    const weatherSelectEl = document.getElementById('weatherSelect');
    // Scheduled rain/snow spells switch the weather on and off as the journey goes on.
    // If the player picks rain or snow themselves, it stays until they pick Clear.
    let manualWeather = false;
    let scheduledWeather = 'clear';
    weatherSelectEl.addEventListener('change', (e) => {
      manualWeather = e.target.value !== 'clear';
      weather.setWeather(e.target.value, 0.75);
    });

    function updateScheduledWeather(currentProgress) {
      let desired = 'clear';
      let intensity = 0.75;
      for (const spell of eventSchedule.weather) {
        if (currentProgress >= spell.from && currentProgress <= spell.to) {
          desired = spell.type;
          intensity = spell.intensity;
          break;
        }
      }
      if (desired === scheduledWeather) return;
      scheduledWeather = desired;
      if (manualWeather) return; // the player's choice wins
      weather.setWeather(desired, intensity);
      weatherSelectEl.value = desired;
    }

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
    const _dayHazeColor = new THREE.Color(DAY_HAZE_HEX);
    const _tunnelSkyColor = new THREE.Color(TUNNEL_SKY_HEX);
    const _exitWorldPos = new THREE.Vector3();
    const _exitProjected = new THREE.Vector3();
    let tunnelEnvBlend = 0;

    let lastScheduleProgress = 0;

    // Randomise this journey's events around the fixed stations and tunnels.
    function buildEventSchedule() {
      if (!trainCurve) return;
      eventSchedule = generateEventSchedule({
        routeLength: trainCurve.getLength(),
        stations: stationStops.map((s) => ({ t: s.t, name: s.name })),
        tunnels: tunnelSpans.map((s) => ({ tStart: s.tStart, tEnd: s.tEnd })),
        fixedEvents: FIXED_EVENTS
      });
      firedEventIds.clear();
      window.eventSchedule = eventSchedule; // handy for checking in the console
      const pct = (t) => `${(t * 100).toFixed(1)}%`;
      console.info(
        `[events] ${eventSchedule.discrete.length} events, ${eventSchedule.weather.length} weather spells, ` +
        `longest quiet stretch ${pct(eventSchedule.maxGap)}`,
        [...eventSchedule.discrete.map((e) => `${e.type} @ ${pct(e.at)}`),
         ...eventSchedule.weather.map((w) => `${w.type} ${pct(w.from)}-${pct(w.to)}`)]
      );
    }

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

    // --- Tunnel dimensions, interior lighting ---
    const TUNNEL_DIMS = {
      halfWidth: 2.8,
      wallHeight: 3.0,
      roofRise: 1.7,
      floorY: -0.34,      // matches the underside of the ballast
      archSegments: 14,
      ringSpacing: 1.5,
      lampSpacing: 10,    // metres between lamp pairs
      lampX: 2.35         // lamp offset from the centreline, on the arch
    };
    TUNNEL_DIMS.lampY = TUNNEL_DIMS.wallHeight + TUNNEL_DIMS.roofRise *
      Math.sqrt(1 - (TUNNEL_DIMS.lampX / TUNNEL_DIMS.halfWidth) ** 2) - 0.1;
    const TUNNEL_INTERIOR_HEMI = 0.5;   // daylight fill is reduced while inside
    const TUNNEL_LAMP_INTENSITY = 10;   // candela per light; raise/lower to taste
    const TUNNEL_LAMP_COLOR = 0xffd9a0;
    // A small fixed pool of real lights follows the train through the lamps.
    // They always exist (intensity 0 outside) so no shaders recompile on entry.
    const tunnelLamps = Array.from({ length: 3 }, () => {
      const light = new THREE.PointLight(TUNNEL_LAMP_COLOR, 0, 26, 2);
      scene.add(light);
      return light;
    });

    // --- Portal mouths: terrain is cut away where it passes through the tunnel ---
    // Terrain is a plain heightfield, so at a portal its surface ramps up through the
    // doorway and blocks the view into the tunnel. The terrain shader discards any
    // fragment inside the tunnel's cross-section behind each portal, so you look INTO
    // the mountain. The cut follows the real bore as a chain of short straight segments
    // (so it bends with a curved tunnel), runs only as deep as the hill needs, and never
    // past the middle of its own tunnel. Terrain beyond it stays and hides the bore.
    const TUNNEL_CUT_MAX = 48;         // total segments across all portals
    const TUNNEL_CUT_SEGMENT = 10;     // metres per straight segment
    const TUNNEL_CUT_MAX_DEPTH = 50;   // never cut deeper than this behind a portal
    const tunnelCutUniforms = {
      uCutCount: { value: 0 },
      uCutPoint: { value: Array.from({ length: TUNNEL_CUT_MAX }, () => new THREE.Vector3()) },
      // xyz = segment direction, w = segment length
      uCutDir: { value: Array.from({ length: TUNNEL_CUT_MAX }, () => new THREE.Vector4()) }
    };

    function addTunnelCutSegment(from, to) {
      const u = tunnelCutUniforms;
      const k = u.uCutCount.value;
      if (k >= TUNNEL_CUT_MAX) {
        console.warn('Too many tunnel cut-out segments; a portal may show a sliver of terrain');
        return;
      }
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dz = to.z - from.z;
      const len = Math.hypot(dx, dy, dz);
      if (len < 0.5) return;
      u.uCutPoint.value[k].copy(from);
      u.uCutDir.value[k].set(dx / len, dy / len, dz / len, len);
      u.uCutCount.value = k + 1;
    }

    function patchTerrainForTunnelMouths(shader) {
      Object.assign(shader.uniforms, tunnelCutUniforms);
      // Cross-section slightly larger than the bore so no thin sliver of terrain is left
      const hw = (TUNNEL_DIMS.halfWidth + 0.25).toFixed(3);
      const rise = (TUNNEL_DIMS.roofRise + 0.35).toFixed(3);
      const wall = TUNNEL_DIMS.wallHeight.toFixed(3);
      const floor = TUNNEL_DIMS.floorY.toFixed(3);

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vMouthWorld;')
        .replace('#include <begin_vertex>',
          '#include <begin_vertex>\nvMouthWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vMouthWorld;
uniform int uCutCount;
uniform vec3 uCutPoint[${TUNNEL_CUT_MAX}];
uniform vec4 uCutDir[${TUNNEL_CUT_MAX}];`)
        .replace('void main() {', `void main() {
  for (int i = 0; i < ${TUNNEL_CUT_MAX}; i++) {
    if (i >= uCutCount) break;
    vec3 rel = vMouthWorld - uCutPoint[i];
    if (dot(rel, rel) > 400.0) continue;
    vec3 dir = uCutDir[i].xyz;
    float along = dot(rel, dir);
    if (along < -0.02 || along > uCutDir[i].w + 0.3) continue;
    vec3 lat = normalize(cross(vec3(0.0, 1.0, 0.0), dir));
    vec3 vert = cross(dir, lat);
    float side = abs(dot(rel, lat));
    float up = dot(rel, vert);
    if (side >= ${hw} || up <= ${floor}) continue;
    if (up <= ${wall} || (up - ${wall}) < ${rise} * sqrt(max(0.0, 1.0 - (side * side) / (${hw} * ${hw})))) discard;
  }`);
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
        scene.fog.color.copy(_dayHazeColor);
        scene.fog.density = 0.000105;
      }
      sun.intensity = DAY_SUN_INTENSITY;
      hemiLight.intensity = THREE.MathUtils.lerp(DAY_HEMI_INTENSITY, TUNNEL_INTERIOR_HEMI, tunnelEnvBlend);

      const label = activeTunnel?.name || 'TUNNEL';
      if (activeTunnel) {
        tunnelNameLabelEl.textContent = label;
        tunnelBannerEl.classList.add('active');
      } else {
        tunnelBannerEl.classList.remove('active');
      }

      // The bore stays visible at all times (hidden by the terrain except through
      // the portals). The lamp pool follows the train while it is inside.
      for (let i = 0; i < tunnelLamps.length; i++) {
        const lamp = tunnelLamps[i];
        if (activeTunnel?.lampCentres?.length) {
          const s = THREE.MathUtils.clamp(currentT - activeTunnel.tStart, 0, activeTunnel.tEnd - activeTunnel.tStart)
            * (activeTunnel.length / Math.max(1e-6, activeTunnel.tEnd - activeTunnel.tStart));
          const last = activeTunnel.lampCentres.length - 1;
          const idx = THREE.MathUtils.clamp(Math.floor(s / activeTunnel.lampSpacing) + i - 1, 0, last);
          lamp.position.copy(activeTunnel.lampCentres[idx]);
          lamp.userData.lampIndex = idx;
        }
        // avoid stacking two lights on one lamp at the tunnel ends
        const duplicate = i > 0 && lamp.userData.lampIndex === tunnelLamps[i - 1].userData.lampIndex;
        lamp.intensity = duplicate ? 0 : TUNNEL_LAMP_INTENSITY * tunnelEnvBlend;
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

    function hash2D(ix, iz) {
      let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    function valueNoise2D(x, z) {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      const fx = x - ix;
      const fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx);
      const uz = fz * fz * (3 - 2 * fz);

      const a = hash2D(ix, iz);
      const b = hash2D(ix + 1, iz);
      const c = hash2D(ix, iz + 1);
      const d = hash2D(ix + 1, iz + 1);

      return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
    }

    function fbm2D(x, z) {
      return (
        0.6 * valueNoise2D(x, z) +
        0.28 * valueNoise2D(x * 2.13 + 11.7, z * 2.13 - 5.3) +
        0.12 * valueNoise2D(x * 4.31 - 19.1, z * 4.31 + 17.4)
      );
    }

    function computeBakedSunAndAO(hf) {
      const { cols, rows, x0, z0, stepX, stepZ, heights } = hf;
      const factor = new Float32Array(cols * rows);

      const sunDir = SUN_OFFSET.clone().normalize();
      const horizLen = Math.hypot(sunDir.x, sunDir.z) || 1;
      const stepDist = Math.max(stepX, stepZ) * 1.25;
      const maxMarchDist = 2600;
      const steps = Math.ceil(maxMarchDist / stepDist);

      for (let iz = 0; iz < rows; iz++) {
        const vz = z0 + iz * stepZ;
        for (let ix = 0; ix < cols; ix++) {
          const idx = iz * cols + ix;
          const vx = x0 + ix * stepX;
          const h0 = heights[idx];

          // 1. Ray-march toward the sun across the heightfield
          let occluded = 0;
          for (let s = 1; s <= steps; s++) {
            const dist = s * stepDist;
            const sx = vx + (sunDir.x / horizLen) * dist;
            const sz = vz + (sunDir.z / horizLen) * dist;
            if (sx < x0 || sx > x0 + (cols - 1) * stepX || sz < z0 || sz > z0 + (rows - 1) * stepZ) {
              break;
            }
            const rayH = h0 + sunDir.y * dist;
            const terrH = sampleHeight(hf, sx, sz, heights);
            const diff = terrH - rayH;
            if (diff > 0) {
              occluded = Math.max(occluded, THREE.MathUtils.clamp(diff / 28, 0, 1));
              if (occluded >= 0.92) break;
            }
          }

          // 2. Cheap local valley / concavity ambient occlusion
          const r1 = 18;
          const r2 = 55;
          const avgNear = (
            sampleHeight(hf, vx + r1, vz, heights) +
            sampleHeight(hf, vx - r1, vz, heights) +
            sampleHeight(hf, vx, vz + r1, heights) +
            sampleHeight(hf, vx, vz - r1, heights)
          ) * 0.25;
          const avgMid = (
            sampleHeight(hf, vx + r2, vz + r2, heights) +
            sampleHeight(hf, vx - r2, vz + r2, heights) +
            sampleHeight(hf, vx + r2, vz - r2, heights) +
            sampleHeight(hf, vx - r2, vz - r2, heights)
          ) * 0.25;

          const hollow = Math.max(0, (avgNear - h0) * 0.014 + (avgMid - h0) * 0.006);
          const ao = THREE.MathUtils.clamp(1 - hollow, 0.72, 1.0);
          const sunFactor = 1 - occluded * 0.52;

          factor[idx] = THREE.MathUtils.clamp(sunFactor * ao, 0.36, 1.05);
        }
      }

      return factor;
    }

    function applyTerrainColorsAndShadows() {
      if (!terrainGeometry || !terrainField) return;

      const hf = terrainField;
      const { cols, rows, x0, z0, stepX, stepZ, heights, original } = hf;
      const pos = terrainGeometry.attributes.position;
      const colAttr = terrainGeometry.attributes.color;
      const lightFactor = computeBakedSunAndAO(hf);

      const valleyGrass = new THREE.Color(0x3a6b35);
      const subalpineGrass = new THREE.Color(0x588157);
      const screeColor = new THREE.Color(0x7d7970);
      const rockColor = new THREE.Color(0x6e6b64);
      const snowColor = new THREE.Color(0xf1f5f9);
      const gravelColor = new THREE.Color(0x77736b);
      const c = new THREE.Color();

      for (let iz = 0; iz < rows; iz++) {
        const vz = z0 + iz * stepZ;
        const ixPrev = Math.max(0, iz - 1);
        const ixNext = Math.min(rows - 1, iz + 1);
        const dzSpan = Math.max(1e-4, (ixNext - ixPrev) * stepZ);

        for (let ix = 0; ix < cols; ix++) {
          const idx = iz * cols + ix;
          const vx = x0 + ix * stepX;
          const elev = heights[idx];

          const xL = Math.max(0, ix - 1);
          const xR = Math.min(cols - 1, ix + 1);
          const dxSpan = Math.max(1e-4, (xR - xL) * stepX);

          const dhdx = (heights[iz * cols + xR] - heights[iz * cols + xL]) / dxSpan;
          const dhdz = (heights[ixNext * cols + ix] - heights[ixPrev * cols + ix]) / dzSpan;
          const slope = Math.hypot(dhdx, dhdz);

          const nBroad = fbm2D(vx * 0.0022, vz * 0.0022);
          const nFine = fbm2D(vx * 0.015 + 4.2, vz * 0.015 - 9.1);

          // Smooth elevation blend from valley meadow to subalpine pasture
          const tMeadow = THREE.MathUtils.smoothstep(elev + (nBroad - 0.5) * 140, 1100, 1750);
          c.copy(valleyGrass).lerp(subalpineGrass, tMeadow);

          // Scree / alpine debris blend before full rock & snow
          const screeBand = THREE.MathUtils.smoothstep(elev + (nBroad - 0.5) * 180, 1750, 2200);
          c.lerp(screeColor, screeBand * 0.65);

          // Steep slopes shed soil and grass in favour of rock
          const rockSlope = THREE.MathUtils.smoothstep(slope, 0.32, 0.78);
          c.lerp(rockColor, THREE.MathUtils.clamp(rockSlope + screeBand * 0.25, 0, 1));

          // Noisy snowline, reduced on steep faces where snow slides off
          const snowLine = 2320 + (nBroad - 0.5) * 220 + (nFine - 0.5) * 65;
          const slopeSnowSuppress = 1 - THREE.MathUtils.smoothstep(slope, 0.45, 0.95) * 0.75;
          const snowAmount = THREE.MathUtils.smoothstep(elev, snowLine - 110, snowLine + 110) * slopeSnowSuppress;
          c.lerp(snowColor, snowAmount);

          // Gravel tint where fitTrackToTerrain carved or filled the formation
          const carveDelta = Math.abs(heights[idx] - original[idx]);
          if (carveDelta > 0.04) {
            const gravelMix = THREE.MathUtils.clamp((carveDelta - 0.04) / 0.6, 0, 1) * 0.85;
            c.lerp(gravelColor, gravelMix);
          }

          // Apply baked sun & AO
          const shade = lightFactor[idx];
          c.r *= shade;
          c.g *= shade;
          c.b *= shade;

          colAttr.setXYZ(idx, c.r, c.g, c.b);
          pos.setY(idx, elev);
        }
      }

      pos.needsUpdate = true;
      colAttr.needsUpdate = true;
      terrainGeometry.computeVertexNormals();
      terrainGeometry.computeBoundingBox();
      terrainGeometry.computeBoundingSphere();
    }

    function refreshTerrainMesh() {
      applyTerrainColorsAndShadows();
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

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i) + centerX;
        const vz = pos.getZ(i) + centerZ;
        const [lon, lat] = localToLonLat(vx, vz);

        const elev = getElevationAtLonLat(lon, lat);
        pos.setXYZ(i, vx, elev, vz);
        heights[i] = elev;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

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

      applyTerrainColorsAndShadows();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02
      });
      terrainMeshMaterial = mat;
      mat.onBeforeCompile = patchTerrainForTunnelMouths;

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

    let swissBuildings = null;

    function getBuildingDetail(x, z) {
      if (!trainCurve) return 1;
      const pts = trainCurve.getSpacedPoints(120);
      let minDistSq = Infinity;
      for (const pt of pts) {
        const d2 = (pt.x - x) ** 2 + (pt.z - z) ** 2;
        if (d2 < minDistSq) minDistSq = d2;
      }
      if (minDistSq < 180 * 180) return 2;
      if (minDistSq < 650 * 650) return 1;
      return 0;
    }

    async function loadBuildingsFromUrl() {
      const response = await fetch(BUILDINGS_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status} fetching building footprints`);
      const geojson = await response.json();
      const features = geojson.type === 'FeatureCollection' ? geojson.features : [geojson];

      swissBuildings?.dispose();
      buildingGroup.clear();

      swissBuildings = createSwissBuildings({
        THREE,
        getGround: getGroundHeight,
        project: lonLatToLocal,
        detailAt: getBuildingDetail
      });

      let added = 0;
      const MAX_BUILDINGS = 12000;

      for (let fIdx = 0; fIdx < features.length && added < MAX_BUILDINGS; fIdx++) {
        const feature = features[fIdx];
        if (!feature.geometry) continue;
        const props = feature.properties || {};

        const polygons = feature.geometry.type === 'Polygon'
          ? [feature.geometry.coordinates]
          : feature.geometry.type === 'MultiPolygon'
            ? feature.geometry.coordinates
            : [];

        for (let pIdx = 0; pIdx < polygons.length && added < MAX_BUILDINGS; pIdx++) {
          const rings = polygons[pIdx];
          const outer = rings && rings[0];
          if (!outer || outer.length < 4) continue;

          let lonSum = 0, latSum = 0;
          for (const [lon, lat] of outer) {
            lonSum += lon;
            latSum += lat;
          }
          const lon = lonSum / outer.length;
          const lat = latSum / outer.length;
          if (lon < BOUNDS.west || lon > BOUNDS.east || lat < BOUNDS.south || lat > BOUNDS.north) continue;

          const id = feature.id ?? props['@id'] ?? props.id ?? `${fIdx}-${pIdx}`;
          if (swissBuildings.add(rings, props, id)) {
            added++;
          }
        }
      }

      const triangles = swissBuildings.build(buildingGroup);
      console.info(`Built ${added} Swiss buildings (${triangles} triangles).`);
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

    // Half-window (in dense points, ~8 m each) used to smooth the track's height
    // profile. Larger = gentler gradients but bigger cuts and fills in the terrain.
    const TRACK_PROFILE_SMOOTH_POINTS = 6;

    // Walk `metres` further along the track (increasing index) from the point nearest
    // `target`, returning the ground-plane position reached.
    function advanceAlongPolyline(points, target, metres) {
      let nearest = 0;
      let nearestD2 = Infinity;
      for (let i = 0; i < points.length; i++) {
        const d2 = (points[i].x - target.x) ** 2 + (points[i].z - target.z) ** 2;
        if (d2 < nearestD2) {
          nearestD2 = d2;
          nearest = i;
        }
      }
      let remaining = metres;
      for (let i = nearest; i < points.length - 1 && remaining > 0; i++) {
        const a = points[i];
        const b = points[i + 1];
        const seg = Math.hypot(b.x - a.x, b.z - a.z);
        if (seg >= remaining) {
          const f = remaining / seg;
          return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
        }
        remaining -= seg;
      }
      const last = points[points.length - 1];
      return { x: last.x, z: last.z };
    }

    function smoothTrackProfile(points, radius, passes) {
      const n = points.length;
      if (n < 3 || radius < 1) return;
      for (let pass = 0; pass < passes; pass++) {
        const src = points.map((p) => p.y);
        for (let i = 1; i < n - 1; i++) {
          // window shrinks symmetrically near the ends so they stay anchored
          const r = Math.min(radius, i, n - 1 - i);
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += src[i + k];
          points[i].y = sum / (2 * r + 1);
        }
      }
    }

    function buildTrackFromGeoJSON(geojson) {
      trackGroup.clear();
      tunnelGroup.clear();
      tunnelCutUniforms.uCutCount.value = 0;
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

      // Real railways keep gentle, continuous gradients. The DEM is lumpy, so smooth
      // the vertical profile first; the terrain is then cut and filled to this
      // smoother line (rather than the track riding every bump in the ground).
      smoothTrackProfile(dense, TRACK_PROFILE_SMOOTH_POINTS, 2);

      // Where each station sits on the ground (after any along-the-line offset). Used
      // both to level the terrain for it and to place its platform.
      const stationTargets = STATIONS.map((s) => {
        const p = lonLatToLocal(s.lon, s.lat);
        return s.offsetAlongM ? advanceAlongPolyline(dense, p, s.offsetAlongM) : p;
      });

      if (terrainField) {
        // Smooth the profile, level a formation into the terrain along the track
        // (wider at stations), then snap the track to the mesh that is drawn.
        const fit = fitTrackToTerrain(terrainField, dense, stationTargets);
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

      // ------------------------------------------------------------------
      // Tunnels: closed, lit bore with a solid floor, plus portal headwalls
      // that are fitted to the terrain around each mouth.
      // ------------------------------------------------------------------
      // Cross-section, left floor edge -> up the left wall -> over the arch ->
      // down the right wall. The ring closes along the floor (last -> first).
      const tunnelProfile = (() => {
        const { halfWidth: hw, wallHeight: wh, roofRise: rr, floorY, archSegments: n } = TUNNEL_DIMS;
        const pts = [[-hw, floorY], [-hw, wh]];
        for (let a = 1; a < n; a++) {
          const angle = Math.PI - (a / n) * Math.PI;
          pts.push([Math.cos(angle) * hw, wh + Math.sin(angle) * rr]);
        }
        pts.push([hw, wh], [hw, floorY]);
        return pts;
      })();

      const boreWallBase = new THREE.Color(0x8a94a0);
      const boreFloorBase = new THREE.Color(0x5a5f66);
      const boreLampWarm = new THREE.Color(1.0, 0.82, 0.55);
      const boreInteriorMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
      // Outer skin: only visible where the roof pokes out of the hillside, so it
      // reads as a concrete tunnel hood instead of a dark hole in the ground.
      const boreExteriorMat = new THREE.MeshStandardMaterial({ color: 0x6a6e74, roughness: 0.95, metalness: 0.0 });
      const fixtureGeometry = new THREE.BoxGeometry(0.16, 0.1, 1.1);
      const fixtureMaterial = new THREE.MeshBasicMaterial({ color: 0xfff3d6 });
      let glowTexture = null;

      function getGlowTexture() {
        if (glowTexture) return glowTexture;
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,240,205,1)');
        grad.addColorStop(0.25, 'rgba(255,214,150,0.55)');
        grad.addColorStop(1, 'rgba(255,200,120,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        glowTexture = new THREE.CanvasTexture(c);
        glowTexture.colorSpace = THREE.SRGBColorSpace;
        return glowTexture;
      }

      function createTunnelBore(tStart, tEnd) {
        const { floorY, ringSpacing, lampSpacing: targetSpacing, lampX, lampY } = TUNNEL_DIMS;
        const length = Math.max(1, routeLength * (tEnd - tStart));
        const steps = Math.max(8, Math.ceil(length / ringSpacing));
        const lampCount = Math.max(1, Math.floor(length / targetSpacing));
        const lampSpacing = length / lampCount;
        const ringSize = tunnelProfile.length;

        // Light pooling baked into vertex colours: lamps sit on both sides of the
        // arch, so the roof and walls brighten around each pair and fade between.
        const lampGlow = (x, y, s) => {
          const k0 = Math.floor(s / lampSpacing);
          let g = 0;
          for (let k = k0 - 1; k <= k0 + 1; k++) {
            if (k < 0 || k >= lampCount) continue;
            const ds = s - (k + 0.5) * lampSpacing;
            for (const side of [-1, 1]) {
              const dx = x - side * lampX;
              const dy = y - lampY;
              g += 1 / (1 + (dx * dx + dy * dy + ds * ds) / 9);
            }
          }
          return g;
        };

        const positions = [];
        const colors = [];
        const indices = [];
        const color = new THREE.Color();

        for (let step = 0; step <= steps; step++) {
          const s = (length * step) / steps;
          const frame = routeFrame(tStart + ((tEnd - tStart) * step) / steps);
          for (const [side, height] of tunnelProfile) {
            const world = frame.point.clone()
              .addScaledVector(frame.lateral, side)
              .addScaledVector(frame.vertical, height);
            positions.push(world.x, world.y, world.z);

            const glow = lampGlow(side, height, s);
            color.copy(height <= floorY + 0.01 ? boreFloorBase : boreWallBase);
            color.multiplyScalar(Math.min(1.5, 0.16 + glow));
            color.lerp(boreLampWarm, Math.min(0.3, glow * 0.2));
            colors.push(color.r, color.g, color.b);
          }
        }

        for (let step = 0; step < steps; step++) {
          for (let j = 0; j < ringSize; j++) {
            const jn = (j + 1) % ringSize; // last segment is the floor
            const a = step * ringSize + j;
            const b = (step + 1) * ringSize + j;
            const c = (step + 1) * ringSize + jn;
            const d = step * ringSize + jn;
            indices.push(a, b, d, b, c, d);
          }
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();

        const group = new THREE.Group();

        const interior = new THREE.Mesh(geometry, boreInteriorMat);
        interior.castShadow = true; // roof and walls keep the sun off the track
        group.add(interior);

        const exterior = new THREE.Mesh(geometry, boreExteriorMat);
        group.add(exterior);

        // Lamp fixtures, glow halos and the centre points the real lights use.
        const fixtures = new THREE.InstancedMesh(fixtureGeometry, fixtureMaterial, lampCount * 2);
        const glowPositions = new Float32Array(lampCount * 2 * 3);
        const lampCentres = [];
        const basis = new THREE.Matrix4();
        const quat = new THREE.Quaternion();
        const unit = new THREE.Vector3(1, 1, 1);
        const matrix = new THREE.Matrix4();

        for (let k = 0; k < lampCount; k++) {
          const frame = routeFrame(tStart + ((k + 0.5) * lampSpacing) / routeLength);
          basis.makeBasis(frame.lateral, frame.vertical, frame.tangent);
          quat.setFromRotationMatrix(basis);
          lampCentres.push(frame.point.clone().addScaledVector(frame.vertical, lampY - 0.2));

          [-1, 1].forEach((side, n) => {
            const pos = frame.point.clone()
              .addScaledVector(frame.lateral, side * lampX)
              .addScaledVector(frame.vertical, lampY);
            matrix.compose(pos, quat, unit);
            fixtures.setMatrixAt(k * 2 + n, matrix);

            // halo sits just inside the fixture so it is not buried in the roof
            pos.addScaledVector(frame.lateral, -side * 0.12).addScaledVector(frame.vertical, -0.1);
            glowPositions.set([pos.x, pos.y, pos.z], (k * 2 + n) * 3);
          });
        }
        fixtures.instanceMatrix.needsUpdate = true;
        fixtures.computeBoundingSphere();
        group.add(fixtures);

        const glowGeometry = new THREE.BufferGeometry();
        glowGeometry.setAttribute('position', new THREE.BufferAttribute(glowPositions, 3));
        const glow = new THREE.Points(glowGeometry, new THREE.PointsMaterial({
          map: getGlowTexture(),
          color: 0xffd9a0,
          size: 2.2,
          sizeAttenuation: true,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false
        }));
        group.add(glow);

        return { group, length, lampSpacing, lampCentres };
      }

      const portalWallMat = new THREE.MeshStandardMaterial({
        color: 0x666a70, roughness: 0.93, flatShading: true, side: THREE.DoubleSide
      });
      const portalTrimMat = new THREE.MeshStandardMaterial({
        color: 0x8d8f92, roughness: 0.88, flatShading: true, side: THREE.DoubleSide
      });

      function pushQuad(pos, idx, a, b, c, d) {
        const o = pos.length / 3;
        for (const v of [a, b, c, d]) pos.push(v.x, v.y, v.z);
        idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }

      function meshFrom(pos, idx, material) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, material);
        mesh.receiveShadow = true;
        return mesh;
      }

      // The portal is a headwall slab perpendicular to the track. Its top edge
      // follows the ground sampled across the slab, so it is always flush with the
      // hillside, and it is pushed several metres into the hill so nothing floats.
      // The opening matches the bore profile exactly, and a stone surround is
      // added around it.
      function createPortalHeadwall(tPortal, inwardSign) {
        const frame = routeFrame(tPortal);
        const inward = frame.tangent.clone().multiplyScalar(inwardSign);
        const { halfWidth: hw, wallHeight: wh, roofRise: rr, floorY } = TUNNEL_DIMS;
        const baseY = frame.point.y;
        const W = 15;            // half-width of the slab
        const depth = 3.5;       // how far it runs into the hill
        const coping = 0.7;      // how far the top stands above the ground
        const trimW = 0.6;       // width of the arch surround
        const trimOut = 0.22;    // how far the surround stands proud of the face
        const colStep = 1.5;
        const minTop = wh + rr + trimW + 0.9;

        const local = (x, y, d) => frame.point.clone()
          .addScaledVector(frame.lateral, x)
          .addScaledVector(frame.vertical, y)
          .addScaledVector(inward, d);
        const groundY = (x, d) => {
          const p = frame.point.clone()
            .addScaledVector(frame.lateral, x)
            .addScaledVector(inward, d);
          return getTerrainHeight(p.x, p.z) - baseY;
        };

        const outerXs = [];
        for (let x = hw + colStep; x < W; x += colStep) outerXs.push(x);
        outerXs.push(W);
        const archPts = tunnelProfile.slice(1, -1); // (-hw,wh) ... (hw,wh)
        const xs = [
          ...outerXs.slice().reverse().map((x) => -x),
          ...archPts.map((p) => p[0]),
          ...outerXs
        ];
        const holeTop = [
          ...outerXs.map(() => null),
          ...archPts.map((p) => p[1]),
          ...outerXs.map(() => null)
        ];

        const cols = xs.map((x) => {
          const front = groundY(x, 0);
          const frontMax = Math.max(front, groundY(x, -1.0));
          const outside = Math.min(groundY(x, -3), groundY(x, -6));
          const back = groundY(x, depth);
          return {
            yb: Math.min(front, outside, floorY) - 1.5,
            topF: Math.max(frontMax + coping, minTop),
            topB: Math.max(back + coping, minTop)
          };
        });

        const wallPos = [];
        const wallIdx = [];
        const addFace = (dist, key) => {
          for (let i = 0; i < xs.length - 1; i++) {
            const x0 = xs[i];
            const x1 = xs[i + 1];
            if (holeTop[i] !== null && holeTop[i + 1] !== null) {
              // above the opening
              pushQuad(wallPos, wallIdx,
                local(x0, holeTop[i], dist), local(x1, holeTop[i + 1], dist),
                local(x1, cols[i + 1][key], dist), local(x0, cols[i][key], dist));
              // below the floor
              pushQuad(wallPos, wallIdx,
                local(x0, cols[i].yb, dist), local(x1, cols[i + 1].yb, dist),
                local(x1, floorY, dist), local(x0, floorY, dist));
            } else {
              pushQuad(wallPos, wallIdx,
                local(x0, cols[i].yb, dist), local(x1, cols[i + 1].yb, dist),
                local(x1, cols[i + 1][key], dist), local(x0, cols[i][key], dist));
            }
          }
        };
        addFace(0, 'topF');
        addFace(depth, 'topB');

        for (let i = 0; i < xs.length - 1; i++) {
          pushQuad(wallPos, wallIdx,
            local(xs[i], cols[i].topF, 0), local(xs[i + 1], cols[i + 1].topF, 0),
            local(xs[i + 1], cols[i + 1].topB, depth), local(xs[i], cols[i].topB, depth));
        }
        for (const i of [0, xs.length - 1]) {
          pushQuad(wallPos, wallIdx,
            local(xs[i], cols[i].yb, 0), local(xs[i], cols[i].topF, 0),
            local(xs[i], cols[i].topB, depth), local(xs[i], cols[i].yb, depth));
        }

        // Stone surround following the arch.
        const outerOf = ([x, y]) => (y <= wh + 1e-6
          ? [Math.sign(x) * (Math.abs(x) + trimW), y]
          : [(x * (hw + trimW)) / hw, wh + ((y - wh) * (rr + trimW)) / rr]);
        const trimPos = [];
        const trimIdx = [];
        for (let j = 0; j < tunnelProfile.length - 1; j++) {
          const [ax, ay] = tunnelProfile[j];
          const [bx, by] = tunnelProfile[j + 1];
          const [oax, oay] = outerOf(tunnelProfile[j]);
          const [obx, oby] = outerOf(tunnelProfile[j + 1]);
          pushQuad(trimPos, trimIdx,
            local(ax, ay, -trimOut), local(bx, by, -trimOut),
            local(obx, oby, -trimOut), local(oax, oay, -trimOut));
          pushQuad(trimPos, trimIdx,
            local(ax, ay, -trimOut), local(bx, by, -trimOut),
            local(bx, by, 0), local(ax, ay, 0));
          pushQuad(trimPos, trimIdx,
            local(oax, oay, -trimOut), local(obx, oby, -trimOut),
            local(obx, oby, 0), local(oax, oay, 0));
        }

        const portal = new THREE.Group();
        portal.add(meshFrom(wallPos, wallIdx, portalWallMat));
        portal.add(meshFrom(trimPos, trimIdx, portalTrimMat));
        return portal;
      }

      // If the hillside covers the mouth, slide the portal out along the track
      // (up to ~24 m) to where the ground drops to track level, so the opening
      // is never buried. The bore is extended to match.
      function findPortalT(tEdge, outwardSign) {
        const stepT = 1.5 / routeLength;
        for (let k = 0; k <= 16; k++) {
          const t = THREE.MathUtils.clamp(tEdge + outwardSign * k * stepT, 0, 1);
          const f = routeFrame(t);
          if (getTerrainHeight(f.point.x, f.point.z) <= f.point.y + 0.8) return t;
          if (t <= 0 || t >= 1) break;
        }
        return tEdge;
      }

      // Build the terrain cut for one portal: segments following the bore inward from
      // the portal, stopping once the hill fully covers the bore or at the tunnel's
      // midpoint, whichever comes first.
      function registerPortalCut(tPortal, inwardSign, tunnelLength) {
        const { halfWidth: hw, wallHeight: wh, roofRise: rr } = TUNNEL_DIMS;
        const roofTop = wh + rr;
        const maxDepth = Math.min(TUNNEL_CUT_MAX_DEPTH, tunnelLength / 2 + 4);
        const steps = Math.max(2, Math.ceil(maxDepth / TUNNEL_CUT_SEGMENT));
        const stepT = (inwardSign * TUNNEL_CUT_SEGMENT) / routeLength;

        const hillCoversBore = (frame) => [-0.9 * hw, 0, 0.9 * hw].every((x) => {
          const px = frame.point.x + frame.lateral.x * x;
          const pz = frame.point.z + frame.lateral.z * x;
          return getTerrainHeight(px, pz) - frame.point.y > roofTop + 1.5;
        });

        const frames = [routeFrame(tPortal)];
        for (let k = 1; k <= steps; k++) {
          const frame = routeFrame(THREE.MathUtils.clamp(tPortal + k * stepT, 0, 1));
          frames.push(frame);
          if (k >= 2 && hillCoversBore(frame)) break;
        }
        for (let k = 0; k < frames.length - 1; k++) {
          addTunnelCutSegment(frames[k].point, frames[k + 1].point);
        }
      }

      for (const run of rawRuns) {
        const tA = findClosestCurveT(rawPoints[run.startIdx]);
        const tB = findClosestCurveT(rawPoints[run.endIdx]);
        const tRawStart = Math.min(tA, tB);
        const tRawEnd = Math.max(tA, tB);
        if ((tRawEnd - tRawStart) * routeLength < 3) continue; // a single flagged point is not a tunnel

        const tStart = findPortalT(tRawStart, -1);
        const tEnd = findPortalT(tRawEnd, 1);

        const entryFrame = routeFrame(tStart);
        const exitFrame = routeFrame(tEnd);

        tunnelGroup.add(createPortalHeadwall(tStart, 1));
        tunnelGroup.add(createPortalHeadwall(tEnd, -1));

        const bore = createTunnelBore(tStart, tEnd);
        tunnelGroup.add(bore.group);

        registerPortalCut(tStart, 1, bore.length);
        registerPortalCut(tEnd, -1, bore.length);

        tunnelSpans.push({
          name: run.name,
          tStart,
          tEnd,
          startPoint: entryFrame.point.clone(),
          startTangent: entryFrame.tangent.clone(),
          endPoint: exitFrame.point.clone(),
          endTangent: exitFrame.tangent.clone(),
          shell: bore.group,
          length: bore.length,
          lampSpacing: bore.lampSpacing,
          lampCentres: bore.lampCentres
        });
      }

      function addStation(name, target, isHalt = false) {
        const bestT = findClosestCurveT(target);

        stationStops.push({ name, t: bestT, isHalt, el: null, platformLength: PLATFORM_LENGTH });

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

        const platformLen = PLATFORM_LENGTH;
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
      STATIONS.forEach((s, idx) => addStation(s.name, stationTargets[idx], s.isHalt));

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
      camForwardReady = false;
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

  // Station centres (t along the curve) and the shared platform length in metres,
  // so signals can be placed relative to the platforms.
  const signStations = stationStops.map((s) => ({
    name: s.name,
    t: s.t,
    isHalt: s.isHalt,
    platformLength: s.platformLength
  }));

  // Speed limits are generated from the track itself: 40 km/h through stations and tunnels,
  // lower limits for tight curves, and gradually higher limits further from those slow points.
  let speedPlan = null;
  try {
    const planLength = trainCurve.getLength();
    speedPlan = generateSpeedSigns({
      routeLength: planLength,
      getTangent: (metres) => trainCurve.getTangentAt(THREE.MathUtils.clamp(metres / planLength, 0, 1)),
      stations: signStations.map((s) => ({ name: s.name, t: s.t })),
      tunnels: tunnelSpans.map((s) => ({ tStart: s.tStart, tEnd: s.tEnd }))
    });
    window.speedPlan = speedPlan; // inspect in the console; window.printSpeedSigns() prints a static array
    window.printSpeedSigns = () => console.log(speedPlan.signs.map((s) => {
      const fields = Object.entries(s).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : JSON.stringify(v)}`);
      return `  { ${fields.join(', ')} },`;
    }).join('\n'));
    const share = Object.entries(speedPlan.stats.share)
      .map(([kmh, f]) => `${kmh}: ${(f * 100).toFixed(0)}%`).join(', ');
    console.info(`[speed plan] ${speedPlan.signs.length} signs; share of route by limit - ${share}`);
  } catch (err) {
    console.warn('Speed plan could not be generated; using the built-in sign list:', err);
  }

  routeSigns = createRouteSigns({
    THREE,
    scene,
    trainCurve,
    getGroundHeight,
    stations: signStations,
    // undefined falls back to the hand-typed MANUAL_SIGNS in signs.js
    manualSigns: speedPlan?.signs,
    options: { advisory: speedPlan?.advisory }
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
    const camForward = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    let camForwardReady = false;
    let camPitch = 0;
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
      if (awaitingStart) {
        if (e.key === 'Enter' && !splashStartBtn.disabled) splashStartBtn.click();
        return;
      }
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
    const CAMERA_HEADING_RATE = 5;      // higher = view follows the track more tightly
    const CAMERA_HEADING_BASELINE = 14; // metres either side of the cab; the cab's 'body length'
    const CAMERA_BANK_PER_G = 0.07;     // radians of roll per g of lateral acceleration
    const CAMERA_BANK_MAX = 0.04;       // roll limit in radians (~2.3 degrees)
    const CAMERA_BANK_RATE = 2.0;       // lower = roll builds more gently
    const CAMERA_PITCH_RATE = 2.0;    // lower = the view nods less over humps
    const CAMERA_PITCH_BEHIND = 20;   // metres behind the cab used to measure gradient
    const CAMERA_PITCH_AHEAD = 45;    // metres ahead used to measure gradient
    let lastMinimapUpdate = 0;

    function wrapProgress(value) {
      return ((value % 1) + 1) % 1;
    }

    // The route is a line, not a loop: samples taken just behind the start (or just
    // beyond the end) must stop at the end of the line, not wrap round to the other.
    function clampProgress(value) {
      return Math.min(1, Math.max(0, value));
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
      } else if (advisoryState !== status.state) {
        // The condition has changed but the new one has not settled yet. Show nothing
        // rather than the old warning's text, which no longer describes the situation.
        advisoryState = 'ok';
      }

      speedReadoutEl.classList.toggle('over', advisoryState === 'fast');
      speedReadoutEl.classList.toggle('under', advisoryState === 'slow');
      speedWarningEl.className = advisoryState === 'ok' ? '' : advisoryState;

      // Text comes from the signs module so it always matches the band it judged against.
      if (advisoryState === 'fast') {
        speedWarningTextEl.textContent = status.fastMessage ?? `Too fast — limit ${status.limitKmh}`;
      } else if (advisoryState === 'slow') {
        speedWarningTextEl.textContent = status.slowMessage ?? `Too slow — limit ${status.limitKmh}`;
      }
    }

    function animate(now = 0) {
      requestAnimationFrame(animate);
      const frameDt = Math.min(clock.getDelta(), 0.05);
      // dt = 0 while the splash is showing: the cab view is drawn, but the train,
      // passengers, signals and weather all hold still until the player starts.
      const dt = awaitingStart ? 0 : frameDt;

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
          .getTangentAt(clampProgress(progress - 0.004 * direction))
          .multiplyScalar(direction)
          .normalize();
        const tangentAfter = trainCurve
          .getTangentAt(clampProgress(progress + 0.004 * direction))
          .multiplyScalar(direction)
          .normalize();

        const crossY =
          tangentBefore.z * tangentAfter.x -
          tangentBefore.x * tangentAfter.z;
        const dot = THREE.MathUtils.clamp(tangentBefore.dot(tangentAfter), -1, 1);
        const headingChange = Math.atan2(crossY, dot);
        // Roll follows lateral acceleration (v^2 * curvature), not just "in a bend",
        // so it grows smoothly with speed and tightness instead of snapping to a
        // fixed lean as soon as the track starts to curve.
        const bankPathLength = 2 * 0.004 * routeLength;
        const curvature = bankPathLength > 1 ? headingChange / bankPathLength : 0;
        const lateralG = (curvature * speedMetresPerSecond * speedMetresPerSecond) / 9.81;
        const targetBank = THREE.MathUtils.clamp(
          -lateralG * CAMERA_BANK_PER_G,
          -CAMERA_BANK_MAX,
          CAMERA_BANK_MAX
        );
        cameraBank = THREE.MathUtils.damp(cameraBank, targetBank, CAMERA_BANK_RATE, dt);

        const suspension =
          Math.sin(suspensionDistance * 0.75) * 0.035 +
          Math.sin(suspensionDistance * 1.9) * 0.012;

        camera.position.set(
          pos.x,
          pos.y + EYE_HEIGHT + suspension,
          pos.z
        );
        // Heading: the chord between points either side of the cab, like a rigid cab body
        // (symmetric, so no pull into the bend, but it averages out kinks in the track). Pitch: taken from
        // the gradient averaged over a longer stretch and smoothed separately, so the
        // view does not nod over every hump in the track.
        const chordBack = trainCurve.getPointAt(clampProgress(progress - (CAMERA_HEADING_BASELINE / routeLength) * direction));
        const chordFwd = trainCurve.getPointAt(clampProgress(progress + (CAMERA_HEADING_BASELINE / routeLength) * direction));
        camTarget.set(chordFwd.x - chordBack.x, 0, chordFwd.z - chordBack.z);
        if (camTarget.lengthSq() < 1e-8) camTarget.copy(camForward).setY(0);
        camTarget.normalize();
        if (!camForwardReady || camForward.dot(camTarget) < 0) {
          camForward.copy(camTarget);
        } else {
          camForward.lerp(camTarget, 1 - Math.exp(-CAMERA_HEADING_RATE * dt)).normalize();
        }

        const slopeBack = trainCurve.getPointAt(clampProgress(progress - (CAMERA_PITCH_BEHIND / routeLength) * direction));
        const slopeFwd = trainCurve.getPointAt(clampProgress(progress + (CAMERA_PITCH_AHEAD / routeLength) * direction));
        const slopeRun = Math.hypot(slopeFwd.x - slopeBack.x, slopeFwd.z - slopeBack.z);
        const targetPitch = slopeRun > 1 ? Math.atan((slopeFwd.y - slopeBack.y) / slopeRun) : 0;
        camPitch = camForwardReady
          ? THREE.MathUtils.damp(camPitch, targetPitch, CAMERA_PITCH_RATE, dt)
          : targetPitch;
        camForwardReady = true;

        const cosPitch = Math.cos(camPitch);
        camera.lookAt(
          camera.position.x + camForward.x * cosPitch,
          camera.position.y + Math.sin(camPitch),
          camera.position.z + camForward.z * cosPitch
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

      // A new journey (the train looped back to the start) gets a freshly randomised schedule
      if (Math.abs(progress - lastScheduleProgress) > 0.5) buildEventSchedule();
      lastScheduleProgress = progress;

      updateScheduledWeather(progress);

      for (const ev of eventSchedule.discrete) {
        if (!firedEventIds.has(ev.id) && Math.abs(progress - ev.at) < EVENT_TRIGGER_WINDOW) {
          firedEventIds.add(ev.id);
          if (activeEvent) {
            activeEvent.dispose();
            activeEvent = null;
          }
          activeEvent = EVENT_FACTORIES[ev.type](ev);
          const eventRouteLength = trainCurve ? trainCurve.getLength() : 0;
          activeEvent.start({
            scene,
            camera,
            getGroundHeight,
            progress,
            speedKmh: currentSpeedKmh,
            direction,
            // Lets events anchor to the track itself instead of the camera heading.
            route: eventRouteLength > 0 ? {
              pointAhead: (metres) => trainCurve.getPointAt(
                wrapProgress(progress + (metres / eventRouteLength) * direction)
              ),
              tangentAhead: (metres) => trainCurve.getTangentAt(
                wrapProgress(progress + (metres / eventRouteLength) * direction)
              ).multiplyScalar(direction).normalize()
            } : null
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
      setSplashProgress(8, 'Loading terrain data…');
      await paintSplash();
      await loadMapterhornDEM();

      setSplashProgress(40, 'Raising the mountains…');
      await paintSplash();
      buildTerrainMesh();

      setSplashProgress(58, 'Laying track and planting trees…');
      await paintSplash();
      await loadGeoJSONFromUrl();

      setSplashProgress(85, 'Building the villages…');
      await paintSplash();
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
      
    buildEventSchedule();
    animate();
    setSplashReady(Boolean(trainCurve));
