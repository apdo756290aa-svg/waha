import * as THREE from 'three';
import { buildTerrain, buildWater, buildSky, buildLights, heightAt, WATER_Y } from './terrain.js';
import { buildScenery, buildLandmarks, buildMountains } from './props.js';
import { createGameWorld } from './world.js';
import { buildCharacter, animateCharacter, PRESETS } from './characters.js';
import { G, $, show, toast } from './state.js';
import { input, initInput, readKeyboardVector } from './input.js';
import { stepBody, buildGrid } from './physics.js';
import { initAudio } from './audio.js';
import { initUI, initPreview, updateHud } from './ui.js';
import { startSession, endSession, sessionUpdate, tryInteract } from './session.js';

let menuAngle = 0;
let fpsAcc = 0, fpsFrames = 0;

function boot() {
  show('loading');
  const host = $('game');
  G.renderer = new THREE.WebGLRenderer({
    antialias: window.devicePixelRatio < 2,
    powerPreference: 'high-performance',
  });
  G.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  G.renderer.setSize(window.innerWidth, window.innerHeight);
  G.renderer.outputColorSpace = THREE.SRGBColorSpace;
  G.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  G.renderer.toneMappingExposure = 1.02;
  host.appendChild(G.renderer.domElement);

  G.scene = new THREE.Scene();
  G.scene.fog = new THREE.Fog('#efd0a1', 85, 330);

  const aspect0 = window.innerWidth / window.innerHeight;
  G.camera = new THREE.PerspectiveCamera(aspect0 < 0.85 ? 68 : 56, aspect0, 0.1, 900);
  G.camera.position.set(0, 20, 60);

  buildSky(G.scene);
  buildLights(G.scene);
  buildTerrain(G.scene);
  G.water = buildWater(G.scene);
  buildMountains(G.scene);
  buildScenery(G.scene, G.colliders);
  buildLandmarks(G.scene, G.colliders);
  G.world = createGameWorld(G.scene);
  G.grid = buildGrid(G.colliders, 8);

  initInput(G.renderer.domElement, $('stick'), $('knob'), $('stickZone'));
  initPreview();
  initUI({
    onStart: async (mode, code, name) => {
      show('loading');
      $('loadTitle').textContent = mode === 'solo' ? 'بنجهّز الواحة…' : 'بنوصلك بالغرفة…';
      const res = await startSession(mode, code, name);
      if (res.ok) { snapCamera(); show('hud'); }
    },
    onLeave: async () => {
      await endSession();
      show('home');
    },
  });

  // buttons that need game hooks
  $('btnJump').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.jump = true; input.jumpHeld = true;
    setTimeout(() => { input.jumpHeld = false; }, 150);
  });
  $('btnAct').addEventListener('pointerdown', (e) => { e.preventDefault(); tryInteract(); });
  window.addEventListener('pointerdown', () => initAudio(), { once: true });
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyE') tryInteract(); }, { once: false });
  window.addEventListener('resize', onResize);

  window.__waha = {
    G,
    teleport(x, z) {
      if (!G.me.body) return;
      G.me.body.pos.set(x, heightAt(x, z) + 0.2, z);
      G.me.body.vel.set(0, 0, 0);
      snapCamera();
    },
    look(yaw, pitch) { G.camYaw = yaw; G.camPitch = pitch; snapCamera(); },
    freeCam(x, y, z, tx, ty, tz) { G.freeCam = { x, y, z, tx, ty, tz }; G.camera.position.set(x, y, z); G.camera.lookAt(tx, ty, tz); },
    releaseCam() { G.freeCam = null; },
    pick(nx, ny) {
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(nx, ny), G.camera);
      const hits = rc.intersectObjects(G.scene.children, true);
      return hits.slice(0, 3).map(h => ({
        dist: +h.distance.toFixed(1),
        type: h.object.type,
        mat: h.object.material?.type,
        color: h.object.material?.color?.getHexString?.(),
        vcol: !!h.object.material?.vertexColors,
        point: [h.point.x.toFixed(1), h.point.y.toFixed(1), h.point.z.toFixed(1)],
      }));
    },
  };

  show('home');
  G.last = performance.now();
  requestAnimationFrame(loop);
}

