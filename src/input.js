// Touch joystick + keyboard + camera drag
export const input = {
  mx: 0, my: 0,          // movement (-1..1), y = forward
  mag: 0,
  jump: false,           // edge-triggered
  jumpHeld: false,
  act: false,
  camDX: 0, camDY: 0,    // accumulated drag delta for this frame
};

const keys = new Set();

export function initInput(dom, stickEl, knobEl, zoneEl) {
  // ---- keyboard
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
    keys.add(e.code);
    if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
    if (e.code === 'KeyE') input.act = true;
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') input.jumpHeld = false;
  });

  // ---- joystick
  let stickId = null;
  const R = 52;
  const setKnob = (dx, dy) => {
    knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  zoneEl.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    stickId = e.pointerId;
    zoneEl.setPointerCapture(e.pointerId);
    const r = stickEl.getBoundingClientRect();
    stickEl.style.left = (e.clientX - r.width / 2) + 'px';
    stickEl.style.top = (e.clientY - r.height / 2) + 'px';
    stickEl.style.bottom = 'auto';
    update(e);
  });
  zoneEl.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) update(e); });
  const end = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    input.mx = input.my = 0; input.mag = 0;
    setKnob(0, 0);
    const r = stickEl.getBoundingClientRect();
    stickEl.style.left = '26px'; stickEl.style.top = 'auto';
    stickEl.style.bottom = 'calc(26px + env(safe-area-inset-bottom))';
  };
  zoneEl.addEventListener('pointerup', end);
  zoneEl.addEventListener('pointercancel', end);

  function update(e) {
    const r = stickEl.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = dx / len * R; dy = dy / len * R; }
    setKnob(dx, dy);
    input.mx = dx / R;
    input.my = -dy / R;
    input.mag = Math.min(1, len / R);
  }

  // ---- camera drag anywhere on the 3D view
  let camId = null, lx = 0, ly = 0;
  dom.addEventListener('pointerdown', (e) => {
    if (camId !== null) return;
    camId = e.pointerId; lx = e.clientX; ly = e.clientY;
  });
  dom.addEventListener('pointermove', (e) => {
    if (e.pointerId !== camId) return;
    input.camDX += e.clientX - lx;
    input.camDY += e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
  });
  const camEnd = (e) => { if (e.pointerId === camId) camId = null; };
  dom.addEventListener('pointerup', camEnd);
  dom.addEventListener('pointercancel', camEnd);

  // ---- mouse wheel zoom (desktop)
  dom.addEventListener('wheel', (e) => {
    input.zoom = Math.max(-1, Math.min(1, (input.zoom || 0) + Math.sign(e.deltaY)));
  }, { passive: true });
}

export function readKeyboardVector() {
  let x = 0, y = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  const active = !!(x || y);
  if (active) { const l = Math.hypot(x, y); x /= l; y /= l; }
  return { x, y, active };
}
