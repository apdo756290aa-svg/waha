import * as THREE from 'three';

export const WATER_Y = 0.42;

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---- island height field (units = meters) --------------------------------
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const dunes =
    Math.sin(x * 0.038) * Math.cos(z * 0.033) * 2.2 +
    Math.sin(x * 0.09 + 1.7) * Math.sin(z * 0.075 + 0.4) * 0.9 +
    Math.cos(x * 0.017 + 2.1) * Math.cos(z * 0.014) * 2.0 +
    Math.sin((x + z) * 0.16) * 0.35;

  let h = 2.6 + dunes;
  h += 7.4 * smoothstep(31, 17, r);                                  // temple plateau
  h += 2.9 * smoothstep(23, 7, Math.hypot(x - 50, z + 6));            // eastern ruins
  h += 3.4 * smoothstep(26, 6, Math.hypot(x + 18, z + 62));           // northern dune
  h -= 3.1 * smoothstep(13, 3, Math.hypot(x + 46, z - 16));           // oasis pond

  // flat spawn plaza
  const flat = smoothstep(21, 13, Math.hypot(x, z - 46));
  h = h * (1 - flat) + 1.95 * flat;

  const shore = smoothstep(56, 76, r);
  h = h * (1 - shore) + 0.7 * shore;
  h -= smoothstep(76, 98, r) * 11;
  return h;
}

export const PATHS = [
  [[0, 43], [0, 20]],
  [[0, 43], [22, 34], [44, 6]],
  [[0, 44], [-26, 34], [-44, 22]],
  [[0, 22], [-14, 4], [-26, -16]],
  [[0, 44], [12, 56], [30, 58]],
];

function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const wx = px - ax, wz = pz - az;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz || 1)));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

export function pathDist(x, z) {
  let d = 999;
  for (const line of PATHS) {
    for (let i = 0; i < line.length - 1; i++) {
      d = Math.min(d, segDist(x, z, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
    }
  }
  return d;
}

const C = {
  wet: new THREE.Color('#a98a5f'),
  sand: new THREE.Color('#e3bf87'),
  sandLight: new THREE.Color('#efd4a3'),
  dry: new THREE.Color('#c9a96f'),
  rock: new THREE.Color('#a9764d'),
  grass: new THREE.Color('#8fa05c'),
  path: new THREE.Color('#c2a075'),
};

export function buildTerrain(scene) {
  const SIZE = 220, SEG = 110;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const n = (x, z) => (Math.sin(x * 1.7 + z * 2.3) * 43758.5 % 1 + 1) % 1;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);

    // slope estimate
    const e = 0.8;
    const dy = Math.abs(heightAt(x + e, z) - heightAt(x - e, z)) + Math.abs(heightAt(x, z + e) - heightAt(x, z - e));
    const slope = Math.min(1, dy / 2.4);
    const rnd = n(x, z) * 0.5 + n(z, x) * 0.5;

    if (y < 0.95) c.copy(C.wet);
    else if (y < 1.9) c.copy(C.sand).lerp(C.sandLight, rnd * 0.5);
    else c.copy(C.sand).lerp(C.dry, rnd * 0.55);

    c.lerp(C.rock, slope * 0.85);
    if (y > 8.5) c.lerp(C.rock, Math.min(1, (y - 8.5) * 0.5) * 0.45);
    const pd = pathDist(x, z);
    if (pd < 2.6) c.lerp(C.path, (1 - pd / 2.6) * 0.6);
    if (y > 6.4) c.lerp(C.grass, Math.min(1, (y - 6.4) * 0.35) * 0.25);
    const shade = 0.92 + rnd * 0.16;
    colors[i * 3] = c.r * shade;
    colors[i * 3 + 1] = c.g * shade;
    colors[i * 3 + 2] = c.b * shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  scene.add(mesh);

  // seabed skirt so the horizon never shows a hole
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(108, 108, 26, 48, 1, true),
    new THREE.MeshLambertMaterial({ color: '#3d6b73', flatShading: true, side: THREE.BackSide })
  );
  skirt.position.y = -9;
  scene.add(skirt);

  return mesh;
}

// ---- water ---------------------------------------------------------------
export function buildWater(scene) {
  const geo = new THREE.PlaneGeometry(420, 420, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color('#63d7d2') },
      uDeep: { value: new THREE.Color('#13707f') },
      uFog: { value: new THREE.Color('#f0d3a4') },
      uFogNear: { value: 80 },
      uFogFar: { value: 250 },
      uSun: { value: new THREE.Vector3(0.55, 0.42, 0.72).normalize() },
    },
    vertexShader: `
      varying vec3 vWorld;
      varying float vDist;
      uniform float uTime;
      void main(){
        vec3 p = position;
        p.y += sin(p.x*0.09 + uTime*1.1)*0.11 + cos(p.z*0.11 - uTime*0.9)*0.09;
        vec4 wp = modelMatrix * vec4(p,1.0);
        vWorld = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vWorld;
      varying float vDist;
      uniform vec3 uShallow, uDeep, uFog, uSun;
      uniform float uFogNear, uFogFar, uTime;
      void main(){
        float r = length(vWorld.xz);
        vec3 col = mix(uShallow, uDeep, smoothstep(58.0, 130.0, r));
        // cheap moving sparkle bands
        float w = sin(vWorld.x*0.42 + uTime*1.6) * cos(vWorld.z*0.37 - uTime*1.2);
        col += pow(max(w,0.0), 6.0) * 0.28;
        // view-angle sheen
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - clamp(V.y,0.0,1.0), 3.0);
        col = mix(col, uShallow*1.25, fres*0.5);
        float f = smoothstep(uFogNear, uFogFar, vDist);
        col = mix(col, uFog, f);
        gl_FragColor = vec4(col, mix(0.86, 0.97, fres));
      }`,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WATER_Y;
  mesh.renderOrder = 1;
  scene.add(mesh);
  return mesh;
}

// ---- sky + sun -----------------------------------------------------------
export function buildSky(scene) {
  const geo = new THREE.SphereGeometry(320, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#2f6f8e') },
      uMid: { value: new THREE.Color('#9fc6c9') },
      uHorizon: { value: new THREE.Color('#f6d5a2') },
      uSunDir: { value: new THREE.Vector3(0.55, 0.34, 0.72).normalize() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uTop, uMid, uHorizon, uSunDir;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uTop, smoothstep(0.2, 0.85, h));
        float d = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.82, 0.55) * pow(d, 900.0) * 6.0;
        col += vec3(1.0, 0.72, 0.42) * pow(d, 14.0) * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  scene.add(sky);
  return sky;
}

export function buildLights(scene) {
  const hemi = new THREE.HemisphereLight('#ffe4b8', '#8a6a45', 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d2', 1.35);
  sun.position.set(60, 82, 74);
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#8fd2e0', 0.35);
  fill.position.set(-50, 30, -60);
  scene.add(fill);
  return { hemi, sun, fill };
}
