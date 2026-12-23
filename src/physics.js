import * as THREE from 'three';
import { heightAt, WATER_Y } from './terrain.js';

export const GRAV = 24;
export const JUMP_V = 8.2;

export function buildGrid(colliders, cell = 8) {
  const grid = new Map();
  for (const c of colliders) {
    const minX = Math.floor((c.x - c.r) / cell), maxX = Math.floor((c.x + c.r) / cell);
    const minZ = Math.floor((c.z - c.r) / cell), maxZ = Math.floor((c.z + c.r) / cell);
    for (let gx = minX; gx <= maxX; gx++) {
      for (let gz = minZ; gz <= maxZ; gz++) {
        const k = gx + ',' + gz;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(c);
      }
    }
  }
  return { grid, cell };
}

export function groundAt(x, z) { return heightAt(x, z); }

export function blockedWater(x, z) { return heightAt(x, z) < WATER_Y - 0.85; }

export function resolveCollisions(pos, radius, gridObj) {
  if (!gridObj) return;
  const { grid, cell } = gridObj;
  const gx = Math.floor(pos.x / cell), gz = Math.floor(pos.z / cell);
  for (let ix = gx - 1; ix <= gx + 1; ix++) {
    for (let iz = gz - 1; iz <= gz + 1; iz++) {
      const list = grid.get(ix + ',' + iz);
      if (!list) continue;
      for (const c of list) {
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const d = Math.hypot(dx, dz);
        const min = c.r + radius;
        if (d < min && d > 0.0001) {
          const push = (min - d);
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        }
      }
    }
  }
}

// body: {pos:Vector3, vel:Vector3, yaw, onGround, radius}
export function stepBody(body, dt, wishX, wishZ, wantJump, speed, gridObj) {
  const accel = body.onGround ? 46 : 16;
  const targetVX = wishX * speed, targetVZ = wishZ * speed;
  body.vel.x += (targetVX - body.vel.x) * Math.min(1, accel * dt);
  body.vel.z += (targetVZ - body.vel.z) * Math.min(1, accel * dt);
  if (Math.abs(body.vel.x) < 0.01) body.vel.x = 0;
  if (Math.abs(body.vel.z) < 0.01) body.vel.z = 0;

  if (wantJump && body.onGround) {
    body.vel.y = JUMP_V;
    body.onGround = false;
  }
  body.vel.y -= GRAV * dt;
  if (body.vel.y < -40) body.vel.y = -40;

  // horizontal move with water + collision checks
  const nx = body.pos.x + body.vel.x * dt;
  const nz = body.pos.z + body.vel.z * dt;
  if (!blockedWater(nx, body.pos.z)) body.pos.x = nx; else body.vel.x = 0;
  if (!blockedWater(body.pos.x, nz)) body.pos.z = nz; else body.vel.z = 0;

  resolveCollisions(body.pos, body.radius || 0.42, gridObj);

  // keep inside the island
  const r = Math.hypot(body.pos.x, body.pos.z);
  if (r > 96) { body.pos.x *= 96 / r; body.pos.z *= 96 / r; }

  body.pos.y += body.vel.y * dt;
  const gh = groundAt(body.pos.x, body.pos.z);
  if (body.pos.y <= gh) {
    body.pos.y = gh;
    if (!body.onGround && body.vel.y < -6) body.landed = true;
    body.vel.y = 0;
    body.onGround = true;
  } else if (body.pos.y > gh + 0.06) {
    body.onGround = false;
  }

  // face movement direction
  const sp = Math.hypot(body.vel.x, body.vel.z);
  if (sp > 0.35) {
    const want = Math.atan2(body.vel.x, body.vel.z);
    let d = want - body.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    body.yaw += d * Math.min(1, 14 * dt);
  }
  return sp;
}

export function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export const tmpV = new THREE.Vector3();
