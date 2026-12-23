import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { makeChest, makeCoin } from './props.js';

export const CHEST_SPOTS = [
  { x: 0, z: -2.5, tag: 'المعبد' },
  { x: 50, z: -3, tag: 'الأطلال الشرقية' },
  { x: -26, z: -18, tag: 'دايرة الحجر' },
  { x: 34, z: 26, tag: 'برج المراقبة' },
  { x: -62, z: 34, tag: 'السفينة الغرقانة' },
  { x: 40, z: -52, tag: 'خيمة الشط' },
  { x: -52, z: 22, tag: 'الواحة' },
  { x: -18, z: -62, tag: 'الكثبان' },
  { x: 18, z: 64, tag: 'شط الجنوب' },
  { x: -64, z: -8, tag: 'الصخور الغربية' },
  { x: 12, z: 8, tag: 'حرف الهضبة' },
  { x: 62, z: -18, tag: 'شط الشرق' },
];

const COIN_CLUSTERS = [
  { x: 0, z: 40, n: 4, r: 6 }, { x: 0, z: 12, n: 5, r: 7 }, { x: 0, z: -1, n: 4, r: 6 },
  { x: 50, z: -4, n: 5, r: 6 }, { x: -26, z: -18, n: 4, r: 5 }, { x: 34, z: 26, n: 4, r: 6 },
  { x: -46, z: 16, n: 5, r: 7 }, { x: -62, z: 34, n: 4, r: 5 }, { x: 40, z: -52, n: 4, r: 5 },
  { x: -18, z: -62, n: 4, r: 6 }, { x: 18, z: 64, n: 3, r: 5 }, { x: -64, z: -8, n: 3, r: 5 },
  { x: 24, z: 0, n: 3, r: 6 }, { x: -12, z: 34, n: 3, r: 6 }, { x: 62, z: -18, n: 3, r: 5 },
];

export const CHEST_RESPAWN = 26;
export const COIN_RESPAWN = 22;

export function createGameWorld(scene) {
  const chests = [];
  const chestGroup = new THREE.Group();
  scene.add(chestGroup);

  CHEST_SPOTS.forEach((spot, i) => {
    const g = makeChest();
    const y = Math.max(heightAt(spot.x, spot.z), 0.6);
    g.position.set(spot.x, y, spot.z);
    g.rotation.y = Math.random() * Math.PI * 2;
    chestGroup.add(g);
    chests.push({ i, group: g, x: spot.x, z: spot.z, y, tag: spot.tag, open: false, lidT: 0, respawnAt: 0 });
  });

  const coins = [];
  const coinGroup = new THREE.Group();
  scene.add(coinGroup);
  let ci = 0;
  for (const cl of COIN_CLUSTERS) {
    for (let k = 0; k < cl.n; k++) {
      const a = Math.random() * Math.PI * 2, rr = Math.random() * cl.r;
      const x = cl.x + Math.cos(a) * rr, z = cl.z + Math.sin(a) * rr;
      const y = heightAt(x, z);
      if (y < 0.75) continue;
      const m = makeCoin();
      m.position.set(x, y + 0.75, z);
      coinGroup.add(m);
      coins.push({ i: ci++, mesh: m, x, z, y: y + 0.75, taken: false, respawnAt: 0 });
    }
  }

  function setChestOpen(i, open, byName) {
    const c = chests[i];
    if (!c) return;
    c.open = open;
    if (open) {
      c.lidT = 0;
      c.respawnAt = performance.now() / 1000 + CHEST_RESPAWN;
      c.group.userData.ring.material.opacity = 0.0;
    } else {
      c.lidT = 0;
      c.group.userData.lid.rotation.x = 0;
      c.group.userData.ring.material.opacity = 0.42;
    }
  }

  function takeCoin(i) {
    const c = coins[i];
    if (!c || c.taken) return false;
    c.taken = true;
    c.mesh.visible = false;
    c.respawnAt = performance.now() / 1000 + COIN_RESPAWN;
    return true;
  }

  function update(dt, t) {
    for (const c of chests) {
      if (c.open) {
        c.lidT = Math.min(1, c.lidT + dt * 3.2);
        c.group.userData.lid.rotation.x = -1.9 * (1 - Math.pow(1 - c.lidT, 3));
        if (c.respawnAt && t > c.respawnAt) setChestOpen(c.i, false);
      } else {
        c.group.userData.ring.material.opacity = 0.28 + Math.sin(t * 3 + c.i) * 0.14;
        c.group.position.y = c.y + Math.sin(t * 1.6 + c.i) * 0.02;
      }
    }
    for (const c of coins) {
      if (c.taken) {
        if (c.respawnAt && t > c.respawnAt) { c.taken = false; c.mesh.visible = true; c.respawnAt = 0; }
      } else {
        c.mesh.rotation.z = t * 2.4 + c.i;
        c.mesh.position.y = c.y + Math.sin(t * 2.2 + c.i * 0.7) * 0.12;
      }
    }
  }

  function nearestChest(x, z, maxDist = 999) {
    let best = null, bd = maxDist;
    for (const c of chests) {
      if (c.open) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best ? { chest: best, dist: bd } : null;
  }

  return { chests, coins, update, setChestOpen, takeCoin, nearestChest };
}
