// Keyboard and mouse state. main.js polls `keys` each frame and drains the
// pressed-once queue; dragging the mouse turns the camera, wheel trims zoom.

const keys = new Set();
const pressedQueue = [];
const mouse = { x: 0, y: 0, down: false, dragDX: 0, clicked: null, wheel: 0 };

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyM', 'KeyH', 'KeyN', 'KeyP', 'KeyR',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight',
  'Enter', 'Escape', 'Tab',
]);

function installInput(canvas, onGesture) {
  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressedQueue.push(event.code);
    keys.add(event.code);
    onGesture();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  let lastX = 0;
  canvas.addEventListener('pointerdown', (event) => {
    mouse.down = true;
    lastX = event.clientX;
    mouse.clicked = canvasPoint(canvas, event);
    onGesture();
  });
  window.addEventListener('pointermove', (event) => {
    const point = canvasPoint(canvas, event);
    mouse.x = point.x;
    mouse.y = point.y;
    if (mouse.down) {
      mouse.dragDX += event.clientX - lastX;
      lastX = event.clientX;
    }
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    mouse.wheel += Math.sign(event.deltaY);
  }, { passive: false });
}

function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * canvas.width,
    y: (event.clientY - rect.top) / rect.height * canvas.height,
  };
}

function drainPressed() {
  const out = pressedQueue.slice();
  pressedQueue.length = 0;
  return out;
}

function takeClick() {
  const click = mouse.clicked;
  mouse.clicked = null;
  return click;
}

function takeDragDX() {
  const dx = mouse.dragDX;
  mouse.dragDX = 0;
  return dx;
}

function takeWheel() {
  const wheel = mouse.wheel;
  mouse.wheel = 0;
  return wheel;
}

// Movement wish in camera space: x = strafe right, y = forward.
function moveWish() {
  let x = 0, y = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  const length = Math.hypot(x, y);
  if (length > 0) { x /= length; y /= length; }
  return { x, y, active: length > 0 };
}

function sprintHeld() {
  return keys.has('ShiftLeft') || keys.has('ShiftRight');
}
function brakeHeld() {
  return keys.has('Space') || keys.has('KeyS') || keys.has('ArrowDown');
}
