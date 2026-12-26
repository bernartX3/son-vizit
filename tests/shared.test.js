import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { CollisionWorld, isBlocked } from '../shared/collision.js';
import { PLAYER, STAMINA, TICK_DT, TICK_RATE } from '../shared/constants.js';
import { buildKabul } from '../shared/level/kabul.js';
import { levelColliders } from '../shared/level/builder.js';
import { BUTTON, bodyHeight, createInput, createPlayer, stepPlayer } from '../shared/player.js';
import { createWorld, findTarget, setDoor, settleDoors } from '../shared/world.js';

const FLOOR = { x0: -50, y0: -1, z0: -50, x1: 50, y1: 0, z1: 50 };
const NORTH = 0;
const EAST = -Math.PI / 2;
const WEST = Math.PI / 2;
const SOUTH = Math.PI;

function run(player, collision, seconds, change = {}) {
  const input = { ...createInput(), yaw: player.yaw, pitch: player.pitch, ...change };
  for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) stepPlayer(player, input, TICK_DT, collision);
  return player;
}

/** Oyuncuyu hedefe yürütür; varınca ya da süre dolunca durur. */
function walkTo(player, collision, x, z, { buttons = 0, seconds = 20 } = {}) {
  for (let i = 0; i < seconds * TICK_RATE; i++) {
    const dx = x - player.x;
    const dz = z - player.z;
    if (Math.hypot(dx, dz) < 0.12) return true;
    stepPlayer(player, { moveX: 0, moveZ: 1, yaw: Math.atan2(-dx, -dz), pitch: 0, buttons }, TICK_DT, collision);
  }
  return false;
}

describe('hareket', () => {
  test('yürüme, koşma ve çömelme hızları', () => {
    const world = new CollisionWorld([FLOOR]);
    const speed = (buttons) => {
      const p = run(createPlayer(), world, 1, { moveZ: 1, buttons });
      return Math.hypot(p.vx, p.vz);
    };
    assert.ok(Math.abs(speed(0) - PLAYER.walkSpeed) < 0.01);
    assert.ok(Math.abs(speed(BUTTON.SPRINT) - PLAYER.sprintSpeed) < 0.01);
    assert.ok(Math.abs(speed(BUTTON.CROUCH) - PLAYER.crouchSpeed) < 0.01);
  });

  test('yaw 0 iken ileri -Z, sağ +X; çapraz yürüyüş daha hızlı değil', () => {
    const world = new CollisionWorld([FLOOR]);
    const forward = run(createPlayer(), world, 1, { moveZ: 1 });
    assert.ok(forward.z < -1 && Math.abs(forward.x) < 1e-9);
    const right = run(createPlayer(), world, 1, { moveX: 1 });
    assert.ok(right.x > 1 && Math.abs(right.z) < 1e-9);
    const both = run(createPlayer(), world, 1, { moveX: 1, moveZ: 1 });
    assert.ok(Math.hypot(both.vx, both.vz) <= PLAYER.walkSpeed + 1e-6);
  });

  test('duvardan geçmez, duvar boyunca kayar', () => {
    const world = new CollisionWorld([FLOOR, { x0: 2, y0: 0, z0: -50, x1: 2.05, y1: 3, z1: 50 }]);
    const p = run(createPlayer(), world, 3, { moveX: 1, moveZ: 1, buttons: BUTTON.SPRINT });
    assert.ok(p.x <= 2 - PLAYER.radius + 1e-3, `x=${p.x}`);
    assert.ok(p.z < -4, `z=${p.z}`);
  });

  test('0,3 m basamağı çıkar, 0,5 m engeli çıkmaz', () => {
    const at = (top) => new CollisionWorld([FLOOR, { x0: -5, y0: 0, z0: -10, x1: 5, y1: top, z1: -2 }]);
    assert.equal(run(createPlayer(), at(0.3), 2, { moveZ: 1 }).y, 0.3);
    const stopped = run(createPlayer(), at(0.5), 2, { moveZ: 1 });
    assert.equal(stopped.y, 0);
    assert.ok(stopped.z > -2);
  });

  test('alçak geçitte ayağa kalkamaz, çıkınca kalkar', () => {
    const world = new CollisionWorld([FLOOR, { x0: -5, y0: 1.15, z0: -4, x1: 5, y1: 3, z1: -2 }]);
    const upright = run(createPlayer(), world, 3, { moveZ: 1 });
    assert.ok(upright.z > -2, 'ayakta girememeli');
    const p = createPlayer();
    while (p.z > -3) stepPlayer(p, { ...createInput(), moveZ: 1, buttons: BUTTON.CROUCH }, TICK_DT, world);
    run(p, world, 0.5);
    assert.equal(p.crouched, true);
    run(p, world, 4, { moveZ: 1 });
    assert.equal(p.crouched, false);
  });

  test('düşünce yere iner ve çarpma hızını bildirir', () => {
    const world = new CollisionWorld([FLOOR]);
    const p = createPlayer({ y: 4 });
    p.grounded = false;
    let impact = 0;
    for (let i = 0; i < TICK_RATE * 2; i++) {
      stepPlayer(p, createInput(), TICK_DT, world);
      impact = Math.max(impact, p.impact);
    }
    assert.equal(p.y, 0);
    assert.ok(Math.abs(impact - Math.sqrt(2 * PLAYER.gravity * 4)) < 0.5, `çarpma=${impact}`);
  });

  test('bozuk girdi durumu bozmaz', () => {
    const world = new CollisionWorld([FLOOR]);
    const p = run(createPlayer(), world, 0.5, { moveX: NaN, moveZ: 1e9 });
    assert.ok(Number.isFinite(p.x) && Math.hypot(p.vx, p.vz) <= PLAYER.walkSpeed + 1e-6);
  });

  test('aynı girdi aynı sonucu verir', () => {
    const level = buildKabul();
    const play = () => {
      const { collision } = createWorld(level);
      const p = createPlayer(level.spawn);
      for (let i = 0; i < 1200; i++) {
        stepPlayer(p, {
          moveX: Math.sin(i * 0.05), moveZ: Math.cos(i * 0.021), yaw: i * 0.013, pitch: 0, buttons: i % 7,
        }, TICK_DT, collision);
      }
      return p;
    };
    assert.deepEqual(play(), play());
  });
});

