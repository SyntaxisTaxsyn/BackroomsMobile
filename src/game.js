import * as THREE from 'three';
import { buildHunter, buildLevel } from './scene.js';
import { buildPoolrooms, WATER_HEIGHT, waterClock } from './poolrooms.js';
import { CELL, canOccupy, center, flood, generateMaze, generatePoolrooms, gridCell, nextCell, start } from './maze.js';
import { createTouchControls } from './touch.js';
import { createGamepads } from './gamepad.js';
import { createAutoplay } from './autoplay.js';
import { backrooms, chaseSpeed, poolrooms, selectTheme } from './themes.js';
import './style.css';

const game = document.querySelector('#game');
const overlay = document.querySelector('#overlay');
const title = document.querySelector('#title');
const eyebrow = document.querySelector('#eyebrow');
const description = document.querySelector('#description');
const startButton = document.querySelector('#start');
const keyboardButton = document.querySelector('#keyboard');
const controllerButton = document.querySelector('#controller-mode');
const controllerStatus = document.querySelector('#controller-status');
const controllerHints = document.querySelector('#controller-hints');
const controllerSprint = document.querySelector('#controller-sprint');
const controllerPause = document.querySelector('#controller-pause');
const autoplayButton = document.querySelector('#autoplay-mode');
const autoplayHud = document.querySelector('#autoplay-hud');
const autoplayStats = document.querySelector('#autoplay-stats');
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
    startButton.disabled = keyboardButton.disabled = controllerButton.disabled = autoplayButton.disabled = true;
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
  let inputMode = 'native';
  let autoplay = false;
  let waypoint;
  let retryAfter = 0;
  let autoplayElapsed = 0;
  let storage;
  try { storage = window.localStorage; } catch { /* Training can still run in memory. */ }
  const agent = createAutoplay(storage);
  let controllerRequested = false;
  let autoSelectController = true;
  let menuChoice;
  const gamepads = createGamepads();
  let controller = gamepads.poll();
  let stage = 0;
  let theme = backrooms;
  let remainingThemes = [];
  let map, level, exitDistances, playerDistances, playerCell, hunterTarget;
  let elapsed, travel, yaw, pitch;
  const touch = createTouchControls((dx, dy) => turn(dx, dy, .005), pause);

  function turn(dx, dy, sensitivity) {
    yaw -= dx * sensitivity;
    pitch = THREE.MathUtils.clamp(pitch - dy * sensitivity, -1.24, 1.24);
  }

  function syncDisplayMode() {
    const blocked = touchDevice.matches && portrait.matches;
    if (blocked && state === 'playing') {
      pause();
      return;
    }
    game.inert = blocked;
    game.classList.toggle('playing', state === 'playing' && !blocked);
    const usingController = inputMode === 'controller';
    if ((touchDevice.matches || usingController) && document.pointerLockElement === renderer.domElement) {
      mouseMode = false;
      document.exitPointerLock();
    }
    game.classList.toggle('using-controller', usingController);
    game.classList.toggle('using-autoplay', autoplay);
    touch.setActive(state === 'playing' && touchDevice.matches && !usingController && !autoplay && !blocked);
    controllerHints.hidden = state !== 'playing' || autoplay || !usingController || !controller.pad;
    autoplayHud.hidden = !autoplay || state !== 'playing' || blocked;
    autoplayButton.textContent = autoplay ? 'Take over' : 'Start autoplay';
    if (autoplay) updateAutoplayStats();
    controllerSprint.textContent = controller.labels.sprint;
    controllerPause.textContent = controller.labels.pause;
    controllerButton.textContent = usingController || controllerRequested
      ? (touchDevice.matches ? 'Use touch controls' : 'Use keyboard and mouse')
      : 'Use controller';
    keyboardButton.hidden = touchDevice.matches && !usingController && !controllerRequested;
    keyboardButton.textContent = touchDevice.matches
      ? (state === 'paused' ? 'Resume with touch' : 'Play with touch')
      : (state === 'paused' ? 'Resume with keyboard only' : 'Play with keyboard only');
    controllerStatus.hidden = autoplay || (!usingController && !controllerRequested);
    let status = 'Press a face button on your paired controller. You can play while it connects.';
    if (controller.pad) {
      status = `D-pad to choose · ${controller.labels.confirm} to select`;
      status += ` · ${controller.labels.pause} to ${state === 'paused' ? 'resume' : 'start'}`;
    } else if (!controller.available) {
      status = 'Controller input is unavailable in this browser.';
    } else if (controller.unsupported) {
      status = 'The browser detected a controller but did not report a usable layout.';
    }
    if (controllerStatus.textContent !== status) controllerStatus.textContent = status;
  }

  function chooseMenuButton(button) {
    menuChoice?.classList.remove('controller-selected');
    menuChoice = button;
    if (button) {
      button.classList.add('controller-selected');
      button.focus({ preventScroll: true });
    }
  }

  function selectInput(mode) {
    if (mode !== inputMode) {
      inputMode = mode;
      keys.clear();
      chooseMenuButton();
      if (mode === 'controller') mouseMode = false;
    }
    syncDisplayMode();
  }

  function preferNative() {
    stopAutoplay();
    autoSelectController = false;
    controllerRequested = false;
    selectInput('native');
  }

  function pollController() {
    const old = controller;
    controller = gamepads.poll();
    if (autoplay) {
      if (!game.inert && controller.pad) {
        if (state !== 'playing') handleControllerMenu();
        else if (controller.pause) pause();
      }
      return;
    }
    if (!controller.pad && old.pad && inputMode === 'controller') {
      selectInput('native');
      if (state === 'playing') {
        showMenu('paused', 'Paused', 'Controller disconnected. Reconnect it or resume with the controls on this device.',
          'Resume', `${levelNumber()} / PAUSED`);
      }
      return;
    }
    const activated = controller.pad && (controller.interacted ||
      (controller.changed && (controllerRequested || autoSelectController))) && inputMode !== 'controller';
    if (activated) {
      selectInput('controller');
    } else if (controller.changed || controller.unsupported !== old.unsupported || controller.available !== old.available) {
      syncDisplayMode();
    }
    if (game.inert || inputMode !== 'controller' || !controller.pad) return;

    if (state === 'playing') {
      if (controller.pause) pause();
      return;
    }
    handleControllerMenu();
  }

  function handleControllerMenu() {
    if (controller.pause) {
      begin(false);
      return;
    }
    if (controller.previous || controller.next || controller.confirm) {
      const choices = [...overlay.querySelectorAll('button')].filter(button =>
        !button.disabled && button.getClientRects().length);
      const focused = choices.indexOf(menuChoice ?? startButton);
      if (controller.confirm) {
        const selected = choices[focused] ?? startButton;
        if (selected === startButton) begin(false);
        else selected.click();
      } else if (choices.length) {
        const step = controller.previous ? -1 : 1;
        const next = focused < 0 ? 0 : (focused + step + choices.length) % choices.length;
        chooseMenuButton(choices[next]);
      }
    }
  }

  function resetLevel() {
    agent.resetLevel();
    waypoint = undefined;
    retryAfter = 0;
    autoplayElapsed = 0;
    if (level) {
      scene.remove(level);
      level.userData.disposeMaterial?.dispose();
      level.traverse(object => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
    }
    map = theme === poolrooms ? generatePoolrooms() : generateMaze(theme.layout);
    level = theme === poolrooms ? buildPoolrooms(map) : buildLevel(map, theme);
    scene.add(level);
    exitDistances = flood(map.grid, map.exit).distances;
    playerCell = start;
    playerDistances = flood(map.grid, playerCell).distances;
    camera.position.set(center(playerCell[0]), 1.61, center(playerCell[1]));
    yaw = -Math.PI * (theme === poolrooms ? .62 : .5);
    pitch = 0;
    camera.rotation.set(pitch, yaw, 0);
    hunter.position.set(center(map.hunter[0]), map.water?.[map.hunter[1]][map.hunter[0]] ? WATER_HEIGHT : 0, center(map.hunter[1]));
    hunterTarget = map.hunter;
    scene.fog.color.set(theme.fog);
    scene.fog.density = theme.density;
    renderer.setClearColor(theme.fog);
    ambient.color.set(theme.sky);
    ambient.groundColor.set(theme.ground);
    ambient.intensity = theme.brightness;
    signal.textContent = `● ${levelNumber()} / ${theme.name.toUpperCase()}`;
    game.classList.toggle('poolrooms', theme === poolrooms);
    elapsed = travel = 0;
    danger.style.opacity = '0';
    updateSignal();
  }

  function levelNumber() {
    return `LEVEL ${String(stage).padStart(2, '0')}`;
  }

  function advance() {
    stage++;
    if (stage === 1) {
      theme = poolrooms;
    } else {
      const next = selectTheme(remainingThemes, theme);
      theme = next.theme;
      remainingThemes = next.remaining;
    }
    resetLevel();
    if (autoplay) updateAutoplayStats();
  }

  function resetRun() {
    stage = 0;
    theme = backrooms;
    remainingThemes = [];
    resetLevel();
  }

  function updateAutoplayStats(retrying = false) {
    const { exits, captures, timeouts, deepest, decisions } = agent.stats;
    autoplayStats.textContent = `AUTOPLAY · ${exits} exits · Level ${String(deepest).padStart(2, '0')} best · ${captures} caught · ${timeouts} timeouts · ${decisions} moves` +
      (retrying ? ' · Restarting' : '') + (agent.persistent ? '' : ' · Session only');
  }

  function stopAutoplay() {
    if (!autoplay) return;
    agent.save();
    agent.resetLevel();
    autoplay = false;
    waypoint = undefined;
    if (retryAfter > 0) resetRun();
  }

  function updateSignal() {
    const cells = exitDistances[playerCell[1]][playerCell[0]];
    distance.textContent = cells ? `EXIT SIGNAL · ${Math.round(cells * CELL)} m` : 'EXIT SIGNAL · HERE';
  }

  function showMenu(nextState, heading, copy, button, label) {
    if (autoplay) agent.save();
    state = nextState;
    mouseMode = false;
    chooseMenuButton();
    keys.clear();
    if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
    title.textContent = heading;
    description.textContent = copy;
    startButton.textContent = button;
    eyebrow.textContent = label;
    reroll.hidden = nextState !== 'paused';
    overlay.hidden = false;
    syncDisplayMode();
    startButton.focus();
  }

  function pause() {
    showMenu('paused', 'Paused', 'Resume when you’re ready.', 'Resume', `${levelNumber()} / PAUSED`);
  }

  function begin(useMouse) {
    if (game.inert) return;
    if (state === 'caught') resetRun();
    state = 'playing';
    chooseMenuButton();
    keys.clear();
    overlay.hidden = true;
    syncDisplayMode();
    if (useMouse && !autoplay && inputMode === 'native') captureMouse();
  }

  function captureMouse() {
    if (touchDevice.matches || !renderer.domElement.requestPointerLock ||
        document.pointerLockElement === renderer.domElement) return;
    mouseMode = true;
    const request = renderer.domElement.requestPointerLock();
    request?.catch(() => { mouseMode = false; });
  }

  startButton.addEventListener('click', () => begin(true));
  keyboardButton.addEventListener('click', () => {
    preferNative();
    begin(false);
  });
  controllerButton.addEventListener('click', () => {
    stopAutoplay();
    if (inputMode === 'controller' || controllerRequested) {
      preferNative();
      return;
    }
    controllerRequested = true;
    controllerButton.focus({ preventScroll: true });
    gamepads.retry();
    pollController();
    if (controller.pad) selectInput('controller');
    else syncDisplayMode();
  });
  autoplayButton.addEventListener('click', () => {
    if (autoplay) {
      stopAutoplay();
      selectInput(controller.pad ? 'controller' : 'native');
      begin(true);
    } else {
      autoplay = true;
      autoplayElapsed = 0;
      controllerRequested = false;
      selectInput('native');
      begin(false);
    }
  });
  document.querySelector('#autoplay-pause').addEventListener('click', pause);
  renderer.domElement.addEventListener('click', () => {
    if (state !== 'playing' || autoplay) return;
    if (inputMode === 'controller') preferNative();
    captureMouse();
  });
  reroll.addEventListener('click', () => {
    resetLevel();
    begin(false);
  });
  document.addEventListener('pointerlockchange', () => {
    if ((inputMode === 'controller' || state !== 'playing' || !mouseMode) &&
        document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
      return;
    }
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
    if (autoplay) {
      event.preventDefault();
      return;
    }
    if (inputMode === 'controller') preferNative();
    keys.add(event.code);
    event.preventDefault();
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => { if (state === 'playing') pause(); });
  for (const surface of [game, document.querySelector('#rotate-screen')]) {
    for (const type of ['selectstart', 'contextmenu']) {
      surface.addEventListener(type, event => { if (touchDevice.matches) event.preventDefault(); });
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      agent.save();
      if (state === 'playing') pause();
    }
  });
  window.addEventListener('pagehide', agent.save);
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
    if (autoplay) {
      moveAutoplay(dt);
      return;
    }
    yaw += (Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'))) * dt * 1.95;
    pitch += (Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))) * dt * 1.35;
    const pad = inputMode === 'controller' ? controller.pad : undefined;
    if (pad) turn(pad.look.x * dt, pad.look.y * dt, 2.65);
    pitch = THREE.MathUtils.clamp(pitch, -1.24, 1.24);
    camera.rotation.set(pitch, yaw, 0);

    const forward = pad ? -pad.move.y : Number(keys.has('KeyW')) - Number(keys.has('KeyS')) + touch.input.y;
    const right = pad ? pad.move.x : Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + touch.input.x;
    const sprinting = pad ? controller.sprint : keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.input.sprint;
    const magnitude = Math.max(1, Math.hypot(forward, right));
    moveAlong((right * Math.cos(yaw) - forward * Math.sin(yaw)) / magnitude,
      (-right * Math.sin(yaw) - forward * Math.cos(yaw)) / magnitude, dt, sprinting);
  }

  function moveAlong(x, z, dt, sprinting, maxStep = Infinity) {
    const position = camera.position;
    const wet = map.water?.[playerCell[1]][playerCell[0]];
    position.y = THREE.MathUtils.damp(position.y, 1.61 + (wet ? WATER_HEIGHT : 0) + Math.sin(travel * 8) * .025, 12, dt);
    const speed = sprinting ? 6.9 : 4.15;
    const step = Math.min(maxStep, dt * speed * (wet ? .82 : 1));
    const dx = x * step;
    const dz = z * step;
    const previousX = position.x;
    const previousZ = position.z;
    if (canOccupy(map.grid, position.x + dx, position.z, .27)) position.x += dx;
    if (canOccupy(map.grid, position.x, position.z + dz, .27)) position.z += dz;
    travel += Math.hypot(position.x - previousX, position.z - previousZ);
  }

  function moveAutoplay(dt) {
    const { x, z } = camera.position;
    waypoint ??= playerCell;
    if (Math.hypot(center(waypoint[0]) - x, center(waypoint[1]) - z) < .03) {
      const danger = elapsed >= 7
        ? flood(map.grid, [gridCell(hunter.position.x), gridCell(hunter.position.z)]).distances
        : undefined;
      waypoint = agent.choose(map.grid, playerCell, exitDistances, danger, map.water);
      updateAutoplayStats();
    }
    const dx = center(waypoint[0]) - x;
    const dz = center(waypoint[1]) - z;
    const remaining = Math.hypot(dx, dz);
    if (!remaining) return;
    const desiredYaw = Math.atan2(-dx, -dz);
    const angle = desiredYaw - yaw;
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
    yaw += THREE.MathUtils.clamp(turn, -8 * dt, 8 * dt);
    pitch = 0;
    camera.rotation.set(pitch, yaw, 0);
    moveAlong(dx / remaining, dz / remaining, dt, true, remaining);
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
    const wet = map.water?.[gridCell(position.z)][gridCell(position.x)];
    const step = Math.min(remaining, dt * chaseSpeed(stage, elapsed) * (wet ? .82 : 1));
    position.x += dx * step / remaining;
    position.z += dz * step / remaining;
    position.y = THREE.MathUtils.damp(position.y, wet ? WATER_HEIGHT : 0, 12, dt);
    hunter.rotation.y = Math.atan2(dx, dz);
    hunter.scale.y = 1 + Math.sin(elapsed * 10) * .022;
  }

  function tick(dt) {
    if (autoplay && retryAfter > 0) {
      retryAfter -= dt;
      if (retryAfter <= 0) {
        resetRun();
        updateAutoplayStats();
      }
      return;
    }
    elapsed += dt;
    if (autoplay) autoplayElapsed += dt;
    movePlayer(dt);
    const { x, z } = camera.position;
    const cell = [gridCell(x), gridCell(z)];
    if (cell[0] !== playerCell[0] || cell[1] !== playerCell[1]) {
      playerCell = cell;
      playerDistances = flood(map.grid, playerCell).distances;
      updateSignal();
    }
    if (Math.hypot(x - center(map.exit[0]), z - center(map.exit[1])) < .72) {
      if (autoplay) agent.finish('exits', stage + 1);
      advance();
      return;
    }
    moveHunter(dt);
    const separation = Math.hypot(x - hunter.position.x, z - hunter.position.z);
    const hunterPath = playerDistances[gridCell(hunter.position.z)][gridCell(hunter.position.x)];
    danger.style.opacity = elapsed < 7 || hunterPath > 2 ? '0' : String(Math.max(0, 1 - separation / 7));
    if (separation < .67) {
      if (autoplay) retryAutoplay('captures');
      else showMenu('caught', 'It found you.', 'The corridors shift every time you enter.', 'Start a new run', `${levelNumber()} / SIGNAL LOST`);
    } else if (autoplay && autoplayElapsed >= 240) {
      retryAutoplay('timeouts');
    }
  }

  function retryAutoplay(outcome) {
    agent.finish(outcome, stage);
    retryAfter = .9;
    updateAutoplayStats(true);
  }

  resetLevel();
  selectInput(controller.pad ? 'controller' : 'native');
  resize();
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    waterClock.value = now / 1000;
    if (!document.hidden) pollController();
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
