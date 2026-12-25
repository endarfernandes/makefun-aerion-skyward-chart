// AERION: Skyward Chart — entry point. Owns the game state, the frame loop,
// mode transitions (title / play / chart / dialogue / pause / completion) and
// the wiring between input, player, quests, audio, render and UI.

// Loaded last of the classic scripts in index.html, after config, world,
// audio, input, player, quests, render, ui and shots have defined their
// named declarations in the shared scope. No modules, so file:// works too.
const canvas = document.getElementById('game');
const canvasCtx = canvas.getContext('2d');

function createState() {
  return {
    mode: 'title',            // title | play | map | dialogue | help | pause | complete
    helpFrom: 'title',
    skyMode: 'golden',
    time: 0,
    playTime: 0,
    hero: createHero(),
    skiff: createSkiff(),
    cam: createCamera(),
    riding: false,
    quest: createQuest(),
    decor: buildDecor(),
    clouds: buildClouds(),
    particles: [],
    events: [],
    banner: null,
    toast: null,
    prompt: null,
    dialogue: null,
    completeAt: null,
    buttons: [],
    mouseX: 0,
    mouseY: 0,
    shot: null,
    sunScreenX: null,
    edgeToastAt: -10,
  };
}

let state = createState();

// Screenshot scenes pose a real state and hold it still for the camera.
const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) {
  applyShot(state, shotName);
  canvas.style.cursor = 'none'; // posed scenes never capture a stray pointer
}

installInput(canvas, () => startAudio());

function resetVoyage() {
  const decor = state.decor;
  const clouds = state.clouds;
  resetFragments();
  state = createState();
  state.decor = decor;
  state.clouds = clouds;
  state.mode = 'play';
  window.__aerion = state;
  state.banner = {
    title: 'PORT SAFFRA',
    sub: 'Harbor Master Marisol is waiting by the chart office, north of the dock.',
    until: state.time + 4.6,
  };
}

function startVoyage() {
  state.mode = 'play';
  state.banner = {
    title: 'PORT SAFFRA',
    sub: 'Harbor Master Marisol is waiting by the chart office, north of the dock.',
    until: state.time + 4.6,
  };
  playUiClick();
}

function handleButton(id) {
  if (id === 'start') startVoyage();
  else if (id === 'help') { state.helpFrom = state.mode; state.mode = 'help'; playUiClick(); }
  else if (id === 'close-help') { state.mode = state.helpFrom === 'title' ? 'title' : state.helpFrom === 'pause' ? 'pause' : 'play'; playUiClick(); }
  else if (id === 'resume') { state.mode = 'play'; playUiClick(); }
  else if (id === 'restart') { resetVoyage(); playUiClick(); }
  else if (id === 'sail-on') { state.mode = 'play'; state.completeAt = null; playUiClick(); }
}

function handlePressed(code) {
  if (state.mode === 'title') {
    if (code === 'Enter' || code === 'Space') startVoyage();
    else if (code === 'KeyH') { state.helpFrom = 'title'; state.mode = 'help'; }
    return;
  }
  if (code === 'KeyN') { toggleMute(); return; }
  if (state.mode === 'help') {
    if (code === 'Escape' || code === 'KeyH' || code === 'Enter') handleButton('close-help');
    return;
  }
  if (state.mode === 'map') {
    if (code === 'KeyM' || code === 'Escape' || code === 'Tab') { state.mode = 'play'; playUiClick(); }
    return;
  }
  if (state.mode === 'dialogue') {
    if (code === 'KeyE' || code === 'Enter' || code === 'Space') advanceDialogue(state);
    return;
  }
  if (state.mode === 'pause') {
    if (code === 'Escape' || code === 'KeyP' || code === 'Enter') state.mode = 'play';
    else if (code === 'KeyR') resetVoyage();
    return;
  }
  if (state.mode === 'complete') {
    if (code === 'Enter' || code === 'Space') handleButton('sail-on');
    else if (code === 'KeyR') resetVoyage();
    return;
  }
  // Playing.
  if (code === 'KeyM' || code === 'Tab') { state.mode = 'map'; playUiClick(); }
  else if (code === 'KeyH') { state.helpFrom = 'play'; state.mode = 'help'; }
  else if (code === 'Escape' || code === 'KeyP') state.mode = 'pause';
  else if (code === 'KeyE' || code === 'Enter') interact();
}

