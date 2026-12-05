// EMBERWAKE — input.js
// One job: keyboard and mouse. Tracks held keys, edge-triggered presses,
// and the mouse position in canvas pixels, so world.js only ever reads a
// plain controls object and main.js only ever asks what was pressed.

export function createInput(canvas) {
  const input = {
    held: new Set(),
    pressed: new Set(),
    mouseX: null,
    mouseY: null,
    mouseDown: false,
    scaleX: 1,
    scaleY: 1,
  };
  const key = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    const k = key(e);
    if (!input.held.has(k)) input.pressed.add(k);
    input.held.add(k);
  });
  window.addEventListener('keyup', (e) => {
    input.held.delete(key(e));
  });
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) * input.scaleX;
    input.mouseY = (e.clientY - rect.top) * input.scaleY;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) input.mouseDown = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}

export function isHeld(input, k) {
  return input.held.has(k);
}

export function wasPressed(input, k) {
  return input.pressed.has(k);
}

export function endFrame(input) {
  input.pressed.clear();
}

// Read the live controls for one simulation step. Mouse coordinates are
// already in canvas pixels; main.js converts them to world coordinates.
export function readControls(input) {
  return {
    up: isHeld(input, 'w') || isHeld(input, 'ArrowUp'),
    down: isHeld(input, 's') || isHeld(input, 'ArrowDown'),
    left: isHeld(input, 'a') || isHeld(input, 'ArrowLeft'),
    right: isHeld(input, 'd') || isHeld(input, 'ArrowRight'),
    brake: isHeld(input, ' ') || isHeld(input, 'Shift'),
    scan: isHeld(input, 'e') || isHeld(input, 'E'),
    mouseX: input.mouseX,
    mouseY: input.mouseY,
    mouseDown: input.mouseDown,
  };
}