describe('dayanıklılık ve fener', () => {
  test('koşu tükenir, tükenince koşulamaz, dinlenince geri gelir', () => {
    const world = new CollisionWorld([FLOOR]);
    const p = createPlayer();
    run(p, world, 1 / STAMINA.drainPerSecond + 0.2, { moveZ: 1, buttons: BUTTON.SPRINT });
    assert.equal(p.exhausted, true);
    assert.equal(p.sprinting, false);
    run(p, world, 5);
    assert.equal(p.exhausted, false);
  });

  test('pil biter, yedekle yenilenir', () => {
    const world = new CollisionWorld([FLOOR]);
    const p = createPlayer();
    run(p, world, 215, { buttons: BUTTON.FLASHLIGHT });
    assert.equal(p.battery, 0);
    assert.equal(p.flashlightOn, false);
    stepPlayer(p, { ...createInput(), buttons: BUTTON.FLASHLIGHT | BUTTON.RELOAD }, TICK_DT, world);
    assert.equal(p.flashlightOn, true);
    assert.equal(p.spares, 0);
  });
});

describe('kabul haritası', () => {
  const level = buildKabul();

  test('kutular geçerli, kimlikler tekil', () => {
    for (const s of level.solids) {
      assert.ok(s.x1 > s.x0 && s.y1 > s.y0 && s.z1 > s.z0, JSON.stringify(s));
    }
    const ids = [...level.doors, ...level.pickups].map((d) => d.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  test('doğuş noktası boş', () => {
    const { collision } = createWorld(level);
    assert.equal(isBlocked(collision, level.spawn.x, level.spawn.y, level.spawn.z, PLAYER.radius, PLAYER.standHeight), false);
  });

  test('merdivenle galeriye çıkılır, kırık korkuluktan hole düşülür', () => {
    const { collision } = createWorld(level);
    const p = createPlayer(level.spawn);
    for (const [x, z] of [[5.4, -1], [7, -1], [7, -9.6], [0, -10]]) {
      assert.ok(walkTo(p, collision, x, z), `${x},${z} noktasına varamadı (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
    }
    assert.ok(Math.abs(p.y - 4) < 1e-6, `galeri yüksekliği ${p.y}`);
    walkTo(p, collision, 0, -7, { seconds: 4 });
    run(p, collision, 1);
    assert.equal(p.y, 0);
    assert.equal(p.grounded, true);
  });

  test('korkuluklar düşmeyi engeller', () => {
    const { collision } = createWorld(level);
    const p = createPlayer({ x: 3, y: 4, z: -9.6 });
    run(p, collision, 3, { moveZ: 1, yaw: SOUTH });
    assert.equal(p.y, 4);
    const s = createPlayer({ x: 7, y: 2, z: -4.95 });
    run(s, collision, 3, { moveZ: 1, yaw: WEST });
    assert.ok(s.x > 6.2 && s.y > 1, `x=${s.x} y=${s.y}`);
  });

  test('kapı: bak, aç, geç, kapat', () => {
    const world = createWorld(level);
    const p = createPlayer({ x: 0, y: 0, z: -17.1, yaw: EAST });
    p.pitch = -0.2;
    assert.equal(findTarget(world, p)?.id, 'muayene');
    assert.equal(walkTo(p, world.collision, 3, -17.1, { seconds: 2 }), false, 'kapalı kapıdan geçti');
    assert.equal(setDoor(world, 'muayene', true, [p]), true);
    assert.equal(walkTo(p, world.collision, 1.35, -17.1), true);
    assert.equal(setDoor(world, 'muayene', false, [p]), false, 'eşikteki oyuncunun üstüne kapandı');
    assert.equal(world.doors.get('muayene').open, true);
    assert.ok(walkTo(p, world.collision, 3, -17.1));
  });

  test('açık kanat katıdır ama altında kalanı sıkıştırmaz', () => {
    const world = createWorld(level);
    const door = world.doors.get('muayene');
    const { openBox } = door;
    const p = createPlayer({ x: (openBox.x0 + openBox.x1) / 2, y: 0, z: (openBox.z0 + openBox.z1) / 2 });
    setDoor(world, 'muayene', true, [p]);
    assert.equal(door.leaf.enabled, false);
    p.z += 2;
    settleDoors(world, [p]);
    assert.equal(door.leaf.enabled, true);
  });

  test('gizli koğuşa yalnız çömelerek girilir ve pil alınır', () => {
    const world = createWorld(level);
    setDoor(world, 'arsiv', true);
    const p = createPlayer({ x: 0, y: 0, z: -23.1 });
    for (const [x, z] of [[-2.5, -23.1], [-2.4, -21.7], [-3, -21.7], [-2.7, -20.5], [-5, -19.75]]) {
      assert.ok(walkTo(p, world.collision, x, z, { seconds: 6 }), `${x},${z}: ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
    }
    assert.equal(walkTo(p, world.collision, -5, -17.8, { seconds: 3 }), false, 'ayakta geçti');
    assert.ok(walkTo(p, world.collision, -5, -19.75));
    assert.ok(walkTo(p, world.collision, -5, -17.8, { buttons: BUTTON.CROUCH, seconds: 6 }));
    run(p, world.collision, 0.2);
    assert.equal(p.crouched, false);

    assert.ok(walkTo(p, world.collision, -6, -16.3));
    const dx = -6.1 - p.x;
    const dz = -15.1 - p.z;
    p.yaw = Math.atan2(-dx, -dz);
    p.pitch = Math.atan2(0.645 - PLAYER.standEye, Math.hypot(dx, dz));
    const target = findTarget(world, p);
    assert.equal(target?.kind, 'item');
    target.entity.taken = true;
    assert.equal(findTarget(world, p), null);
  });

  test('duvarın arkasındaki eşyaya uzanılamaz', () => {
    const world = createWorld(level);
    const wall = world.collision.add({ x0: 3, y0: 0, z0: -15.8, x1: 5, y1: 3, z1: -15.7 });
    const p = createPlayer({ x: 3.9, y: 0, z: -16.4, yaw: SOUTH });
    p.pitch = Math.atan2(0.785 - PLAYER.standEye, 1.35);
    assert.equal(findTarget(world, p), null);
    wall.enabled = false;
    assert.equal(findTarget(world, p)?.id, 'pil-muayene');
  });

  test('rastgele 40 oyuncu 60 saniyede haritadan çıkamaz, duvara gömülmez', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const world = createWorld(level);
    for (const door of world.doors.values()) if (!door.def.locked) setDoor(world, door.def.id, true);
    for (let n = 0; n < 40; n++) {
      const p = createPlayer(level.spawn);
      const input = createInput();
      for (let i = 0; i < 60 * TICK_RATE; i++) {
        if (i % 25 === 0) {
          input.yaw += (random() - 0.5) * 2.4;
          input.moveZ = random() < 0.9 ? 1 : -1;
          input.moveX = random() * 2 - 1;
          input.buttons = random() < 0.5 ? BUTTON.SPRINT : random() < 0.4 ? BUTTON.CROUCH : 0;
        }
        stepPlayer(p, input, TICK_DT, world.collision);
        assert.ok(p.y > -0.01 && p.y < 4.01 && p.x > -7.9 && p.x < 7.9 && p.z < 0 && p.z > -32,
          `oyuncu ${n}, tik ${i}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`);
        assert.equal(isBlocked(world.collision, p.x, p.y + PLAYER.stepHeight, p.z, PLAYER.radius - 0.02, bodyHeight(p) - PLAYER.stepHeight), false,
          `oyuncu ${n} gömüldü, tik ${i}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`);
      }
    }
  });

  test('ışın ilk engelde durur', () => {
    const world = new CollisionWorld(levelColliders(level));
    const hit = world.raycast(0, 2, -1.3, 1, 0, 0, 20);
    assert.ok(Math.abs(hit.distance - 7.85) < 1e-6, `uzaklık ${hit.distance}`);
    assert.equal(hit.box.material, 'wall');
  });
});
