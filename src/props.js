import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, WATER_Y } from './terrain.js';

// ---------- helpers -------------------------------------------------------
function paint(geo, hex) {
  if (geo.index) geo = geo.toNonIndexed();
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
const box = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
};
const cyl = (rt, rb, h, seg, x = 0, y = 0, z = 0) => {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return g;
};
const cone = (r, h, seg, x = 0, y = 0, z = 0) => {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
};

const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

// ---------- prop geometry -------------------------------------------------
function palmGeo(variant) {
  const parts = [];
  const lean = variant === 0 ? 0.9 : variant === 1 ? -0.6 : 0.25;
  const segs = 5;
  let y = 0;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const r = 0.30 - t * 0.11;
    const hh = 1.15;
    const dx = Math.sin(t * 1.5) * lean * 0.5;
    parts.push(paint(cyl(r * 0.9, r, hh, 6, dx, y + hh / 2, 0), i % 2 ? '#8a6640' : '#9c7448'));
    y += hh;
  }
  const topX = Math.sin(1.5 * 1.0) * lean * 0.5;
  // fronds
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + variant;
    const g = new THREE.ConeGeometry(0.62, 3.5, 4);
    g.scale(1, 0.22, 1);
    g.translate(0, 0, 1.75);
    g.rotateX(-0.42 - (i % 3) * 0.1);
    g.rotateY(a);
    g.translate(topX, y + 0.1, 0);
    parts.push(paint(g, i % 2 ? '#3f8a5e' : '#2f7350'));
  }
  parts.push(paint(new THREE.IcosahedronGeometry(0.42, 0), '#7a5a34').translate(topX, y + 0.05, 0));
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = 0.72 + ((Math.sin(i * 12.9 + seed * 7.1) * 43758.5) % 1 + 1) % 1 * 0.55;
    p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.78, p.getZ(i) * f);
  }
  g.computeVertexNormals();
  return paint(g, seed % 2 ? '#b07d52' : '#9d6c46');
}

function bushGeo() {
  const parts = [
    paint(cone(0.75, 1.5, 5, 0, 0.65, 0), '#7d8b4d'),
    paint(cone(0.55, 1.15, 5, 0.5, 0.45, 0.3), '#8d9a58'),
    paint(cone(0.5, 1.0, 5, -0.45, 0.4, -0.35), '#6e7d43'),
  ];
  const m = mergeGeometries(parts); m.computeVertexNormals(); return m;
}

function grassGeo() {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.ConeGeometry(0.16, 0.85, 3);
    g.rotateZ((i - 1) * 0.35); g.rotateY(i * 1.9);
    g.translate((i - 1) * 0.22, 0.42, (i % 2) * 0.2);
    parts.push(paint(g, i % 2 ? '#a8a463' : '#948f52'));
  }
  const m = mergeGeometries(parts); m.computeVertexNormals(); return m;
}

function columnGeo(h = 4.2, broken = false) {
  const parts = [];
  parts.push(paint(cyl(0.62, 0.72, 0.35, 8, 0, 0.17, 0), '#c39a6b'));
  parts.push(paint(cyl(0.48, 0.52, h, 8, 0, h / 2 + 0.35, 0), '#d8b184'));
  if (!broken) {
    parts.push(paint(cyl(0.66, 0.56, 0.42, 8, 0, h + 0.55, 0), '#c39a6b'));
    parts.push(paint(box(1.35, 0.22, 1.35, 0, h + 0.85, 0), '#caa274'));
  } else {
    parts.push(paint(new THREE.IcosahedronGeometry(0.5, 0), '#d8b184').translate(0, h + 0.4, 0));
  }
  const m = mergeGeometries(parts); m.computeVertexNormals(); return m;
}

