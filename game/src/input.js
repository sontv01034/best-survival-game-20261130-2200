// input.js — keyboard and mouse state for Emberfall Hollow.
// The game polls this module once per frame; it never owns game logic.
export const keys = new Set();
export const mouse = { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 };

let onFirstGesture = null;

/** Call once with the canvas; `gesture` runs on the first real input (unlocks audio). */
export function bindInput(canvas, gesture) {
  onFirstGesture = gesture;
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.key)) event.preventDefault();
    if (!event.repeat) keys.add(event.key.toLowerCase());
    wake();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    mouse.down = true;
    mouse.clicked = true;
    wake();
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

function wake() {
  if (onFirstGesture) {
    const fn = onFirstGesture;
    onFirstGesture = null;
    fn();
  }
}

/** True while any of the given keys is held. */
export function keyHeld(...names) {
  return names.some((name) => keys.has(name));
}

/** True once for a key press; consumes it so a single press fires one action. */
export function keyPressed(name) {
  if (keys.has(name)) {
    keys.delete(name);
    return true;
  }
  return false;
}

/** True once for a mouse click; consumes it. */
export function mouseClicked() {
  if (mouse.clicked) {
    mouse.clicked = false;
    return true;
  }
  return false;
}
