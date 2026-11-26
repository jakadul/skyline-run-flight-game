// Keyboard and mouse input mapped to the aircraft's controls. Keys are read as a
// held set every frame; the mouse, when the pointer is locked, adds fine pitch and
// roll on top of the keys and a wheel/left-button throttle trim.
const keys = new Set();

/** Attach listeners; returns an object with {read(), mouse, pointerLocked}. */
export function createInput(element) {
  const state = { mouseX: 0, mouseY: 0, mouseDown: false, pointerLocked: false };

  const down = (e) => {
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  };
  const up = (e) => keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  element.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      state.mouseDown = true;
      if (!state.pointerLocked && element.requestPointerLock) element.requestPointerLock();
    }
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) state.mouseDown = false; });
  document.addEventListener('pointerlockchange', () => {
    state.pointerLocked = document.pointerLockElement === element;
  });
  window.addEventListener('mousemove', (e) => {
    if (!state.pointerLocked) return;
    state.mouseX += e.movementX;
    state.mouseY += e.movementY;
  });
  window.addEventListener('wheel', (e) => {
    state.wheel = (state.wheel ?? 0) + Math.sign(e.deltaY) * -0.06;
    e.preventDefault();
  }, { passive: false });

  let throttle = 0.7;

  function read() {
    // Fine mouse contribution: a mousedown-drag (or pointer-locked) nudges.
    let mPitch = 0;
    let mRoll = 0;
    if (state.pointerLocked) {
      mPitch = THREE_clamp(state.mouseY * 0.006, -1, 1);
      mRoll = THREE_clamp(state.mouseX * 0.006, -1, 1);
      state.mouseX *= 0.6;
      state.mouseY *= 0.6;
    }
    // Throttle from wheel plus keys.
    if (keys.has('KeyW')) throttle += 0.6 * DT;
    if (keys.has('KeyS')) throttle -= 0.6 * DT;
    if (state.wheel) { throttle += state.wheel; state.wheel = 0; }
    throttle = Math.max(0, Math.min(1, throttle));

    const pitch = (keys.has('ArrowUp') ? -1 : 0) + (keys.has('ArrowDown') ? 1 : 0) + mPitch;
    const roll = (keys.has('ArrowLeft') ? -1 : 0) + (keys.has('ArrowRight') ? 1 : 0) + mRoll;
    const yaw = (keys.has('KeyA') ? -1 : 0) + (keys.has('KeyD') ? 1 : 0);
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || state.mouseDown;

    return { pitch: clamp(pitch), roll: clamp(roll), yaw, throttle, boost };
  }

  // A crude dt for the throttle ramp; the main loop sets it each frame.
  let DT = 1 / 60;
  return {
    read,
    setDt(dt) { DT = dt; },
    state,
    get throttle() { return throttle; },
    setThrottle(v) { throttle = v; },
    keys,
  };
}

function clamp(v) { return Math.max(-1, Math.min(1, v)); }
function THREE_clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
