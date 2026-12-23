import * as THREE from 'three';
import { G, $, show, toast, haptic } from './state.js';
import { buildCharacter, animateCharacter, disposeCharacter, PRESETS } from './characters.js';
import { Room, randomCode, makePid } from './net.js';
import { stepBody, lerpAngle, buildGrid } from './physics.js';
import { sfx } from './audio.js';
import { updateHud, setBanner } from './ui.js';

const SPAWN = { x: 0, z: 46 };
const BOT_NAMES = ['بوت سيف', 'بوت نور', 'بوت ظل', 'بوت لولو'];
let gridObj = null;
let sendAcc = 0, hudAcc = 0;
let interactTarget = null;

export function chestReward(i) { return 9 + ((i * 7) % 12); }

function spawnLocal() {
  G.me.pid = makePid();
  G.me.coins = 0;
  const p = PRESETS.find(c => c.id === G.preset) || PRESETS[0];
  const root = buildCharacter(p.id, '');
  const x = SPAWN.x + (Math.random() - 0.5) * 3;
  const z = SPAWN.z + (Math.random() - 0.5) * 3;
  const body = {
    pos: new THREE.Vector3(x, 0, z),
    vel: new THREE.Vector3(),
    yaw: Math.PI, onGround: true, radius: 0.42,
  };
  body.pos.y = 0;
  G.me.body = body;
  G.me.pos = body.pos;
  G.me.root = root;
  G.scene.add(root);
  G.camYaw = Math.PI;
  G.camPitch = 0.3;
}

export function addRemote(meta) {
  if (!meta || meta.pid === G.me.pid) return;
  if (G.players.has(meta.pid)) return;
  const root = buildCharacter(meta.char || 'saif', meta.name || 'لاعب');
  const body = { pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z), vel: new THREE.Vector3(), yaw: 0, onGround: true };
  body.pos.y = 0;
  root.position.copy(body.pos);
  G.scene.add(root);
  G.players.set(meta.pid, {
    pid: meta.pid, name: meta.name, char: meta.char, root, body,
    target: new THREE.Vector3(SPAWN.x, 0, SPAWN.z), targetYaw: 0,
    speed: 0, airborne: false, last: performance.now(),
  });
  if (!G.scores.has(meta.pid)) G.scores.set(meta.pid, { name: meta.name, coins: 0, bot: false });
}

export function removeRemote(pid) {
  const p = G.players.get(pid);
  if (!p) return;
  G.scene.remove(p.root);
  disposeCharacter(p.root);
  G.players.delete(pid);
}

function clearWorldEntities() {
  for (const pid of [...G.players.keys()]) removeRemote(pid);
  for (const b of G.bots) {
    G.scene.remove(b.root);
    disposeCharacter(b.root);
  }
  G.bots = [];
  if (G.me.root) {
    G.scene.remove(G.me.root);
    disposeCharacter(G.me.root);
    G.me.root = null;
  }
  G.scores.clear();
  G.players.clear();
}

export async function startSession(mode, code, name) {
  G.me.name = name;
  clearWorldEntities();
  G.me.coins = 0;
  gridObj = buildGrid(G.colliders, 8);
  G.grid = gridObj;
  spawnLocal();
  G.scores.set(G.me.pid, { name, coins: 0, bot: false });
  G.running = true;
  G.online = mode !== 'solo';

  clearInterval(G.netTimer);
  G.netTimer = setInterval(sendNet, 125);

  if (mode === 'solo') {
    G.room = null;
    show('hud');
    setBanner(false);
    spawnBots(3);
    toast('الواحة لوحدك — البوتات معاك');
    return { ok: true };
  }

  const roomCode = mode === 'create' ? randomCode() : code;
  const room = new Room({
    code: roomCode,
    me: { pid: G.me.pid, name, char: G.preset },
    onPresence: handlePresence,
    onState: handleState,
    onEvent: handleEvent,
    onStatus: (s) => {
      if (s === 'error') toast('الاتصال بالغرفة اتقطع — جرّب تدخل تاني', 3000);
    },
  });
  G.room = room;

  try {
    await room.connect();
  } catch (e) {
    G.room = null;
    G.running = false;
    show('home');
    toast('مش قادر أوصل للسيرفر. جرّب «العب لوحدك» أو حاول تاني.', 3200);
    return { ok: false, error: 'connect' };
  }

  // joined: make sure the room exists (only for joining)
  if (mode === 'join') {
    await new Promise(r => setTimeout(r, 1400));
    const others = [...room.players.values()].filter(p => p.pid !== G.me.pid);
    if (others.length === 0) {
      await room.leave();
      G.room = null;
      G.running = false;
      show('home');
      toast('مفيش غرفة بالكود ده — اتأكد من الكود', 3000);
      return { ok: false, error: 'empty' };
    }
  }

  show('hud');
  setBanner(mode === 'create', roomCode);
  toast(mode === 'create' ? 'الغرفة جاهزة — ابعت الكود لصحابك' : 'دخلت الغرفة', 2400);
  if (mode === 'create') sfx.join();
  return { ok: true };
}

