// The cartographer and her sky-skiff: weighted movement, stamina, sailing with
// steering and brake, boarding/docking, and the follow camera that frames the
// horizon. Heading 0 is north (-y), positive turns clockwise toward east.

function forwardOf(heading) { return { x: Math.sin(heading), y: -Math.cos(heading) }; }
function rightOf(heading) { return { x: Math.cos(heading), y: Math.sin(heading) }; }
function headingOf(dx, dy) { return Math.atan2(dx, -dy); }

function createHero() {
  return {
    x: 1346, y: 1838, heading: 0.06, speed: 0, walkPhase: 0,
    stamina: TUNING.staminaMax, sprinting: false, moving: false, stepMark: 0,
  };
}

function createSkiff() {
  // Moored off Port Saffra's south dock, just beyond the isle rim so she can
  // cast off into open cloud without scraping the shore.
  return { x: 1512, y: 1992, heading: -0.35, speed: 0, sail: 0 };
}

function createCamera() {
  return { heading: 0.02, zoom: 1, manualTimer: 0, shake: 0 };
}

function spawnParticles(state, x, y, count, options = {}) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (options.speed ?? 60) * (0.35 + Math.random());
    state.particles.push({
      x, y,
      vx: Math.cos(angle) * speed + (options.vx ?? 0),
      vy: Math.sin(angle) * speed * 0.6 + (options.vy ?? 0),
      life: 0, maxLife: (options.life ?? 1.1) * (0.6 + Math.random() * 0.8),
      size: (options.size ?? 5) * (0.6 + Math.random() * 0.9),
      colour: options.colour ?? '#ffd27a',
      rise: options.rise ?? 26,
    });
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt - p.rise * dt;
    p.vx *= (1 - dt * 1.4);
    p.vy *= (1 - dt * 1.4);
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
}

function updateHeroOnFoot(state, dt) {
  const hero = state.hero;
  const wish = moveWish();
  const wantSprint = sprintHeld() && wish.active && hero.stamina > 1;
  hero.sprinting = wantSprint;
  if (wantSprint) hero.stamina = Math.max(0, hero.stamina - TUNING.staminaDrain * dt);
  else hero.stamina = Math.min(TUNING.staminaMax, hero.stamina + TUNING.staminaRegen * dt);

  if (wish.active) {
    const fwd = forwardOf(state.cam.heading);
    const right = rightOf(state.cam.heading);
    const dx = fwd.x * wish.y + right.x * wish.x;
    const dy = fwd.y * wish.y + right.y * wish.x;
    const desired = headingOf(dx, dy);
    const turn = clamp(angleDelta(hero.heading, desired), -TUNING.turnRate * dt, TUNING.turnRate * dt);
    hero.heading += turn;
    const aligned = 1 - Math.min(1, Math.abs(angleDelta(hero.heading, desired)) / 1.2);
    const target = (wantSprint ? TUNING.sprintSpeed : TUNING.walkSpeed) * (0.35 + 0.65 * aligned);
    hero.speed = lerp(hero.speed, target, 1 - Math.exp(-dt * 7));
  } else {
    hero.speed = lerp(hero.speed, 0, 1 - Math.exp(-dt * 9));
    if (hero.speed < 2) hero.speed = 0;
  }

  hero.moving = hero.speed > 8;
  if (hero.moving) {
    const fwd = forwardOf(hero.heading);
    const nx = hero.x + fwd.x * hero.speed * dt;
    const ny = hero.y + fwd.y * hero.speed * dt;
    // Slide along the isle rim instead of stopping dead at the cloud edge.
    if (isWalkable(nx, ny)) { hero.x = nx; hero.y = ny; }
    else if (isWalkable(nx, hero.y)) hero.x = nx;
    else if (isWalkable(hero.x, ny)) hero.y = ny;
    else if (wish.active) state.events.push({ type: 'edge' });

    hero.walkPhase += dt * (hero.sprinting ? 11.5 : 8.2) * (hero.speed / TUNING.walkSpeed);
    const step = Math.floor(hero.walkPhase / Math.PI);
    if (step !== hero.stepMark) {
      hero.stepMark = step;
      state.events.push({ type: 'footstep', sprinting: hero.sprinting });
      spawnParticles(state, hero.x, hero.y + 6, 2, { colour: 'rgba(246,234,210,0.8)', speed: 16, size: 4, life: 0.6, rise: 8 });
    }
  }
}

// Wind-lane readout for a heading: alignment in [-1,1] (1 = dead run with
// the prevailing NE wind, -1 = beating straight into it) plus the thrust and
// top-speed factors it produces. Shared by sailing physics, HUD and tests.
function windInfo(heading) {
  const alignment = Math.cos(angleDelta(WIND.heading, heading));
  return {
    heading: WIND.heading,
    label: WIND.label,
    alignment,
    thrustFactor: 1 + WIND.thrustBoost * alignment,
    speedFactor: 1 + WIND.speedBoost * alignment,
    maxSpeed: TUNING.skiffMaxSpeed * (1 + WIND.speedBoost * alignment),
    kind: alignment > 0.35 ? 'tailwind' : alignment < -0.35 ? 'headwind' : 'crosswind',
  };
}

