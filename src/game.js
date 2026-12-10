import * as THREE from 'three';
import { buildHunter, buildLevel } from './scene.js';
import { CELL, canOccupy, center, flood, generateMaze, gridCell, isOpen, nextCell, start } from './maze.js';
import './style.css';

const game = document.querySelector('#game');
const overlay = document.querySelector('#overlay');
const title = document.querySelector('#title');
const eyebrow = document.querySelector('#eyebrow');
const description = document.querySelector('#description');
const startButton = document.querySelector('#start');
const keyboardButton = document.querySelector('#keyboard');
const reroll = document.querySelector('#reroll');
const distance = document.querySelector('#distance');
const danger = document.querySelector('#danger');
const keys = new Set();
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ShiftLeft', 'ShiftRight']);

function initialize() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    title.textContent = '3D unavailable';
    description.textContent = 'This game needs a browser with WebGL 2 enabled.';
    startButton.disabled = keyboardButton.disabled = true;
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor('#292317');
  renderer.domElement.setAttribute('aria-hidden', 'true');
  game.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#292317', .085);
  scene.add(new THREE.HemisphereLight('#fff1c8', '#655139', 2.2));
  const camera = new THREE.PerspectiveCamera(74, 1, .05, 55);
  camera.rotation.order = 'YXZ';
  const hunter = buildHunter();
  scene.add(hunter);

  let state = 'intro';
  let mouseMode = false;
  let map, level, exitDistances, playerDistances, playerCell, hunterTarget;
  let elapsed, travel, yaw, pitch;

  function resetLevel() {
    if (level) {
      scene.remove(level);
      level.traverse(object => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
    }
    map = generateMaze();
    level = buildLevel(map);
    scene.add(level);
    exitDistances = flood(map.grid, map.exit).distances;
    playerCell = start;
    playerDistances = flood(map.grid, playerCell).distances;
    camera.position.set(center(start[0]), 1.61, center(start[1]));
    yaw = isOpen(map.grid, 2, 1) ? -Math.PI / 2 : Math.PI;
    pitch = 0;
    camera.rotation.set(pitch, yaw, 0);
    hunter.position.set(center(map.hunter[0]), 0, center(map.hunter[1]));
    hunterTarget = map.hunter;
    elapsed = travel = 0;
    danger.style.opacity = '0';
    updateSignal();
  }

  function updateSignal() {
    const cells = exitDistances[playerCell[1]][playerCell[0]];
    distance.textContent = cells ? `EXIT SIGNAL · ${Math.round(cells * CELL)} m` : 'EXIT SIGNAL · HERE';
  }

  function showMenu(nextState, heading, copy, button, label) {
    state = nextState;
    keys.clear();
    if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    title.textContent = heading;
    description.textContent = copy;
    startButton.textContent = button;
    keyboardButton.textContent = nextState === 'paused' ? 'Resume with keyboard only' : 'Play with keyboard only';
    eyebrow.textContent = label;
    reroll.hidden = nextState !== 'paused';
    overlay.hidden = false;
    startButton.focus();
  }

  function pause() {
    showMenu('paused', 'Paused', 'The maze will be here when you return.', 'Resume', 'LEVEL 00 / PAUSED');
  }

  function begin(useMouse) {
    if (state === 'caught' || state === 'escaped') resetLevel();
    state = 'playing';
    mouseMode = useMouse;
    keys.clear();
    overlay.hidden = true;
    if (useMouse && renderer.domElement.requestPointerLock) {
      const request = renderer.domElement.requestPointerLock();
      request?.catch(() => { mouseMode = false; });
    }
  }

  startButton.addEventListener('click', () => begin(true));
  keyboardButton.addEventListener('click', () => begin(false));
  reroll.addEventListener('click', () => {
    resetLevel();
    begin(false);
  });
  document.addEventListener('pointerlockchange', () => {
    if (mouseMode && state === 'playing' && !document.pointerLockElement) pause();
  });
  document.addEventListener('pointerlockerror', () => { mouseMode = false; });
  document.addEventListener('mousemove', event => {
    if (state !== 'playing' || document.pointerLockElement !== renderer.domElement) return;
    yaw -= event.movementX * .0022;
    pitch = THREE.MathUtils.clamp(pitch - event.movementY * .0022, -1.24, 1.24);
  });
  document.addEventListener('keydown', event => {
    if (state !== 'playing') return;
    if (event.code === 'Escape') pause();
    if (!movementKeys.has(event.code)) return;
    keys.add(event.code);
    event.preventDefault();
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => { if (state === 'playing') pause(); });

  function resize() {
    camera.aspect = innerWidth / Math.max(innerHeight, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  window.addEventListener('resize', resize);

  function movePlayer(dt) {
    yaw += (Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'))) * dt * 1.95;
    pitch += (Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))) * dt * 1.35;
    pitch = THREE.MathUtils.clamp(pitch, -1.24, 1.24);
    camera.rotation.set(pitch, yaw, 0);

    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (!forward && !right) return;
    const step = dt * (sprinting ? 4.7 : 2.9) / Math.hypot(forward, right);
    const dx = (right * Math.cos(yaw) - forward * Math.sin(yaw)) * step;
    const dz = (-right * Math.sin(yaw) - forward * Math.cos(yaw)) * step;
    const position = camera.position;
    const previousX = position.x;
    const previousZ = position.z;
    if (canOccupy(map.grid, position.x + dx, position.z, .27)) position.x += dx;
    if (canOccupy(map.grid, position.x, position.z + dz, .27)) position.z += dz;
    travel += Math.hypot(position.x - previousX, position.z - previousZ);
    position.y = 1.61 + Math.sin(travel * 8) * .031;
  }

  function moveHunter(dt) {
    if (elapsed < 5) return;
    const position = hunter.position;
    let [targetX, targetZ] = hunterTarget.map(center);
    if (Math.hypot(targetX - position.x, targetZ - position.z) < .001) {
      hunterTarget = nextCell(map.grid, playerDistances, ...hunterTarget);
      [targetX, targetZ] = hunterTarget.map(center);
    }
    if (gridCell(position.x) === playerCell[0] && gridCell(position.z) === playerCell[1]) {
      hunterTarget = playerCell;
      targetX = camera.position.x;
      targetZ = camera.position.z;
    }
    const dx = targetX - position.x;
    const dz = targetZ - position.z;
    const remaining = Math.hypot(dx, dz);
    if (remaining === 0) return;
    const step = Math.min(remaining, dt * Math.min(2.78, 2.18 + elapsed * .008));
    position.x += dx * step / remaining;
    position.z += dz * step / remaining;
    hunter.rotation.y = Math.atan2(dx, dz);
    hunter.scale.y = 1 + Math.sin(elapsed * 10) * .022;
  }

  function tick(dt) {
    elapsed += dt;
    movePlayer(dt);
    const { x, z } = camera.position;
    const cell = [gridCell(x), gridCell(z)];
    if (cell[0] !== playerCell[0] || cell[1] !== playerCell[1]) {
      playerCell = cell;
      playerDistances = flood(map.grid, playerCell).distances;
      updateSignal();
    }
    moveHunter(dt);
    const separation = Math.hypot(x - hunter.position.x, z - hunter.position.z);
    const hunterPath = playerDistances[gridCell(hunter.position.z)][gridCell(hunter.position.x)];
    danger.style.opacity = elapsed < 5 || hunterPath > 2 ? '0' : String(Math.max(0, 1 - separation / 7));
    if (separation < .67) {
      showMenu('caught', 'It found you.', 'The corridors shift every time you enter.', 'Try a new maze', 'LEVEL 00 / SIGNAL LOST');
    } else if (Math.hypot(x - center(map.exit[0]), z - center(map.exit[1])) < .72) {
      showMenu('escaped', 'You escaped.', `You reached the exit in ${Math.ceil(elapsed)} seconds.`, 'Enter a new maze', 'LEVEL 00 / EXIT FOUND');
    }
  }

  resetLevel();
  resize();
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    if (state === 'playing') tick(Math.max(dt, 0));
    renderer.render(scene, camera);
  });
}

initialize();
