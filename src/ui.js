import * as THREE from 'three';
import { PRESETS, buildCharacter, animateCharacter, disposeCharacter } from './characters.js';
import { G, $, show, toast } from './state.js';
import { sfx, setAudio, audioOn } from './audio.js';

let previewRenderer = null, previewScene = null, previewCam = null, previewChar = null, previewT = 0;

export function initPreview() {
  const host = $('preview');
  previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  previewRenderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  previewRenderer.setSize(host.clientWidth, host.clientHeight, false);
  previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(previewRenderer.domElement);

  previewScene = new THREE.Scene();
  previewCam = new THREE.PerspectiveCamera(38, host.clientWidth / host.clientHeight, 0.1, 40);
  previewCam.position.set(0, 1.55, 3.5);
  previewCam.lookAt(0, 1.05, 0);

  previewScene.add(new THREE.HemisphereLight('#ffe4b8', '#6b5137', 1.4));
  const d = new THREE.DirectionalLight('#fff3d6', 1.5);
  d.position.set(2.5, 4, 3);
  previewScene.add(d);
  const rim = new THREE.DirectionalLight('#69d6e0', 0.8);
  rim.position.set(-3, 2, -2);
  previewScene.add(rim);

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.25, 0.14, 24),
    new THREE.MeshLambertMaterial({ color: '#2b4a52', flatShading: true })
  );
  disc.position.y = -0.07;
  previewScene.add(disc);

  setPreset(G.preset);
  requestAnimationFrame(previewLoop);
}

function setPreset(id) {
  G.preset = id;
  const p = PRESETS.find(c => c.id === id) || PRESETS[0];
  if (previewChar) { previewScene.remove(previewChar); disposeCharacter(previewChar); }
  previewChar = buildCharacter(p.id, '');
  previewScene.add(previewChar);
  $('charName').textContent = p.name;
  $('charDesc').textContent = p.desc;
  const dots = $('dots');
  dots.innerHTML = '';
  PRESETS.forEach(c => {
    const i = document.createElement('i');
    if (c.id === id) i.className = 'on';
    dots.appendChild(i);
  });
  try { localStorage.setItem('waha_char', id); } catch (e) {}
}

function previewLoop() {
  requestAnimationFrame(previewLoop);
  if (!previewRenderer || !$('home').classList.contains('on')) return;
  previewT += 0.016;
  const host = $('preview');
  if (host && host.clientWidth > 0) {
    const w = host.clientWidth, h = host.clientHeight;
    const size = previewRenderer.getSize(new THREE.Vector2());
    if (Math.abs(size.x - w) > 2 || Math.abs(size.y - h) > 2) {
      previewRenderer.setSize(w, h, false);
      previewCam.aspect = w / h;
      previewCam.updateProjectionMatrix();
    }
  }
  if (previewChar) {
    previewChar.rotation.y = Math.sin(previewT * 0.7) * 0.7 + 0.2;
    animateCharacter(previewChar, previewT, 0, false);
  }
  previewRenderer.render(previewScene, previewCam);
}

export function initUI({ onStart, onLeave }) {
  // character carousel
  const idx = () => PRESETS.findIndex(p => p.id === G.preset);
  $('prevChar').onclick = () => { setPreset(PRESETS[(idx() - 1 + PRESETS.length) % PRESETS.length].id); sfx.tap(); };
  $('nextChar').onclick = () => { setPreset(PRESETS[(idx() + 1) % PRESETS.length].id); sfx.tap(); };

  // name
  const nameEl = $('nameInput');
  try {
    const saved = localStorage.getItem('waha_name');
    if (saved) nameEl.value = saved;
  } catch (e) {}

  $('btnCreate').onclick = () => {
    const name = readName();
    if (!name) return;
    onStart('create', null, name);
  };
  $('btnJoin').onclick = () => {
    $('joinBox').classList.toggle('hidden');
    if (!$('joinBox').classList.contains('hidden')) $('codeInput').focus();
  };
  $('btnJoinGo').onclick = () => {
    const name = readName();
    if (!name) return;
    const code = ($('codeInput').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 4) { toast('الكود ٤ حروف'); return; }
    onStart('join', code, name);
  };
  $('btnSolo').onclick = () => {
    const name = readName();
    if (!name) return;
    onStart('solo', null, name);
  };

  function readName() {
    const v = ($('nameInput').value || '').trim().slice(0, 14);
    if (v.length < 2) { toast('اكتب اسمك الأول (حرفين على الأقل)'); $('nameInput').focus(); return null; }
    try { localStorage.setItem('waha_name', v); } catch (e) {}
    return v;
  }

  // hud buttons
  $('btnSound').onclick = () => {
    const on = !audioOn();
    setAudio(on);
    $('btnSound').textContent = on ? '🔊' : '🔇';
    G.soundOn = on;
    if (on) sfx.tap();
  };
  $('btnMenu').onclick = () => { show('menu'); };
  $('btnResume').onclick = () => { show('hud'); };
  $('btnLeave').onclick = () => { onLeave(); show('home'); };
  $('roomChip').onclick = copyCode;
  $('btnCopy').onclick = copyCode;

  function copyCode() {
    if (!G.room) return;
    const txt = `واحة — كود الغرفة: ${G.room.code}\nافتح اللعبة واكتب الكود وهتلاقيني`;
    const done = () => toast('اتنسخ الكود');
    if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done).catch(() => toast('الكود: ' + G.room.code));
    else toast('الكود: ' + G.room.code);
  }

  // try restore char
  try {
    const c = localStorage.getItem('waha_char');
    if (c && PRESETS.find(p => p.id === c)) G.preset = c;
  } catch (e) {}
}

export function updateHud() {
  $('coinCount').textContent = G.me.coins;
  $('roomCode').textContent = G.room ? G.room.code : '----';

  // scoreboard
  const rows = [...G.scores.entries()]
    .map(([pid, s]) => ({ pid, ...s }))
    .sort((a, b) => b.coins - a.coins)
    .slice(0, 5);
  const el = $('scores');
  el.innerHTML = rows.map(r =>
    `<div class="srow ${r.pid === G.me.pid ? 'me' : ''}"><span class="nm">${escapeHtml(r.name)}${r.bot ? '<em>بوت</em>' : ''}</span><span class="sc">${r.coins}</span></div>`
  ).join('') || '<div class="srow"><span>لوحدك دلوقتي</span></div>';

  // compass to nearest chest
  if (G.world && G.me.pos) {
    const n = G.world.nearestChest(G.me.pos.x, G.me.pos.z);
    if (n) {
      const dx = n.chest.x - G.me.pos.x, dz = n.chest.z - G.me.pos.z;
      const worldAng = Math.atan2(dx, dz);
      const rel = worldAng - G.camYaw;
      $('compassArrow').style.transform = `rotate(${rel}rad)`;
      $('compassText').textContent = `${n.chest.tag} · ${Math.round(n.dist)}م`;
    } else {
      $('compassText').textContent = 'كل الكنوز اتفتحت';
    }
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function setBanner(showIt, code) {
  const b = $('joinBanner');
  b.classList.toggle('on', showIt);
  if (code) $('joinCode').textContent = code;
}
