import * as THREE from 'three';
import { CELL, center, isOpen } from './maze.js';
import { addExit, box, texture, tiles as batch } from './scene.js';

const HEIGHT = 6.4;
export const WATER_HEIGHT = -.36;
const tiles = texture((ctx, width, height) => {
  ctx.fillStyle = '#909f9c';
  ctx.fillRect(0, 0, width, height);
  for (let y = 0; y < height; y += 16) {
    for (let x = 0; x < width; x += 16) {
      const value = 211 + Math.floor(Math.random() * 13);
      ctx.fillStyle = `rgb(${value - 5}, ${value}, ${value - 3})`;
      ctx.fillRect(x + 1, y + 1, 15, 15);
    }
  }
});
const porcelain = new THREE.MeshLambertMaterial({ map: tiles });
const ceiling = new THREE.MeshLambertMaterial({ color: '#b9c5c3' });
const light = new THREE.MeshBasicMaterial({ color: '#e2ffff' });
const trim = new THREE.MeshLambertMaterial({ color: '#497b76' });
const drain = new THREE.MeshLambertMaterial({ color: '#394e4c' });
export const waterClock = { value: 0 };
const waterMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: waterClock, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) },
  fog: true,
  vertexShader: `
    varying vec2 surface;
    #include <fog_pars_vertex>
    void main() {
      surface = (modelMatrix * vec4(position, 1.0)).xz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec2 surface;
    #include <fog_pars_fragment>
    void main() {
      vec2 p = surface;
      float a = sin(p.x * 2.7 + p.y * 1.15 + uTime * 1.45);
      float b = sin(p.y * 2.8 - p.x * 1.35 - uTime * 1.15);
      vec2 warp = vec2(a, b) * .07;
      vec2 tile = fract((p + warp) * 2.4);
      float seam = smoothstep(.0, .05, min(tile.x, tile.y));
      float web = abs(sin(p.x * 3.1 + b * 1.8 + uTime) + sin(p.y * 3.5 + a * 1.6 - uTime));
      float glint = pow(max(0., 1. - web), 10.);
      vec3 deep = vec3(.028, .235, .238);
      vec3 shallow = vec3(.065, .45, .41);
      vec3 color = mix(deep, shallow, .48 + .14 * a + .16 * b);
      color *= .83 + .17 * seam;
      color += glint * vec3(.035, .135, .118);
      gl_FragColor = vec4(color, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `,
});

function tiledBox(dimensions) {
  const geometry = new THREE.BoxGeometry(...dimensions);
  const uv = geometry.attributes.uv;
  const [width, height, depth] = dimensions;
  const faces = [[depth, height], [depth, height], [width, depth], [width, depth], [width, height], [width, height]];
  for (const [face, [uScale, vScale]] of faces.entries()) {
    for (let i = face * 4; i < face * 4 + 4; i++) {
      uv.setXY(i, uv.getX(i) * uScale * .31, uv.getY(i) * vScale * .31);
    }
  }
  return geometry;
}

function tileBox(group, dimensions, position) {
  const mesh = new THREE.Mesh(tiledBox(dimensions), porcelain);
  mesh.position.set(...position);
  group.add(mesh);
}

function addWater(level, { left, right, front, back }) {
  const width = (right - left + 1) * CELL;
  const depth = (back - front + 1) * CELL;
  const x = (center(left) + center(right)) / 2;
  const z = (center(front) + center(back)) / 2;
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), waterMaterial);
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(x, WATER_HEIGHT, z);
  level.add(surface);
  for (const side of [-1, 1]) {
    tileBox(level, [width, .44, .12], [x, -.22, z + side * depth / 2]);
    tileBox(level, [.12, .44, depth], [x + side * width / 2, -.22, z]);
    box(level, [width, .055, .13], trim, [x, -.079, z + side * depth / 2]);
    box(level, [.13, .055, depth], trim, [x + side * width / 2, -.079, z]);
  }
}

function addArch(level, x1, x2, z) {
  const span = x2 - x1;
  const centerX = (x1 + x2) / 2;
  const inner = (span - CELL) / 2;
  const outer = inner + .48;
  const shape = new THREE.Shape();
  shape.moveTo(-outer, 0);
  shape.absellipse(0, 0, outer, 2.1, Math.PI, 0, true, 0);
  shape.lineTo(inner, 0);
  shape.absellipse(0, 0, inner, 1.65, 0, Math.PI, false, 0);
  shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .9, bevelEnabled: false, curveSegments: 24 }), porcelain);
  mesh.position.set(centerX, 2.45, z - .45);
  level.add(mesh);
}

export function buildPoolrooms({ grid, pools, water, exit }) {
  const level = new THREE.Group();
  const floors = [];
  const roofs = [];
  const walls = [];
  const lamps = [];
  const borders = [];
  for (let z = 0; z < grid.length; z++) {
    for (let x = 0; x < grid[z].length; x++) {
      const px = center(x);
      const pz = center(z);
      if (grid[z][x]) {
        walls.push([px, HEIGHT / 2, pz]);
        borders.push([px, 2.18, pz]);
        continue;
      }
      roofs.push([px, HEIGHT + .1, pz]);
      if (!water[z][x]) floors.push([px, -.1, pz]);
      if ((x % 2 && z % 2 && (x + z) % 4 === 2) || (x === 1 && z === 1)) {
        lamps.push([px, HEIGHT - .045, pz]);
      }
      if (x % 2 && z % 4 === 0 && !isOpen(grid, x - 1, z) && !isOpen(grid, x + 1, z)) {
        addArch(level, center(x - 1), center(x + 1), pz);
      }
    }
  }
  batch(level, tiledBox([CELL, .2, CELL]), porcelain, floors);
  batch(level, new THREE.BoxGeometry(CELL, .2, CELL), ceiling, roofs);
  batch(level, tiledBox([CELL, HEIGHT, CELL]), porcelain, walls);
  batch(level, new THREE.BoxGeometry(CELL + .012, .12, CELL + .012), trim, borders);
  batch(level, new THREE.BoxGeometry(.8, .08, 2.4), light, lamps);
  for (const [index, pool] of pools.entries()) {
    addWater(level, pool);
    if (index % 2 === 0) {
      const glow = new THREE.PointLight('#d4fff6', 35, 14);
      glow.position.set((center(pool.left) + center(pool.right)) / 2, HEIGHT - .65,
        (center(pool.front) + center(pool.back)) / 2);
      level.add(glow);
    }
    box(level, [.12, .016, 1.15], drain, [center(pool.left - 1), .006, center(pool.front)]);
  }
  addExit(level, exit, HEIGHT);
  return level;
}
