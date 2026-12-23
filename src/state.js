export const G = {
  scene: null, camera: null, renderer: null,
  colliders: [], grid: new Map(), cell: 8,
  world: null, water: null,
  me: {
    pid: null, name: '', char: 'saif',
    pos: null, vel: null, yaw: 0, onGround: true,
    coins: 0, moveSpeed: 0,
  },
  players: new Map(),      // pid -> remote entity
  scores: new Map(),       // pid -> {name, coins, bot}
  room: null,
  bots: [],
  running: false,
  online: false,
  camYaw: Math.PI, camPitch: 0.26, camDist: 7.4,
  last: 0, time: 0,
  fps: 60,
  preset: 'saif',
  soundOn: true,
};

export const $ = (id) => document.getElementById(id);

export function show(id) {
  ['home', 'loading', 'menu'].forEach(s => $(s).classList.toggle('on', s === id));
  $('hud').classList.toggle('on', id === 'hud');
}

let toastTimer = 0;
export function toast(msg, ms = 1800) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), ms);
}

export function haptic(ms = 12) {
  if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
}
