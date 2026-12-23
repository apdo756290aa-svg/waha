import * as THREE from 'three';

const mat = (color, emissive = null) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive: emissive || '#000000' });

export const PRESETS = [
  { id: 'saif', name: 'سيف', desc: 'مستكشف الصحرا', skin: '#c98a5c', cloth: '#2f8f86', accent: '#f2c14e', hat: 'hood', scale: 1.0 },
  { id: 'noor', name: 'نور', desc: 'بتدور على الحقيقة', skin: '#e0b088', cloth: '#d98324', accent: '#2b3a4a', hat: 'goggles', scale: 0.97 },
  { id: 'zill', name: 'ظل', desc: 'ماشي في الضلمة', skin: '#a9734f', cloth: '#3b3355', accent: '#8f7bff', hat: 'cloak', scale: 1.02 },
  { id: 'gameel', name: 'جميل', desc: 'قوة وشيل', skin: '#b57a4e', cloth: '#a63d3d', accent: '#e8c48c', hat: 'none', scale: 1.1 },
  { id: 'lolo', name: 'لولو', desc: 'سريعة وخفيفة', skin: '#e6bb95', cloth: '#e0709f', accent: '#ffe9a8', hat: 'cap', scale: 0.88 },
  { id: 'ramy', name: 'رامي', desc: 'قناص من بعيد', skin: '#d19a6a', cloth: '#4f7d3a', accent: '#c8a072', hat: 'band', scale: 1.0 },
  { id: 'zeina', name: 'زينة', desc: 'بتعرف أسرار الواحة', skin: '#d8a273', cloth: '#2f6fa8', accent: '#f4c04f', hat: 'scarf', scale: 0.94 },
  { id: 'fahd', name: 'فهد', desc: 'حارس المعبد', skin: '#c68a58', cloth: '#c47b2b', accent: '#3d3d3d', hat: 'helmet', scale: 1.05 },
];

