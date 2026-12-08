// controls.js: keyboard and mouse input. The game reads this one object;
// nothing else touches key or mouse events.

export function createControls(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(), // keys struck since the last frame was consumed
    mouse: { x: 0, y: 0, down: false, clicked: null },
    target: null, // clicked pitch point the active player runs toward
    shootHeld: 0, // seconds the shoot key has been held
    shootCharging: false,
    curl: 0,
  };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  function canvasPoint(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  }

  window.addEventListener('keydown', (e) => {
    const k = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(k)) e.preventDefault();
    if (!e.repeat) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    input.mouse = { ...canvasPoint(e), down: input.mouse.down, clicked: input.mouse.clicked };
  });
  canvas.addEventListener('mousedown', (e) => {
    const pt = canvasPoint(e);
    input.mouse = { ...pt, down: true, clicked: pt };
    input.target = pt;
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });

  // Reads the current movement intent: keys first, else the clicked point.
  input.moveVector = (G) => {
    const p = G.activePlayerRef;
    let dx = 0, dy = 0;
    // S is the shoot key while the carrier has the ball, so it stops moving
    // the player down in that moment; arrows still move in every direction.
    const shooting = G.ball && G.ball.owner === G.activePlayerRef;
    if (input.keys.has('ArrowUp') || input.keys.has('KeyW')) dy -= 1;
    if (input.keys.has('ArrowDown') || (!shooting && input.keys.has('KeyS'))) dy += 1;
    if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) dx -= 1;
    if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) dx += 1;
    if (dx || dy) {
      input.target = null;
      const l = Math.hypot(dx, dy);
      return { x: dx / l, y: dy / l };
    }
    if (input.target && p) {
      const tx = input.target.x - p.x, ty = input.target.y - p.y;
      const d = Math.hypot(tx, ty);
      if (d < 8) { input.target = null; return null; }
      return { x: tx / d, y: ty / d };
    }
    return null;
  };

  input.sprinting = () => input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');

  // True once for a key struck since the last consume.
  input.wasPressed = (code) => input.pressed.has(code);
  input.consumePressed = () => input.pressed.clear();

  // Shoot charging: S or C held while the carrier has the ball.
  input.updateShoot = (dt, hasBall) => {
    const holding = (input.keys.has('KeyS') || input.keys.has('KeyC')) && hasBall;
    if (holding) {
      input.shootCharging = true;
      input.shootHeld = Math.min(1, input.shootHeld + dt / 0.9);
      if (input.keys.has('ArrowLeft') || input.keys.has('KeyA')) input.curl = -1;
      else if (input.keys.has('ArrowRight') || input.keys.has('KeyD')) input.curl = 1;
      else input.curl = 0;
    } else if (input.shootCharging) {
      // Released: the shot fires, handled by the caller reading shootHeld.
      input.shootCharging = false;
      const power = input.shootHeld;
      input.shootHeld = 0;
      return { released: true, power, curl: input.curl };
    }
    return { released: false, power: 0, curl: 0 };
  };

  return input;
}
