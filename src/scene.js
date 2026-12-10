import * as THREE from 'three';
import { CELL, center, isOpen } from './maze.js';

export function texture(paint, width = 128, height = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function noise(ctx, width, height, density, alpha) {
  for (let i = 0; i < density; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(10,7,0,${alpha})` : `rgba(255,245,202,${alpha})`;
    ctx.fillRect(Math.random() * width, Math.random() * height, 1, 2);
  }
}

const wallMap = texture((ctx, w, h) => {
  ctx.fillStyle = '#a99855';
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) {
    ctx.fillStyle = x % 32 === 0 ? '#958445' : '#a08f4c';
    ctx.fillRect(x, 0, x % 32 === 0 ? 2 : 1, h);
    for (let y = (x % 16) * 2; y < h; y += 32) {
      ctx.strokeStyle = '#b4a260';
      ctx.beginPath();
      ctx.ellipse(x + 4, y, 2, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  noise(ctx, w, h, 7500, 0.11);
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, '#4a3d187a');
  shade.addColorStop(.15, '#fff5b325');
  shade.addColorStop(.65, '#33271008');
  shade.addColorStop(1, '#2119008f');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#4b4028';
  ctx.fillRect(0, h - 5, w, 5);
}, 256, 256);

const carpetMap = texture((ctx, w, h) => {
  ctx.fillStyle = '#645337';
  ctx.fillRect(0, 0, w, h);
  noise(ctx, w, h, 18000, .22);
});
const ceilingMap = texture((ctx, w, h) => {
  ctx.fillStyle = '#938970';
  ctx.fillRect(0, 0, w, h);
  noise(ctx, w, h, 7000, .15);
  ctx.strokeStyle = '#544c3a';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, w, h);
});

const wallMaterial = new THREE.MeshLambertMaterial({ map: wallMap });
const carpetMaterial = new THREE.MeshLambertMaterial({ map: carpetMap });
const ceilingMaterial = new THREE.MeshLambertMaterial({ map: ceilingMap });
const fixtureMaterial = new THREE.MeshBasicMaterial({ color: '#3d382c' });
const litMaterial = new THREE.MeshBasicMaterial({ color: '#fff1b6' });
const exitMaterial = new THREE.MeshBasicMaterial({ color: '#8ef488' });

const metal = new THREE.MeshLambertMaterial({ map: texture((ctx, w, h) => {
  ctx.fillStyle = '#6a6d68';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#454a48';
  ctx.fillRect(0, 0, 3, h);
  ctx.fillRect(0, 0, w, 3);
  noise(ctx, w, h, 14000, .18);
}) });
const rust = new THREE.MeshLambertMaterial({ color: '#a35d35' });
const shelves = new THREE.MeshLambertMaterial({ map: texture((ctx, w, h) => {
  ctx.fillStyle = '#25191a';
  ctx.fillRect(0, 0, w, h);
  const books = ['#79584c', '#746035', '#3d4e55', '#565046', '#643839', '#959176'];
  for (let y = 0; y < h; y += 26) {
    for (let x = 4; x < w - 9; x += 6) {
      const tall = 12 + Math.floor(Math.random() * 9);
      ctx.fillStyle = books[Math.floor(Math.random() * books.length)];
      ctx.fillRect(x, y + 24 - tall, 5, tall);
    }
    ctx.fillStyle = '#825d4a';
    ctx.fillRect(0, y + 23, w, 3);
  }
  ctx.fillStyle = '#624434';
  ctx.fillRect(0, 0, 4, h);
  ctx.fillRect(w - 4, 0, 4, h);
}) });
const concrete = new THREE.MeshLambertMaterial({ map: texture((ctx, w, h) => {
  ctx.fillStyle = '#838e89';
  ctx.fillRect(0, 0, w, h);
  noise(ctx, w, h, 18000, .2);
  ctx.strokeStyle = '#4c5554';
  ctx.strokeRect(0, 0, w, h);
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
}) });
const themedWalls = { pipes: metal, shelves, concrete };

export function box(group, dimensions, material, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), material);
  mesh.position.set(...position);
  group.add(mesh);
  return mesh;
}

export function tiles(group, geometry, material, points, rotate = [0, 0, 0]) {
  if (!points.length) {
    geometry.dispose();
    return;
  }
  const mesh = new THREE.InstancedMesh(geometry, material, points.length);
  const tile = new THREE.Object3D();
  tile.rotation.set(...rotate);
  points.forEach((point, index) => {
    tile.position.set(...point);
    tile.updateMatrix();
    mesh.setMatrixAt(index, tile.matrix);
  });
  group.add(mesh);
}

export function buildLevel({ grid, exit }, theme) {
  const level = new THREE.Group();
  const height = theme.height ?? 2.9;
  const material = themedWalls[theme.style];
  const open = [];
  const walls = [];
  const lights = [];
  const xPipes = [];
  const zPipes = [];
  for (let z = 0; z < grid.length; z++) {
    for (let x = 0; x < grid[z].length; x++) {
      if (grid[z][x]) {
        walls.push([center(x), height / 2, center(z)]);
      } else {
        open.push([center(x), 0, center(z)]);
        if ((x % 2 && z % 2 && Math.random() > .22) || (x === 1 && z === 1)) {
          lights.push([center(x), height - .1, center(z)]);
        }
        if (theme.style === 'pipes') {
          if (isOpen(grid, x - 1, z) || isOpen(grid, x + 1, z)) xPipes.push([center(x), height - .28, center(z) + .68]);
          if (isOpen(grid, x, z - 1) || isOpen(grid, x, z + 1)) zPipes.push([center(x) - .68, height - .28, center(z)]);
        }
      }
    }
  }
  tiles(level, new THREE.BoxGeometry(CELL, height, CELL), material ?? wallMaterial, walls);
  tiles(level, new THREE.PlaneGeometry(CELL, CELL), material ? concrete : carpetMaterial, open, [-Math.PI / 2, 0, 0]);
  tiles(level, new THREE.PlaneGeometry(CELL, CELL), material ?? ceilingMaterial, open.map(([x, , z]) => [x, height, z]), [Math.PI / 2, 0, 0]);
  const fixtureWidth = height > 5 ? 2.65 : 1.42;
  tiles(level, new THREE.BoxGeometry(fixtureWidth, .09, .49), fixtureMaterial, lights);
  const glow = theme.lightColor ? new THREE.MeshBasicMaterial({ color: theme.lightColor }) : litMaterial;
  if (theme.lightColor) level.userData.disposeMaterial = glow;
  tiles(level, new THREE.BoxGeometry(fixtureWidth - .18, .03, .34), glow, lights.map(([x, y, z]) => [x, y - .055, z]));
  if (theme.style === 'pipes') {
    tiles(level, new THREE.CylinderGeometry(.105, .105, CELL, 8), rust, xPipes, [0, 0, Math.PI / 2]);
    tiles(level, new THREE.CylinderGeometry(.105, .105, CELL, 8), rust, zPipes, [Math.PI / 2, 0, 0]);
  }

  addExit(level, exit, height);
  return level;
}

export function addExit(level, exit, ceiling) {
  const [x, z] = exit.map(center);
  box(level, [1.5, .025, 1.5], exitMaterial, [x, .0125, z]);
  box(level, [1.5, .09, 1.5], exitMaterial, [x, ceiling - .085, z]);
  const beacon = new THREE.PointLight('#9aff79', 14, 8, 2);
  beacon.position.set(x, 1.6, z);
  level.add(beacon);
}

export function buildHunter() {
  const figure = new THREE.Group();
  const black = new THREE.MeshBasicMaterial({ color: '#080808' });
  const eyes = new THREE.MeshBasicMaterial({ color: '#dcc6a5' });
  const head = new THREE.Mesh(new THREE.SphereGeometry(.21, 14, 10), black);
  head.scale.y = 1.35;
  head.position.y = 2.2;
  figure.add(head);
  box(figure, [.46, .73, .28], black, [0, 1.65, 0]);
  for (const side of [-1, 1]) {
    box(figure, [.14, .94, .19], black, [.34 * side, 1.49, 0]).rotation.z = .12 * side;
    box(figure, [.16, 1.15, .22], black, [.13 * side, .65, 0]);
    box(figure, [.046, .025, .018], eyes, [.077 * side, 2.24, .197]);
  }
  return figure;
}