export async function endSession() {
  G.running = false;
  clearInterval(G.netTimer);
  G.netTimer = null;
  setBanner(false);
  if (G.room) { await G.room.leave(); G.room = null; }
  clearWorldEntities();
}

function handlePresence(list) {
  const humans = list.filter(p => p.pid !== G.me.pid);
  const seen = new Set();
  for (const p of humans) {
    seen.add(p.pid);
    if (!G.players.has(p.pid)) {
      addRemote(p);
      sfx.join();
      toast(`${p.name} دخل الواحة`, 1600);
    }
  }
  for (const pid of [...G.players.keys()]) {
    if (!seen.has(pid)) {
      const p = G.players.get(pid);
      removeRemote(pid);
      if (p) toast(`${p.name} خرج`, 1400);
    }
  }
  if (G.room) manageBots();
}

function manageBots() {
  if (!G.room) return;
  const humans = [...G.room.players.values()].filter(p => p.pid !== G.me.pid).length + 1;
  const host = G.room.isHost();
  if (!host) {
    if (G.bots.length) { for (const b of G.bots) { G.scene.remove(b.root); disposeCharacter(b.root); G.scores.delete(b.pid); } G.bots = []; }
    return;
  }
  const want = humans < 3 ? 3 - humans : 0;
  spawnBots(want);
}

function spawnBots(n) {
  // trim
  while (G.bots.length > n) {
    const b = G.bots.pop();
    G.scene.remove(b.root); disposeCharacter(b.root); G.scores.delete(b.pid);
  }
  while (G.bots.length < n) {
    const i = G.bots.length;
    const pid = 'bot' + i + Math.random().toString(36).slice(2, 5);
    const name = BOT_NAMES[i % BOT_NAMES.length];
    const char = PRESETS[(i * 3 + 1) % PRESETS.length].id;
    const root = buildCharacter(char, name);
    const pos = new THREE.Vector3(SPAWN.x + (i - 1) * 4, 0, SPAWN.z - 2 - i);
    pos.y = 0;
    root.position.copy(pos);
    G.scene.add(root);
    const bot = {
      pid, name, char, root, coins: 0, speed: 4.0,
      body: { pos, vel: new THREE.Vector3(), yaw: 0, onGround: true, radius: 0.42 },
      target: null, stuck: 0, lastPos: pos.clone(), think: 0,
    };
    G.bots.push(bot);
    G.scores.set(pid, { name, coins: 0, bot: true });
  }
}

function handleState(p) {
  G.rx = (G.rx || 0) + 1;
  if (!p) return;
  if (p.bs && p.bs.length) for (const b of p.bs) applyState(b, true);
  applyState(p, false);
}

function applyState(p, isBot) {
  if (!p || !p.i || p.i === G.me.pid) return;
  let ent = G.players.get(p.i);
  if (!ent) {
    addRemote({ pid: p.i, name: p.n, char: p.c });
    ent = G.players.get(p.i);
    if (!ent) return;
  }
  ent.target.set(p.x, p.y, p.z);
  ent.targetYaw = p.r;
  ent.speed = p.a || 0;
  ent.airborne = !!p.j;
  ent.last = performance.now();
  const s = G.scores.get(p.i);
  if (s) { s.coins = p.k || 0; s.name = p.n || s.name; s.bot = !!isBot; }
  else G.scores.set(p.i, { name: p.n || 'لاعب', coins: p.k || 0, bot: !!isBot });
}

function handleEvent(e) {
  if (!e) return;
  if (e.t === 'coin') {
    if (e.pid !== G.me.pid) {
      G.world.takeCoin(e.i);
      const s = G.scores.get(e.pid);
      if (s) s.coins = Math.max(s.coins, (s.coins || 0));
    }
  } else if (e.t === 'chest') {
    if (e.pid !== G.me.pid) G.world.setChestOpen(e.i, true);
  }
}

// ---------- local interaction ----------
export function localCollect() {
  const pos = G.me.pos;
  let best = -1, bd = 1.35;
  for (const c of G.world.coins) {
    if (c.taken) continue;
    const d = Math.hypot(c.x - pos.x, c.z - pos.z);
    if (d < bd) { bd = d; best = c.i; }
  }
  if (best >= 0) {
    if (G.world.takeCoin(best)) {
      G.me.coins += 1;
      sfx.coin();
      haptic(8);
      if (G.room) G.room.sendEvent({ t: 'coin', i: best, pid: G.me.pid });
      const s = G.scores.get(G.me.pid); if (s) s.coins = G.me.coins;
    }
  }
}

export function tryInteract() {
  if (!G.world || !G.me.pos) return;
  const n = G.world.nearestChest(G.me.pos.x, G.me.pos.z, 3.4);
  if (!n) return;
  const i = n.chest.i;
  if (G.world.chests[i].open) return;
  G.world.setChestOpen(i, true);
  const reward = chestReward(i);
  G.me.coins += reward;
  const s = G.scores.get(G.me.pid); if (s) s.coins = G.me.coins;
  sfx.chest();
  haptic(25);
  toast(`صندوق ${n.chest.tag} — ${reward}+ عملة`, 1900);
  if (G.room) G.room.sendEvent({ t: 'chest', i, pid: G.me.pid });
}