function interact() {
  const interaction = nearestInteraction(state);
  // People and anchors outrank the skiff; a signpost never blocks boarding.
  if (interaction && interaction.kind !== 'sign') { performInteraction(state, interaction); return; }
  const result = tryBoardOrDock(state);
  if (!result && interaction) { performInteraction(state, interaction); return; }
  if (!result) {
    state.toast = {
      text: 'Nothing here but sky-wind. Follow the amber diamond, or press M for the chart.',
      until: state.time + 2.4,
    };
  }
}

function drainEvents() {
  for (const event of state.events) {
    if (event.type === 'footstep') playFootstep(event.sprinting);
    else if (event.type === 'board' || event.type === 'dock') playSailFlap();
    else if (event.type === 'anchor') playAnchorChime();
    else if (event.type === 'fragment') playFragment();
    else if (event.type === 'discovery') playDiscovery();
    else if (event.type === 'blip') playDialogueBlip();
    else if (event.type === 'click') playUiClick();
    else if (event.type === 'denied') playDenied();
    else if (event.type === 'edge' && state.time - state.edgeToastAt > 6) {
      state.edgeToastAt = state.time;
      state.toast = {
        text: 'The cloud sea is no road on foot — use a rope bridge, or take the sky-skiff.',
        until: state.time + 3.2,
      };
    }
  }
  state.events.length = 0;
}

function update(dt) {
  state.mouseX = mouse.x;
  state.mouseY = mouse.y;
  for (const code of drainPressed()) handlePressed(code);
  const click = takeClick();
  if (click) {
    for (const button of state.buttons) {
      if (click.x >= button.x && click.x <= button.x + button.w
          && click.y >= button.y && click.y <= button.y + button.h) {
        handleButton(button.id);
        break;
      }
    }
  }
  const dragDX = takeDragDX();
  const wheel = takeWheel();
  if (state.shot) return; // posed screenshot scenes hold still

  state.time += dt;
  if (state.mode === 'title') {
    // A slow establishing drift over Port Saffra behind the title.
    state.cam.heading = Math.sin(state.time * 0.07) * 0.16;
    updateAudio(dt, false);
    drainEvents();
    return;
  }
  if (state.mode !== 'play' && state.mode !== 'dialogue') {
    updateAudio(dt, false);
    drainEvents();
    return;
  }

  state.playTime += dt;
  if (dragDX !== 0 && state.mode === 'play') {
    state.cam.heading += dragDX * 0.0042;
    state.cam.manualTimer = 2.6;
  }
  if (wheel !== 0) state.cam.zoom = clamp(state.cam.zoom - wheel * 0.09, 0.78, 1.3);

  if (state.mode === 'play') {
    updatePlayer(state, dt);
    updateQuests(state);
    const interaction = nearestInteraction(state);
    const dock = dockHint(state);
    state.prompt = interaction && interaction.kind !== 'sign' ? interaction.prompt
      : dock ?? (interaction ? interaction.prompt : null);
    if (state.completeAt && state.time >= state.completeAt && state.mode === 'play') {
      state.mode = 'complete';
      state.completeAt = null;
    }
  }
  updateAudio(dt, state.riding && Math.abs(state.skiff.speed) > 60);
  drainEvents();
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = now;
  update(dt);
  drawScene(canvasCtx, state);
  drawUI(canvasCtx, state);
  requestAnimationFrame(frame);
}

// Exposed for play-testing and screenshot verification; not used by the game.
window.__aerion = state;
requestAnimationFrame(frame);