// ---------- placement -----------------------------------------------------
const rng = (() => { let s = 1337; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();

export function buildScenery(scene, colliders) {
  const groups = [];
  const inst = (geo, placements, tint = null) => {
    if (!placements.length) return null;
    const mesh = new THREE.InstancedMesh(geo, MAT, placements.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    placements.forEach((pl, i) => {
      e.set(pl.rx || 0, pl.ry || 0, pl.rz || 0);
      q.setFromEuler(e);
      s.set(pl.sx ?? pl.s ?? 1, pl.sy ?? pl.s ?? 1, pl.sz ?? pl.s ?? 1);
      p.set(pl.x, pl.y, pl.z);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      if (tint) {
        col.set(tint[Math.floor(rng() * tint.length)]);
        mesh.setColorAt(i, col);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = true;
    scene.add(mesh);
    groups.push(mesh);
    return mesh;
  };

  const addCol = (x, z, r) => colliders.push({ x, z, r });

  // ---- palms around the oasis + beach
  const palms = [];
  const palmSpots = [];
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 6 + rng() * 15;
    palmSpots.push([-46 + Math.cos(a) * rad, 16 + Math.sin(a) * rad]);
  }
  for (let i = 0; i < 40; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 48 + rng() * 26;
    palmSpots.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  }
  for (const [x, z] of palmSpots) {
    const y = heightAt(x, z);
    if (y < 0.85 || y > 7) continue;
    palms.push({ x, y: y - 0.1, z, ry: rng() * 6.28, s: 0.85 + rng() * 0.5 });
    addCol(x, z, 0.55);
  }
  inst(palmGeo(0), palms.filter((_, i) => i % 3 === 0));
  inst(palmGeo(1), palms.filter((_, i) => i % 3 === 1));
  inst(palmGeo(2), palms.filter((_, i) => i % 3 === 2));

  // ---- rocks
  const rocks = [];
  for (let i = 0; i < 110; i++) {
    const a = rng() * Math.PI * 2, rad = 8 + rng() * 78;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const y = heightAt(x, z);
    if (y < 0.5) continue;
    const s = 0.5 + rng() * 1.9;
    rocks.push({ x, y: y - 0.25 * s, z, ry: rng() * 6.28, s, sy: s * (0.7 + rng() * 0.6) });
    if (s > 0.9) addCol(x, z, s * 0.75);
  }
  inst(rockGeo(1), rocks.filter((_, i) => i % 2 === 0), ['#ffffff', '#e8dcc8', '#d8c8b0']);
  inst(rockGeo(2), rocks.filter((_, i) => i % 2 === 1), ['#ffffff', '#f0e6d4']);

  // ---- dry bushes + grass tufts
  const bushes = [], grass = [];
  for (let i = 0; i < 190; i++) {
    const a = rng() * 6.28, rad = 10 + rng() * 76;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const y = heightAt(x, z);
    if (y < 1.0) continue;
    if (rng() < 0.55) bushes.push({ x, y, z, ry: rng() * 6.28, s: 0.7 + rng() * 0.7 });
    else grass.push({ x, y, z, ry: rng() * 6.28, s: 0.8 + rng() * 0.9 });
  }
  inst(bushGeo(), bushes, ['#ffffff', '#e6e2c8', '#d9dfae']);
  inst(grassGeo(), grass, ['#ffffff', '#efe6c8']);

  // ---- big rock mesas (skyline)
  const mesas = [
    [-72, -42, 1.35], [74, 46, 1.1], [-32, 64, 0.9], [80, 8, 1.2], [-6, -80, 1.0],
  ];
  for (const [mx, mz, sc] of mesas) {
    const y = heightAt(mx, mz);
    if (y < 0.9) continue;
    const parts = [];
    const tiers = 3;
    let ty = 0, rad = 11 * sc;
    for (let t = 0; t < tiers; t++) {
      const h = (5.5 - t) * sc;
      parts.push(paint(cyl(rad * 0.82, rad, h, 7, 0, ty + h / 2, 0), t % 2 ? '#b5834f' : '#c08f5c'));
      ty += h; rad *= 0.68;
    }
    parts.push(paint(cyl(rad * 0.9, rad * 0.95, 1.2, 7, 0, ty + 0.6, 0), '#a97747'));
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = new THREE.Mesh(g, MAT); m.position.set(mx, y - 0.6, mz); m.rotation.y = mx * 0.11; scene.add(m);
    addCol(mx, mz, 8 * sc);
  }

  return groups;
}

// ---------- distant mountains ---------------------------------------------
export function buildMountains(scene) {
  const parts = [];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + 0.3;
    const rad = 165 + (i % 3) * 34;
    const h = 30 + ((i * 37) % 40);
    const r = 26 + ((i * 13) % 22);
    const g = new THREE.ConeGeometry(r, h, 5 + (i % 3));
    g.rotateY(i * 0.7);
    g.translate(Math.cos(a) * rad, h / 2 - 8, Math.sin(a) * rad);
    parts.push(paint(g, i % 2 ? '#b9a58c' : '#a8927a'));
  }
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

// ---------- landmarks -----------------------------------------------------
export function buildLandmarks(scene, colliders) {
  const add = (geo) => { const m = new THREE.Mesh(geo, MAT); scene.add(m); return m; };
  const addCol = (x, z, r) => colliders.push({ x, z, r });

  // ===== spawn plaza (south) =====
  {
    const y = heightAt(0, 46);
    const parts = [];
    parts.push(paint(cyl(9, 9.6, 0.5, 18, 0, 0.25, 0), '#cfae7e'));
    parts.push(paint(cyl(6.2, 6.2, 0.56, 18, 0, 0.28, 0), '#dcbe92'));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(a) * 8.1, pz = Math.sin(a) * 8.1;
      parts.push(paint(cyl(0.55, 0.65, 3.2, 8, px, 1.85, pz), '#d3ac7c'));
      parts.push(paint(box(1.2, 0.22, 1.2, px, 3.55, pz), '#c39a6b'));
      addCol(px, pz, 0.7);
    }
    // gateway arch facing the temple
    parts.push(paint(box(1.0, 5.0, 1.0, -3.4, 2.5, -7.4), '#d8b184'));
    parts.push(paint(box(1.0, 5.0, 1.0, 3.4, 2.5, -7.4), '#d8b184'));
    parts.push(paint(box(8.4, 0.9, 1.1, 0, 5.3, -7.4), '#c39a6b'));
    addCol(-3.4, 46 - 7.4, 0.75); addCol(3.4, 46 - 7.4, 0.75);
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = add(g); m.position.set(0, y - 0.40, 46);
    // campfire
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.0, 5), new THREE.MeshBasicMaterial({ color: '#ff9a3c' }));
    fire.position.set(0, y + 0.9, 50.5); scene.add(fire);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.16, 5, 12), new THREE.MeshLambertMaterial({ color: '#7a6248', flatShading: true }));
    ring.rotation.x = Math.PI / 2; ring.position.set(0, y + 0.35, 50.5); scene.add(ring);
    addCol(0, 50.5, 0.9);
    scene.userData.fire = fire;
  }

  // ===== temple plateau =====
  {
    const y = heightAt(0, 0);
    const parts = [];
    parts.push(paint(cyl(13.5, 14.5, 1.2, 24, 0, 0.6, 0), '#d9bd93'));
    parts.push(paint(cyl(10.5, 10.5, 1.5, 24, 0, 0.75, 0), '#e2c9a1'));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const px = Math.cos(a) * 12, pz = Math.sin(a) * 12;
      const broken = i % 3 === 1;
      const h = broken ? 2.2 : 4.6;
      parts.push(paint(cyl(0.66, 0.74, 0.3, 8, px, 1.35, pz), '#c39a6b'));
      parts.push(paint(cyl(0.5, 0.56, h, 8, px, 1.5 + h / 2, pz), '#e0bb8d'));
      if (!broken) parts.push(paint(box(1.4, 0.24, 1.4, px, 1.5 + h + 0.12, pz), '#caa274'));
      addCol(px, pz, 0.8);
    }
    // altar at the north side
    parts.push(paint(box(3.2, 0.9, 2.2, 0, 1.95, -4.5), '#c8a072'));
    parts.push(paint(box(3.6, 0.22, 2.6, 0, 2.45, -4.5), '#dcc094'));
    addCol(0, -4.5, 1.7);
    // stairs to the south
    for (let i = 0; i < 6; i++) {
      parts.push(paint(box(6.5, 0.55, 1.5, 0, 0.2 + i * 0.52, 15.5 - i * 1.5), '#d5b287'));
    }
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = add(g); m.position.set(0, y - 0.2, 0);
  }

  // ===== east ruins =====
  {
    const cx = 50, cz = -6, y = heightAt(cx, cz);
    const parts = [];
    const wall = (x, z, w, d, h, ry = 0) => {
      parts.push(paint(box(w, h, d, x, h / 2, z, ry), '#d3ae80'));
      colliders.push({ x: cx + x, z: cz + z, r: Math.max(w, d) * 0.62 });
    };
    wall(0, -6, 12, 0.9, 2.6);
    wall(-6, -1, 0.9, 10, 2.1);
    wall(6, -1, 0.9, 10, 3.0);
    wall(0, 4, 9, 0.9, 1.5);
    wall(-3.5, 4.6, 0.8, 3, 0.9);
    for (let i = 0; i < 3; i++) {
      parts.push(paint(cyl(0.42, 0.48, 2.4, 7, -2 + i * 2.2, 1.2, -3), '#e0bb8d'));
    }
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = add(g); m.position.set(cx, y - 0.15, cz);
  }

  // ===== stone circle (west) =====
  {
    const cx = -26, cz = -18, y = heightAt(cx, cz);
    const parts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * 5.5, pz = Math.sin(a) * 5.5;
      parts.push(paint(box(1.1, 3.2 + (i % 2) * 0.8, 0.7, px, 1.6, pz, a), '#b98d63'));
      addCol(cx + px, cz + pz, 0.9);
    }
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = add(g); m.position.set(cx, y - 0.1, cz);
  }

  // ===== watchtower (east-south) =====
  {
    const cx = 34, cz = 26, y = heightAt(cx, cz);
    const parts = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      const px = Math.cos(a) * 2.2, pz = Math.sin(a) * 2.2;
      parts.push(paint(box(0.8, 6.2, 0.8, px, 3.1, pz), '#c9a173'));
      addCol(cx + px, cz + pz, 0.7);
    }
    parts.push(paint(box(5.6, 0.6, 5.6, 0, 6.3, 0), '#b98d63'));
    parts.push(paint(box(1.6, 1.1, 1.6, 1.4, 7.1, 1.4), '#a97f57'));
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = add(g); m.position.set(cx, y - 0.1, cz);
  }

  // ===== shipwreck on the south-west beach =====
  {
    const cx = -62, cz = 34, y = Math.max(heightAt(cx, cz), WATER_Y - 0.4);
    const parts = [];
    parts.push(paint(box(4.2, 1.5, 12, 0, 0.7, 0, 0), '#8a6743'));
    parts.push(paint(box(3.4, 0.9, 10, 0, 1.5, 0), '#9c754c'));
    parts.push(paint(box(0.35, 6.5, 0.35, 0, 4.6, 1.5), '#7a5a3a'));
    parts.push(paint(box(3.2, 0.3, 0.3, 0.6, 6.6, 1.5), '#8a6743'));
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = add(g); m.position.set(cx, y, cz); m.rotation.set(0.06, 0.5, 0.16);
    colliders.push({ x: cx, z: cz, r: 4.2 });
  }

  // ===== beach tent (north-east) =====
  {
    const cx = 40, cz = -52, y = heightAt(cx, cz);
    const parts = [];
    const t = new THREE.ConeGeometry(4.2, 3.2, 4);
    t.translate(0, 1.6, 0);
    parts.push(paint(t, '#b8573f'));
    parts.push(paint(box(0.25, 3.0, 0.25, 0, 1.5, 0), '#6d4a30'));
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = add(g); m.position.set(cx, y, cz); m.rotation.y = 0.4;
    colliders.push({ x: cx, z: cz, r: 2.6 });
  }

  // ===== broken obelisk near the middle =====
  {
    const cx = 12, cz = 20, y = heightAt(cx, cz);
    const parts = [
      paint(box(1.5, 0.5, 1.5, 0, 0.25, 0), '#c39a6b'),
      paint(cyl(0.35, 0.75, 5.2, 4, 0, 3.0, 0), '#d8b184'),
      paint(new THREE.IcosahedronGeometry(0.55, 0), '#d8b184').translate(0.3, 5.7, 0),
    ];
    const g = mergeGeometries(parts); g.computeVertexNormals();
    const m = add(g); m.position.set(cx, y - 0.1, cz); m.rotation.y = 0.5;
    colliders.push({ x: cx, z: cz, r: 1.0 });
  }

  return scene;
}

export function makeChest() {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: '#8a5a33', flatShading: true });
  const goldMat = new THREE.MeshLambertMaterial({ color: '#e8b64c', emissive: '#6b4a10', flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.78, 0.9), woodMat);
  body.position.y = 0.39; g.add(body);
  for (const x of [-0.55, 0.55]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.94), goldMat);
    band.position.set(x, 0.39, 0); g.add(band);
  }
  const lid = new THREE.Group();
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 0.95), woodMat);
  lidMesh.position.set(0, 0.15, 0.0); lid.add(lidMesh);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.1), goldMat);
  lock.position.set(0, 0.1, 0.5); lid.add(lock);
  lid.position.set(0, 0.78, -0.45);
  g.add(lid);
  g.userData.lid = lid;
  // glow ring on the ground
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.35, 20),
    new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.42, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
  g.userData.ring = ring;
  return g;
}

export function makeCoin() {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 0.07, 10),
    new THREE.MeshLambertMaterial({ color: '#f2c14e', emissive: '#6a4a08', flatShading: true })
  );
  m.rotation.x = Math.PI / 2;
  return m;
}