function updateSkiffSailing(state, dt) {
  const skiff = state.skiff;
  const hero = state.hero;
  const steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0)
              + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
  const thrust = keys.has('KeyW') || keys.has('ArrowUp');
  const braking = keys.has('Space');               // pure brake, never reverses
  const reversing = keys.has('KeyS') || keys.has('ArrowDown');
  const way = clamp(Math.abs(skiff.speed) / TUNING.skiffMaxSpeed, 0, 1);

  skiff.heading += steer * TUNING.skiffTurnRate * dt * (0.45 + 0.55 * way);
  // Wind lane: the prevailing NE wind fills the sail on a run and fights it
  // on a beat. Both thrust and the speed cap scale with alignment, so the
  // same W key is plainly faster downwind than upwind — but never so weak
  // upwind that docking or steering stops working.
  const wind = windInfo(skiff.heading);
  state.wind = wind;
  if (thrust) skiff.speed += TUNING.skiffThrust * wind.thrustFactor * dt;
  if (reversing) skiff.speed -= (skiff.speed > 6 ? 380 : 120) * dt;
  if (braking) skiff.speed = Math.sign(skiff.speed) * Math.max(0, Math.abs(skiff.speed) - 420 * dt);
  skiff.speed *= Math.exp(-dt * (braking || reversing ? 1.1 : 0.32));
  skiff.speed = clamp(skiff.speed, -95, wind.maxSpeed);
  skiff.sail = lerp(skiff.sail, thrust ? clamp(0.72 + wind.alignment * 0.28, 0.4, 1)
    : braking || reversing ? 0.25 : 0.62, 1 - Math.exp(-dt * 2.4));

  const fwd = forwardOf(skiff.heading);
  skiff.x = clamp(skiff.x + fwd.x * skiff.speed * dt, 60, WORLD.width - 60);
  skiff.y = clamp(skiff.y + fwd.y * skiff.speed * dt, 60, WORLD.height - 60);

  // Isle hearts are solid to a hull; the rim shallows can be skimmed, and the
  // skiff slides around the shore rather than stopping dead against it.
  for (const isle of ISLES) {
    const d = dist(skiff.x, skiff.y, isle.x, isle.y);
    const minD = isle.r * 0.62;
    if (d < minD && d > 0.01) {
      skiff.x = isle.x + (skiff.x - isle.x) / d * minD;
      skiff.y = isle.y + (skiff.y - isle.y) / d * minD;
      skiff.speed *= Math.exp(-dt * 1.6);
    }
  }

  hero.x = skiff.x;
  hero.y = skiff.y;
  hero.heading = skiff.heading;
  hero.moving = Math.abs(skiff.speed) > 14;
  hero.sprinting = false;

  if (Math.abs(skiff.speed) > 90 && Math.random() < dt * 22) {
    const back = forwardOf(skiff.heading + Math.PI);
    spawnParticles(state, skiff.x + back.x * 46, skiff.y + back.y * 46, 2, {
      colour: 'rgba(255,241,220,0.85)', speed: 22, size: 9, life: 1.5, rise: 4,
      vx: back.x * 40, vy: back.y * 40,
    });
  }
}

function updatePlayer(state, dt) {
  if (state.riding) updateSkiffSailing(state, dt);
  else updateHeroOnFoot(state, dt);
  updateParticles(state, dt);
  updateCamera(state, dt);
}

function updateCamera(state, dt) {
  const cam = state.cam;
  cam.manualTimer = Math.max(0, cam.manualTimer - dt);
  cam.shake = Math.max(0, cam.shake - dt * 2.2);
  const subjectHeading = state.riding ? state.skiff.heading : state.hero.heading;
  const subjectMoving = state.riding ? Math.abs(state.skiff.speed) > 30 : state.hero.moving;
  if (subjectMoving && cam.manualTimer <= 0) {
    const delta = angleDelta(cam.heading, subjectHeading);
    cam.heading += delta * (1 - Math.exp(-dt * TUNING.cameraTurnRate));
  }
}

// E near the moored skiff boards her; E while sailing near an isle docks and steps ashore.
function tryBoardOrDock(state) {
  const hero = state.hero, skiff = state.skiff;
  if (!state.riding) {
    if (dist(hero.x, hero.y, skiff.x, skiff.y) < 125) {
      state.riding = true;
      hero.x = skiff.x; hero.y = skiff.y; hero.heading = skiff.heading; hero.speed = 0;
      state.cam.heading = skiff.heading;
      state.events.push({ type: 'board' });
      return 'boarded';
    }
    return null;
  }
  const { isle, edgeDistance } = nearestIsle(skiff.x, skiff.y);
  if (edgeDistance < 120) {
    const d = dist(skiff.x, skiff.y, isle.x, isle.y) || 1;
    hero.x = isle.x + (skiff.x - isle.x) / d * isle.r * 0.78;
    hero.y = isle.y + (skiff.y - isle.y) / d * isle.r * 0.78;
    hero.heading = headingOf(isle.x - hero.x, isle.y - hero.y);
    hero.speed = 0;
    skiff.speed = 0;
    state.riding = false;
    state.events.push({ type: 'dock', isle: isle.id });
    return 'docked';
  }
  state.events.push({ type: 'denied' });
  state.toast = { text: 'Too far from land to dock — sail closer to an isle rim.', until: state.time + 2.6 };
  return 'too-far';
}

function dockHint(state) {
  if (!state.riding) {
    return dist(state.hero.x, state.hero.y, state.skiff.x, state.skiff.y) < 125
      ? 'E — board the sky-skiff' : null;
  }
  const { isle, edgeDistance } = nearestIsle(state.skiff.x, state.skiff.y);
  return edgeDistance < 120 ? `E — dock at ${isle.name}` : null;
}
