import * as THREE from 'three';

import { AvatarView } from './AvatarView.js';
import { EntityView } from './EntityView.js';

export function previewActors(lamps) {
  const group = new THREE.Group();
  const slots = [];
  const add = (view, name, pose) => {
    const slot = new THREE.Group();
    slot.name = name;
    slot.position.x = slots.length * 1.64;
    slot.add(view.root);
    group.add(slot);
    slots.push({ slot, view, state: { x: 0, y: 0, z: 0, yaw: 0, speed: 0, ...pose } });
  };
  const modes = { dormant: 0, patrol: 1.25, investigate: 1.9, search: 0.63, hunt: 3.7, attack: 0, retreat: 1.48 };
  for (const [mode, speed] of Object.entries(modes)) add(new EntityView(lamps), mode, { mode, speed });
  const poses = {
    idle: { pitch: -0.16 },
    walk: { speed: 2.3, flashlightOn: true },
    sprint: { speed: 4.4, sprinting: true, pitch: 0.16, flashlightOn: true },
    crouch: { crouched: true, pitch: 0.31, flashlightOn: true },
    down: { status: 'down' },
    hidden: { hidden: true },
  };
  let color = 0;
  for (const [name, pose] of Object.entries(poses)) {
    add(new AvatarView(lamps, { color: color++ % 4, name: 'Nöbetçi' }), name, pose);
  }
  group.children.forEach((slot) => { slot.position.x -= (slots.length - 2) * 0.82; });

  function update(dt) {
    for (let i = 0; i < slots.length; i++) {
      const { slot, view, state } = slots[i];
      // Ayaklar gerçek yolu alsın, karşı hareket yalnız önizleme sırasına uygulansın.
      state.z -= state.speed * dt;
      slot.position.z = -state.z;
      if (state.mode === 'attack' && view.elapsed >= 2.55) view.elapsed = 0;
      view.update(dt, state);
    }
  }
  update(0);
  return { group, update };
}
