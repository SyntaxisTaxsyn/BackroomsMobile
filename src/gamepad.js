const keys = { sprint: 7, pause: 9, up: 12, down: 13, left: 14, right: 15 };
const generic = { confirm: 'A / Cross', sprint: 'RT / R2', pause: 'Menu / Options' };

function labels(id) {
  if (/playstation|dualsense|dualshock|sony|054c/i.test(id)) {
    return { confirm: 'Cross', sprint: 'R2', pause: 'Options' };
  }
  if (/xbox|xinput|microsoft|045e/i.test(id)) {
    return { confirm: 'A', sprint: 'RT', pause: 'Menu' };
  }
  return generic;
}

function stick(x = 0, y = 0) {
  const deadzone = .18;
  const magnitude = Math.hypot(x, y);
  if (magnitude <= deadzone) return { x: 0, y: 0 };
  const strength = (Math.min(magnitude, 1) - deadzone) / (1 - deadzone);
  return { x: x * strength / magnitude, y: y * strength / magnitude };
}

function hasUsableLayout(device) {
  return device.mapping === 'standard' ||
    (!device.mapping && device.axes.length === 4 && device.buttons.length >= 16);
}

export function createGamepads() {
  const read = (navigator.getGamepads ?? navigator.webkitGetGamepads)?.bind(navigator);
  let available = Boolean(read);
  let retryAt = 0;
  const announced = new Map();
  let previous = new Map();
  let activeIndex;
  let activeId;
  let activeLabels = generic;

  window.addEventListener('gamepadconnected', ({ gamepad }) => {
    announced.set(gamepad.index, gamepad);
    retryAt = 0;
  });
  window.addEventListener('gamepaddisconnected', ({ gamepad }) => {
    announced.delete(gamepad.index);
    previous.delete(gamepad.index);
  });

  function poll() {
    const devices = new Map();
    if (read && performance.now() >= retryAt) {
      try {
        for (const device of Array.from(read() ?? [])) {
          if (!device?.connected) continue;
          devices.set(device.index, device);
          announced.delete(device.index);
        }
        available = true;
      } catch {
        available = false;
        retryAt = performance.now() + 1000;
      }
    }
    for (const [index, device] of announced) {
      if (device.connected) devices.set(index, device);
      else announced.delete(index);
    }

    const current = new Map();
    let interaction;
    for (const device of devices.values()) {
      if (!hasUsableLayout(device)) continue;
      const move = stick(device.axes[0], device.axes[1]);
      const look = stick(device.axes[2], device.axes[3]);
      const pressed = Array.from(device.buttons, button => button.pressed || button.value > .5);
      const last = previous.get(device.index);
      const sameDevice = last?.id === device.id;
      const fresh = pressed.map((down, index) => down && (!sameDevice || !last.pressed[index]));
      const steering = Math.max(Math.hypot(move.x, move.y), Math.hypot(look.x, look.y)) > .24;
      const pad = { id: device.id, index: device.index, move, look, pressed, fresh, steering };
      current.set(device.index, pad);
      if (fresh.some(Boolean) || (steering && (!sameDevice || !last.steering))) interaction = pad;
    }
    previous = current;

    const retained = current.get(activeIndex);
    const active = interaction ?? (retained?.id === activeId ? retained : undefined) ?? current.values().next().value;
    const changed = active?.index !== activeIndex || active?.id !== activeId;
    if (changed) {
      activeIndex = active?.index;
      activeId = active?.id;
      activeLabels = active ? labels(active.id) : generic;
    }
    return {
      available: available || devices.size > 0,
      unsupported: devices.size > 0 && !active,
      changed,
      interacted: Boolean(interaction),
      pad: active,
      labels: activeLabels,
      sprint: active?.pressed[keys.sprint] ?? false,
      confirm: active?.fresh.slice(0, 4).some(Boolean) ?? false,
      pause: active?.fresh[keys.pause] ?? false,
      previous: !!(active?.fresh[keys.up] || active?.fresh[keys.left]),
      next: !!(active?.fresh[keys.down] || active?.fresh[keys.right]),
    };
  }

  return { poll, retry() { retryAt = 0; } };
}