function labelSprite(text) {
  const pad = 8, fs = 44;
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  ctx.font = `700 ${fs}px Tajawal, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  cv.width = w; cv.height = fs + pad * 2;
  const c2 = cv.getContext('2d');
  c2.font = `700 ${fs}px Tajawal, sans-serif`;
  c2.textAlign = 'center'; c2.textBaseline = 'middle';
  c2.fillStyle = 'rgba(6,20,26,.72)';
  const r = 16;
  c2.beginPath();
  c2.roundRect(0, 0, cv.width, cv.height, r); c2.fill();
  c2.fillStyle = '#ffe9b0';
  c2.fillText(text, cv.width / 2, cv.height / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(cv.width / cv.height * 0.40, 0.40, 1);
  sprite.renderOrder = 5;
  return sprite;
}

export function buildCharacter(preset, name) {
  const p = PRESETS.find(c => c.id === preset) || PRESETS[0];
  const root = new THREE.Group();
  const body = new THREE.Group();      // everything that bobs
  root.add(body);

  const skin = mat(p.skin);
  const cloth = mat(p.cloth);
  const accent = mat(p.accent);
  const dark = mat('#2a2520');

  const s = p.scale;

  // legs
  const legGeo = new THREE.BoxGeometry(0.24, 0.78, 0.26);
  const bootGeo = new THREE.BoxGeometry(0.27, 0.18, 0.34);
  const mkLeg = (side) => {
    const g = new THREE.Group();
    const l = new THREE.Mesh(legGeo, mat('#4a4038')); l.position.y = -0.39; g.add(l);
    const b = new THREE.Mesh(bootGeo, dark); b.position.set(0, -0.74, 0.05); g.add(b);
    g.position.set(side * 0.19, 0.78, 0);
    return g;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  body.add(legL, legR);

  // torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.38), cloth);
  torso.position.y = 1.16;
  body.add(torso);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.13, 0.42), accent);
  belt.position.y = 0.87; body.add(belt);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.06), accent);
  chest.position.set(0, 1.2, 0.2); body.add(chest);

  // arms
  const armGeo = new THREE.BoxGeometry(0.19, 0.62, 0.21);
  const handGeo = new THREE.BoxGeometry(0.2, 0.16, 0.22);
  const mkArm = (side) => {
    const g = new THREE.Group();
    const a = new THREE.Mesh(armGeo, cloth); a.position.y = -0.31; g.add(a);
    const h = new THREE.Mesh(handGeo, skin); h.position.y = -0.66; g.add(h);
    g.position.set(side * 0.4, 1.44, 0);
    return g;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  body.add(armL, armR);

  // head
  const head = new THREE.Group();
  head.position.y = 1.66;
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.4), skin);
  head.add(skull);
  const eyeGeo = new THREE.BoxGeometry(0.07, 0.09, 0.03);
  const eyeMat = mat('#20180f');
  for (const x of [-0.1, 0.1]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(x, 0.03, 0.205); head.add(e);
  }
  // hats / accessories
  if (p.hat === 'hood') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.55, 5), cloth);
    hood.position.set(0, 0.3, -0.02); head.add(hood);
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.46), accent);
    scarf.position.set(0, 0.2, 0); head.add(scarf);
  } else if (p.hat === 'goggles') {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.44), dark);
    band.position.set(0, 0.16, 0); head.add(band);
    for (const x of [-0.12, 0.12]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 8), accent);
      lens.rotation.x = Math.PI / 2; lens.position.set(x, 0.16, 0.21); head.add(lens);
    }
  } else if (p.hat === 'cloak') {
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.6, 6), cloth);
    hood.position.set(0, 0.32, -0.03); head.add(hood);
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.9, 0.1), mat('#2b2542'));
    cape.position.set(0, 1.2, -0.24); body.add(cape);
  } else if (p.hat === 'cap') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.44), accent);
    cap.position.set(0, 0.26, 0); head.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.2), accent);
    brim.position.set(0, 0.2, 0.28); head.add(brim);
  } else if (p.hat === 'band') {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.44), accent);
    band.position.set(0, 0.2, 0); head.add(band);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.08), accent);
    tail.position.set(0.16, 0.05, -0.26); head.add(tail);
  } else if (p.hat === 'scarf') {
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.48), accent);
    scarf.position.set(0, 0.18, 0); head.add(scarf);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.12), accent);
    tail.position.set(-0.22, -0.06, -0.14); head.add(tail);
  } else if (p.hat === 'helmet') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.29, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), accent);
    helm.position.y = 0.16; head.add(helm);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 5), accent);
    spike.position.y = 0.44; head.add(spike);
  } else {
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.42), mat('#33261a'));
    hair.position.set(0, 0.24, -0.02); head.add(hair);
  }
  body.add(head);

  // backpack for everyone
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.2), mat('#6b4f34'));
  pack.position.set(0, 1.2, -0.28); body.add(pack);

  root.scale.setScalar(s);

  // soft blob shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 14),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  let tag = null;
  if (name) {
    tag = labelSprite(name);
    tag.position.y = 2.12 * s;
    root.add(tag);
  }

  root.userData = { preset: p, parts: { body, legL, legR, armL, armR, head, shadow, tag } };
  return root;
}

// procedural walk / idle / jump animation
export function animateCharacter(root, t, moveSpeed, airborne) {
  const P = root.userData.parts;
  if (!P) return;
  const sp = Math.min(moveSpeed / 6, 1.35);
  const swing = Math.sin(t * (8 + sp * 6)) * (0.25 + sp * 0.75);
  if (airborne) {
    P.legL.rotation.x = -0.5; P.legR.rotation.x = 0.35;
    P.armL.rotation.x = -1.1; P.armR.rotation.x = -1.1;
    P.body.position.y = 0;
  } else {
    P.legL.rotation.x = swing * 0.9;
    P.legR.rotation.x = -swing * 0.9;
    P.armL.rotation.x = -swing * 0.7;
    P.armR.rotation.x = swing * 0.7;
    P.body.position.y = Math.abs(Math.sin(t * (8 + sp * 6))) * 0.05 * (0.3 + sp);
  }
  P.head.rotation.y = Math.sin(t * 0.8) * 0.06 * (1 - sp);
  P.body.rotation.z = Math.sin(t * 4) * 0.02 * sp;
}

export function disposeCharacter(root) {
  root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
    }
  });
}