function botUpdate(bot, dt) {
  const body = bot.body;
  bot.think -= dt;
  if (bot.think <= 0) {
    bot.think = 1.2 + Math.random() * 0.8;
    // choose nearest available coin, else nearest closed chest
    let best = null, bd = 60;
    for (const c of G.world.coins) {
      if (c.taken) continue;
      const d = Math.hypot(c.x - body.pos.x, c.z - body.pos.z);
      if (d < bd) { bd = d; best = { type: 'coin', i: c.i, x: c.x, z: c.z }; }
    }
    if (!best || Math.random() < 0.25) {
      const n = G.world.nearestChest(body.pos.x, body.pos.z, 70);
      if (n) best = { type: 'chest', i: n.chest.i, x: n.chest.x, z: n.chest.z };
    }
    bot.target = best;
  }

  let wx = 0, wz = 0;
  if (bot.target) {
    const dx = bot.target.x - body.pos.x, dz = bot.target.z - body.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.7) { wx = dx / d; wz = dz / d; }
    if (bot.target.type === 'coin' && d < 1.1) {
      if (G.world.takeCoin(bot.target.i)) {
        bot.coins += 1;
        const s = G.scores.get(bot.pid); if (s) s.coins = bot.coins;
        if (G.room) G.room.sendEvent({ t: 'coin', i: bot.target.i, pid: bot.pid });
        bot.target = null;
      }
    } else if (bot.target.type === 'chest' && d < 2.2) {
      const chest = G.world.chests[bot.target.i];
      if (chest && !chest.open) {
        G.world.setChestOpen(chest.i, true);
        bot.coins += chestReward(chest.i);
        const s = G.scores.get(bot.pid); if (s) s.coins = bot.coins;
        if (G.room) G.room.sendEvent({ t: 'chest', i: chest.i, pid: bot.pid });
      }
      bot.target = null;
    }
  }
  // unstick
  bot.stuck += dt;
  if (bot.stuck > 1.6) {
    if (body.pos.distanceTo(bot.lastPos) < 0.8) { bot.target = null; bot.think = 0; }
    bot.lastPos.copy(body.pos);
    bot.stuck = 0;
  }

  const sp = stepBody(body, dt, wx, wz, false, bot.speed, gridObj);
  bot.speedNow = sp;
  bot.root.position.copy(body.pos);
  bot.root.rotation.y = body.yaw;
  animateCharacter(bot.root, G.time + bot.pid.length, sp, !body.onGround);
}

function sendNet() {
  if (!G.room || !G.me.body) return;
  const b = G.me.body;
  const pkt = {
    i: G.me.pid, n: G.me.name, c: G.preset,
    x: +b.pos.x.toFixed(2), y: +b.pos.y.toFixed(2), z: +b.pos.z.toFixed(2),
    r: +b.yaw.toFixed(2), a: +(G.me.moveSpeed / 7).toFixed(2), j: b.onGround ? 0 : 1, k: G.me.coins,
  };
  if (G.room.isHost() && G.bots.length) {
    pkt.bs = G.bots.map(bot => {
      const bb = bot.body;
      return {
        i: bot.pid, n: bot.name, c: bot.char,
        x: +bb.pos.x.toFixed(2), y: +bb.pos.y.toFixed(2), z: +bb.pos.z.toFixed(2),
        r: +bb.yaw.toFixed(2), a: +((bot.speedNow || 0) / 7).toFixed(2), j: bb.onGround ? 0 : 1, k: bot.coins,
      };
    });
  }
  G.tx = (G.tx || 0) + 1;
  G.room.sendState(pkt);
}

export function sessionUpdate(dt) {
  if (!G.running) return;

  // local coin pickup
  localCollect();

  // interact button visibility
  const n = G.world.nearestChest(G.me.pos.x, G.me.pos.z, 3.4);
  interactTarget = n;
  const btn = $('btnAct');
  if (n && !G.world.chests[n.chest.i].open) {
    btn.style.display = 'grid';
    btn.classList.remove('dim');
  } else btn.style.display = 'none';

  // remote interpolation
  const now = performance.now();
  for (const p of G.players.values()) {
    const k = 1 - Math.exp(-dt * 12);
    p.body.pos.lerp(p.target, k);
    p.body.yaw = lerpAngle(p.body.yaw, p.targetYaw, 1 - Math.exp(-dt * 12));
    p.root.position.copy(p.body.pos);
    p.root.rotation.y = p.body.yaw;
    animateCharacter(p.root, G.time + p.pid.length, p.speed * 6, p.airborne);
    // drop players that went silent
    if (now - p.last > 15000) { removeRemote(p.pid); }
  }

  // bots (host only)
  if (G.bots.length) for (const b of G.bots) botUpdate(b, dt);

  hudAcc += dt;
  if (hudAcc > 0.2) { hudAcc = 0; updateHud(); }
}

export function hasInteractTarget() { return !!interactTarget; }
