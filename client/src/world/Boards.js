// Görevle dolan iki pano: röntgen odasında filmlerin asıldığı ışıklı kutu ve
// morgda künyelerin asıldığı tahta.

import * as THREE from 'three';

const CELL = { width: 384, height: 480 };
const FILM = { width: 0.5, height: 0.62, step: 0.62, y: 1.42 };
const HOOKS = [-0.42, -0.14, 0.14, 0.42];
const TURN = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

export class FilmBoard {
  /** @param {THREE.Texture} xray yan yana üç film  @param {{x:number,y:number,z:number,turn:number}} prop */
  constructor(xray, prop) {
    this.picture = xray.image;
    const canvas = document.createElement('canvas');
    canvas.width = CELL.width * 3;
    canvas.height = CELL.height;
    this.ctx = canvas.getContext('2d');
    this.map = new THREE.CanvasTexture(canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 8;
    this.material = new THREE.MeshBasicMaterial({ map: this.map });
    const panes = [-1, 0, 1].map((i) => {
      const plane = new THREE.PlaneGeometry(FILM.width, FILM.height).translate(i * FILM.step, FILM.y, 0.078);
      const { uv } = plane.attributes;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i + 1) / 3);
      return plane;
    });
    this.group = new THREE.Group();
    for (const plane of panes) this.group.add(new THREE.Mesh(plane, this.material));
    this.group.position.set(prop.x, prop.y, prop.z);
    this.group.rotation.y = TURN[prop.turn];
    this.show('', false);
  }

  /** @param {string} code takılan her filmin üstündeki rakam */
  show(code, power) {
    this.material.color.setScalar(power ? 1.15 : 0.02);
    if (code === this.code) return;
    this.code = code;
    const { ctx } = this;
    for (let i = 0; i < 3; i++) {
      const x = i * CELL.width;
      ctx.fillStyle = '#b9cbbf'; // boş kutunun sütlü camı
      ctx.fillRect(x, 0, CELL.width, CELL.height);
      const digit = code[i];
      if (digit === undefined) continue;
      ctx.drawImage(this.picture, x, 0, CELL.width, CELL.height, x + 14, 14, CELL.width - 28, CELL.height - 28);
      ctx.font = '700 190px "Segoe Print", "Comic Sans MS", cursive';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.save();
      ctx.translate(x + CELL.width * 0.5, CELL.height * 0.55);
      ctx.rotate([-0.09, 0.05, -0.03][i]);
      ctx.fillStyle = '#d8392a'; // başhekimin yağlı kalemi
      ctx.fillText(digit, 0, 0);
      ctx.restore();
    }
    this.map.needsUpdate = true;
  }
}

/** Künyelerin asılacağı yerler, dünya ekseninde. */
export function hookPlaces({ x, y, z, turn }) {
  const [s, c] = [Math.sin(TURN[turn]), Math.cos(TURN[turn])];
  return HOOKS.map((along) => ({ x: x + along * c + 0.075 * s, y: y + 1.42, z: z - along * s + 0.075 * c, yaw: TURN[turn] }));
}