function snapCamera() {
  if (!G.me.body) return;
  const p = G.me.body.pos;
  const f = new THREE.Vector3(Math.sin(G.camYaw), 0, Math.cos(G.camYaw));
  const d = G.camDist * Math.cos(G.camPitch);
  G.camera.position.set(p.x - f.x * d, p.y + G.camDist * Math.sin(G.camPitch) + 1.35, p.z - f.z * d);
  G.camera.lookAt(p.x, p.y + 1.45, p.z);
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  G.camera.aspect = w / h;
  G.camera.fov = w / h < 0.85 ? 68 : 56;
  G.camera.updateProjectionMatrix();
  G.renderer.setSize(w, h);
  const pv = $('preview');
  if (pv && pv.firstChild) {
    // preview renderer resizes itself on next frame via CSS; nothing to do
  }
}

function updateMenuCamera(dt) {
  menuAngle += dt * 0.06;
  const r = 52;
  G.camera.position.set(Math.cos(menuAngle) * r, 20 + Math.sin(menuAngle * 0.7) * 3, Math.sin(menuAngle) * r);
  G.camera.lookAt(0, 7.5, 0);
}

function updatePlayer(dt) {
  const body = G.me.body;
  const kb = readKeyboardVector();
  let mx = input.mx, my = input.my, mag = input.mag;
  if (kb.active) { mx = kb.x; my = kb.y; mag = 1; }

  const fx = Math.sin(G.camYaw), fz = Math.cos(G.camYaw);
  const rx = fz, rz = -fx;
  let wx = fx * my + rx * mx;
  let wz = fz * my + rz * mx;
  const wl = Math.hypot(wx, wz);
  if (wl > 1) { wx /= wl; wz /= wl; }

  const speed = mag > 0.92 ? 7.4 : 5.4;
  const wantJump = input.jump;
  input.jump = false;

  const sp = stepBody(body, dt, wx, wz, wantJump, speed * Math.min(1, mag * 1.15), G.grid);
  if (body.landed) { body.landed = false; }
  G.me.moveSpeed = sp;

  const root = G.me.root;
  root.position.copy(body.pos);
  root.rotation.y = body.yaw;
  animateCharacter(root, G.time, sp, !body.onGround);
}

function updateCamera(dt) {
  // drag orbit
  G.camYaw -= input.camDX * 0.0055;
  G.camPitch = Math.max(0.06, Math.min(1.15, G.camPitch + input.camDY * 0.004));
  input.camDX = 0; input.camDY = 0;

  const p = G.me.body.pos;
  const f = new THREE.Vector3(Math.sin(G.camYaw), 0, Math.cos(G.camYaw));
  const back = f.clone().multiplyScalar(-1);
  const dist = G.camDist * Math.cos(G.camPitch);
  const height = G.camDist * Math.sin(G.camPitch) + 1.35;

  const desired = new THREE.Vector3(
    p.x + back.x * dist,
    p.y + height,
    p.z + back.z * dist
  );
  const gh = heightAt(desired.x, desired.z) + 0.9;
  if (desired.y < gh) desired.y = gh;

  const k = 1 - Math.exp(-dt * 9);
  G.camera.position.lerp(desired, k);
  const look = new THREE.Vector3(p.x, p.y + 1.45, p.z);
  G.camera.lookAt(look);
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.0005, (now - G.last) / 1000));
  G.last = now;
  G.time += dt;

  if (G.water) G.water.material.uniforms.uTime.value = G.time;

  if (G.world) G.world.update(dt, G.time);

  // campfire flicker
  const fire = G.scene.userData.fire;
  if (fire) {
    const s = 0.85 + Math.sin(G.time * 9) * 0.12 + Math.sin(G.time * 21) * 0.06;
    fire.scale.set(s, 0.9 + Math.sin(G.time * 13) * 0.18, s);
  }

  if (G.freeCam) {
    G.camera.position.set(G.freeCam.x, G.freeCam.y, G.freeCam.z);
    G.camera.lookAt(G.freeCam.tx, G.freeCam.ty, G.freeCam.tz);
  } else if (G.running && G.me.body) {
    updatePlayer(dt);
    updateCamera(dt);
    sessionUpdate(dt);
  } else if (!G.freeCam) {
    updateMenuCamera(dt);
  }

  G.renderer.render(G.scene, G.camera);

  fpsAcc += dt; fpsFrames++;
  if (fpsAcc > 0.5) {
    G.fps = Math.round(fpsFrames / fpsAcc);
    $('fps').textContent = G.fps + ' fps';
    fpsAcc = 0; fpsFrames = 0;
  }
}

boot();
