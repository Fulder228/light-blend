/** Shape definitions: plain-language names, geometry and resting height. */
import * as THREE from 'three';

/** Five-point star, drawn as a flat outline the extrude step gives depth. */
function starOutline(outer = 0.8, inner = 0.34) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

/** Heart outline: bottom tip, left lobe, top notch, right lobe. */
function heartOutline(scale = 0.92) {
  const shape = new THREE.Shape();
  const s = scale;
  shape.moveTo(0, -s);
  shape.bezierCurveTo(-s * 1.04, -s * 0.1, -s * 0.5, s * 0.92, 0, s * 0.42);
  shape.bezierCurveTo(s * 0.5, s * 0.92, s * 1.04, -s * 0.1, 0, -s);
  return shape;
}

/** Extrude a flat outline into a chunky, slightly bevelled solid. */
function extrude(shape, smooth, depth = 0.32) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: smooth ? 4 : 2,
    curveSegments: smooth ? 40 : 12,
  });
  geometry.center();
  return geometry;
}

export const SHAPES = {
  cube: {
    label: 'Cube',
    icon: 'cube',
    words: 'box block square',
    // Segmented on purpose: Taper, Wave and sculpt dents need vertices to move,
    // and a flat box only has eight corners.
    geometry: () => new THREE.BoxGeometry(1.2, 1.2, 1.2, 8, 8, 8),
    rest: 0.6,
  },
  ball: {
    label: 'Ball',
    icon: 'ball',
    words: 'sphere round globe',
    geometry: (smooth) => new THREE.SphereGeometry(0.72, smooth ? 72 : 48, smooth ? 48 : 32),
    rest: 0.72,
  },
  cylinder: {
    label: 'Cylinder',
    icon: 'cylinder',
    words: 'tube can drum',
    geometry: (smooth) => new THREE.CylinderGeometry(0.55, 0.55, 1.3, smooth ? 72 : 48),
    rest: 0.65,
  },
  cone: {
    label: 'Cone',
    icon: 'cone',
    words: 'triangle ice cream',
    geometry: (smooth) => new THREE.ConeGeometry(0.72, 1.4, smooth ? 72 : 48),
    rest: 0.7,
  },
  capsule: {
    label: 'Capsule',
    icon: 'capsule',
    words: 'pill rounded tube',
    // 0.7 of straight side plus two 0.45 caps = 1.6 tall
    geometry: (smooth) => new THREE.CapsuleGeometry(0.45, 0.7, smooth ? 16 : 8, smooth ? 48 : 24),
    rest: 0.8,
  },
  pyramid: {
    label: 'Pyramid',
    icon: 'pyramid',
    words: 'triangle egypt roof',
    // Four-sided cone turned so its faces square up with the grid.
    geometry: (smooth) => {
      const geometry = new THREE.ConeGeometry(0.85, 1.35, 4, 3);
      geometry.rotateY(Math.PI / 4);
      return geometry;
    },
    rest: 0.675,
  },
  star: {
    label: 'Star',
    icon: 'star',
    words: 'pointed shape sky',
    geometry: (smooth) => extrude(starOutline(0.8, 0.34), smooth, 0.3),
    rest: 0.8,
  },
  heart: {
    label: 'Heart',
    icon: 'heart',
    words: 'love shape valentine',
    geometry: (smooth) => extrude(heartOutline(), smooth, 0.34),
    rest: 0.78,
  },
  plane: {
    label: 'Plane',
    icon: 'plane',
    words: 'floor ground flat slab',
    // a thin slab so it can be picked and moved like everything else
    geometry: () => new THREE.BoxGeometry(1.8, 0.06, 1.8, 10, 1, 10),
    rest: 0.03,
  },
  ring: {
    label: 'Torus',
    icon: 'ring',
    words: 'torus donut hoop',
    geometry: (smooth) => new THREE.TorusGeometry(0.56, 0.2, smooth ? 32 : 24, smooth ? 96 : 64),
    rest: 0.2,
    rotX: -Math.PI / 2,
  },
};

export const SHAPE_ORDER = [
  'cube',
  'ball',
  'cylinder',
  'cone',
  'plane',
  'ring',
  'capsule',
  'pyramid',
  'star',
  'heart',
];
