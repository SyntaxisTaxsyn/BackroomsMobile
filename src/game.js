import * as THREE from 'three';
import { buildHunter, buildLevel } from './scene.js';
import { buildPoolrooms, WATER_HEIGHT, waterClock } from './poolrooms.js';
import { CELL, canOccupy, center, flood, generateMaze, generatePoolrooms, gridCell, nextCell, start } from './maze.js';
import { createTouchControls } from './touch.js';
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
const signal = document.querySelector('.signal');
const keys = new Set();
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ShiftLeft', 'ShiftRight']);
const touchDevice = matchMedia('(pointer: coarse)');
const portrait = matchMedia('(orientation: portrait)');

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
  const ambient = new THREE.HemisphereLight('#fff1c8', '#655139', 2.2);
  scene.add(ambient);
  const camera = new THREE.PerspectiveCamera(74, 1, .05, 55);
  camera.rotation.order = 'YXZ';
  const hunter = buildHunter();
  scene.add(hunter);

  let state = 'intro';
  let mouseMode = false;
  let stage = 0;
  let map, level, exitDistances, playerDistances, playerCell, hunterTarget;
  let elapsed, travel, yaw, pitch;
  const touch = createTouchControls((dx, dy) => turn(dx, dy, .005), pause);

  function turn(dx, dy, sensitivity) {
    yaw -= dx * sensitivity;
    pitch = THREE.MathUtils.clamp(pitch - dy * sensitivity, -1.24, 1.24);
  }

  function syncDisplayMode() {
    const blocked = touchDevice.matches && portrait.matches;
    if (blocked && state === 'playing') pause();
    game.inert = blocked;
    if (touchDevice.matches && document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    touch.setActive(state === 'playing' && touchDevice.matches && !blocked);
  }

  function resetLevel(nextStage = stage) {
    if (level) {
      scene.remove(level);
      level.traverse(object => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
    }
    stage = nextStage;
    map = stage === 0 ? generateMaze() : generatePoolrooms();
    level = stage === 0 ? buildLevel(map) : buildPoolrooms(map);
    scene.add(level);
    exitDistances = flood(map.grid, map.exit).distances;
    playerCell = map.spawn ?? start;
    playerDistances = flood(map.grid, playerCell).distances;
    camera.position.set(center(playerCell[0]), 1.61, center(playerCell[1]));
    yaw = stage === 0 ? -Math.PI / 2 : 0;
    pitch = 0;
    camera.rotation.set(pitch, yaw, 0);
    hunter.visible = stage === 0;
    if (map.hunter) {
      hunter.position.set(center(map.hunter[0]), 0, center(map.hunter[1]));
      hunterTarget = map.hunter;
    }
    const fogColor = stage === 0 ? '#292317' : '#86aaa7';
    scene.fog.color.set(fogColor);
    scene.fog.density = stage === 0 ? .085 : .029;
    renderer.setClearColor(fogColor);
    ambient.color.set(stage === 0 ? '#fff1c8' : '#e2fffb');
    ambient.groundColor.set(stage === 0 ? '#655139' : '#527c75');
    ambient.intensity = stage === 0 ? 2.2 : 2.55;
    signal.textContent = stage === 0 ? '● LEVEL 00' : '● LEVEL 01 / POOLROOMS';
    game.classList.toggle('poolrooms', stage === 1);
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
    touch.setActive(false);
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
    showMenu('paused', 'Paused', 'Resume when you’re ready.', 'Resume', `LEVEL 0${stage} / PAUSED`);
  }

  function begin(useMouse) {
    if (game.inert) return;
    if (state === 'caught' || state === 'escaped') resetLevel(0);
    state = 'playing';
    mouseMode = useMouse && !touchDevice.matches;
    keys.clear();
    overlay.hidden = true;
    syncDisplayMode();
    if (mouseMode && renderer.domElement.requestPointerLock) {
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
    turn(event.movementX, event.movementY, .0022);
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pause();
  });
  portrait.addEventListener('change', syncDisplayMode);
  touchDevice.addEventListener('change', syncDisplayMode);

  function resize() {
    const width = game.clientWidth;
    const height = game.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, touchDevice.matches ? 1.4 : 1.75));
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  window.addEventListener('resize', resize);

  function movePlayer(dt) {
    yaw += (Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'))) * dt * 1.95;
    pitch += (Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))) * dt * 1.35;
    pitch = THREE.MathUtils.clamp(pitch, -1.24, 1.24);
    camera.rotation.set(pitch, yaw, 0);

    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS')) + touch.input.y;
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + touch.input.x;
    const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.input.sprint;
    const position = camera.position;
    const wet = map.water?.[playerCell[1]][playerCell[0]];
    position.y = THREE.MathUtils.damp(position.y, 1.61 + (wet ? WATER_HEIGHT : 0) + Math.sin(travel * 8) * .025, 12, dt);
    if (!forward && !right) return;
    const speed = sprinting ? 6.9 : 4.15;
    const step = dt * speed * (wet ? .82 : 1) / Math.max(1, Math.hypot(forward, right));
    const dx = (right * Math.cos(yaw) - forward * Math.sin(yaw)) * step;
    const dz = (-right * Math.sin(yaw) - forward * Math.cos(yaw)) * step;
    const previousX = position.x;
    const previousZ = position.z;
    if (canOccupy(map.grid, position.x + dx, position.z, .27)) position.x += dx;
    if (canOccupy(map.grid, position.x, position.z + dz, .27)) position.z += dz;
    travel += Math.hypot(position.x - previousX, position.z - previousZ);
  }

  function moveHunter(dt) {
    if (elapsed < 7) return;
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
    if (stage === 0) {
      moveHunter(dt);
      const separation = Math.hypot(x - hunter.position.x, z - hunter.position.z);
      const hunterPath = playerDistances[gridCell(hunter.position.z)][gridCell(hunter.position.x)];
      danger.style.opacity = elapsed < 7 || hunterPath > 2 ? '0' : String(Math.max(0, 1 - separation / 7));
      if (separation < .67) {
        showMenu('caught', 'It found you.', 'The corridors shift every time you enter.', 'Try a new maze', 'LEVEL 00 / SIGNAL LOST');
        return;
      }
    }
    if (Math.hypot(x - center(map.exit[0]), z - center(map.exit[1])) < .72) {
      if (stage === 0) resetLevel(1);
      else showMenu('escaped', 'You escaped.', 'You found your way out of the Poolrooms.', 'Start a new run', 'LEVEL 01 / EXIT FOUND');
    }
  }

  resetLevel();
  syncDisplayMode();
  resize();
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    waterClock.value = now / 1000;
    if (state === 'playing') tick(Math.max(dt, 0));
    if (!game.inert) renderer.render(scene, camera);
  });
}

initialize();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(error => {
    console.warn('Offline setup failed:', error);
  });
}
