export function createTouchControls(look, pause) {
  const panel = document.querySelector('#touch-controls');
  const stick = document.querySelector('#joystick');
  const knob = stick.firstElementChild;
  const lookPad = document.querySelector('#touch-look');
  const sprint = document.querySelector('#touch-sprint');
  const input = { x: 0, y: 0, sprint: false };
  let stickId = null;
  let lookId = null;
  let lookX;
  let lookY;

  function updateStick(event) {
    const rect = stick.getBoundingClientRect();
    const radius = rect.width * .34;
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    const strength = Math.min(1, Math.hypot(x, y) / radius);
    const angle = Math.atan2(y, x);
    const deadzone = .13;
    const scaled = Math.max(0, (strength - deadzone) / (1 - deadzone));
    input.x = Math.cos(angle) * scaled;
    input.y = -Math.sin(angle) * scaled;
    knob.style.translate = `${Math.cos(angle) * strength * radius}px ${Math.sin(angle) * strength * radius}px`;
  }

  function resetStick() {
    stickId = null;
    input.x = input.y = 0;
    knob.style.translate = '';
  }

  stick.addEventListener('pointerdown', event => {
    if (stickId !== null) return;
    stick.setPointerCapture(event.pointerId);
    stickId = event.pointerId;
    updateStick(event);
  });
  stick.addEventListener('pointermove', event => {
    if (event.pointerId === stickId) updateStick(event);
  });

  lookPad.addEventListener('pointerdown', event => {
    if (lookId !== null) return;
    lookPad.setPointerCapture(event.pointerId);
    lookId = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
  });
  lookPad.addEventListener('pointermove', event => {
    if (event.pointerId !== lookId) return;
    look(event.clientX - lookX, event.clientY - lookY);
    lookX = event.clientX;
    lookY = event.clientY;
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(end, event => {
      if (event.pointerId === stickId) resetStick();
    });
    lookPad.addEventListener(end, event => {
      if (event.pointerId === lookId) lookId = null;
    });
  }

  function setSprint(value) {
    input.sprint = value;
    sprint.setAttribute('aria-pressed', String(value));
  }
  sprint.addEventListener('click', () => setSprint(!input.sprint));
  document.querySelector('#touch-pause').addEventListener('click', pause);

  return {
    input,
    setActive(active) {
      panel.hidden = !active;
      if (active) return;
      if (stickId !== null && stick.hasPointerCapture(stickId)) stick.releasePointerCapture(stickId);
      if (lookId !== null && lookPad.hasPointerCapture(lookId)) lookPad.releasePointerCapture(lookId);
      resetStick();
      lookId = null;
      setSprint(false);
    },
  };
}
