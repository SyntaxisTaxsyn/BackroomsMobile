const keys = { confirm: 0, sprint: 7, pause: 9, up: 12, down: 13, left: 14, right: 15 };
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

export function createGamepads() {
  const read = navigator.getGamepads?.bind(navigator);
  let available = Boolean(read);
  let previous = new Map();
  let activeIndex;
  let activeId;
  let activeLabels = generic;

  function poll() {
    let devices = [];
    if (available) {
      try {
        devices = Array.from(read()).filter(device => device?.connected);
      } catch {
        available = false;
      }
    }

    const current = new Map();
    let interaction;
    for (const device of devices) {
      if (device.mapping !== 'standard') continue;
      const move = stick(device.axes[0], device.axes[1]);
      const look = stick(device.axes[2], device.axes[3]);
      const pressed = device.buttons.map(button => button.pressed || button.value > .5);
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
      available,
      unsupported: devices.length > 0 && !active,
      changed,
      interacted: Boolean(interaction),
      pad: active,
      labels: activeLabels,
      sprint: active?.pressed[keys.sprint] ?? false,
      confirm: active?.fresh[keys.confirm] ?? false,
      pause: active?.fresh[keys.pause] ?? false,
      previous: !!(active?.fresh[keys.up] || active?.fresh[keys.left]),
      next: !!(active?.fresh[keys.down] || active?.fresh[keys.right]),
    };
  }

  return { poll };
}
