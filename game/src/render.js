// Pseudo-3D third-person renderer: a real horizon over a cloud sea, perspective
// island discs with rock undersides, tall landmark billboards, depth-sorted
// objects and distance haze. The camera rides behind the hero, so the world
// always pulls forward toward the next landmark. Canvas 2D, no assets.

const FOCAL = 442;        // projection denominator at the hero's ground point
const GROUND_K = 98000;   // how fast the ground falls away toward the horizon (flatter = vaster)
const SUN_HEADING = -0.40; // the sun hangs north-west, so it lights the voyage

// Project a world point (with a height above its ground) to screen space.
// Returns null when the point is behind the camera plane.
function projectPoint(state, x, y, height = 0) {
  const camDistance = TUNING.cameraDistance / state.cam.zoom;
  const fwd = forwardOf(state.cam.heading);
  const right = rightOf(state.cam.heading);
  const camX = state.hero.x - fwd.x * camDistance;
  const camY = state.hero.y - fwd.y * camDistance;
  const relX = x - camX, relY = y - camY;
  const f = relX * fwd.x + relY * fwd.y;      // ahead distance
  const r = relX * right.x + relY * right.y;  // sideways distance
  const denom = f + 190;
  if (denom < 46) return null;
  const scale = FOCAL / denom;
  const shakeX = state.cam.shake > 0 ? Math.sin(state.time * 47) * state.cam.shake * 7 : 0;
  const shakeY = state.cam.shake > 0 ? Math.cos(state.time * 53) * state.cam.shake * 5 : 0;
  return {
    // Wider horizontal spread = narrower effective field of view: side
    // isles leave the frame sooner, so one or two landmarks own a shot
    // instead of the whole chart crowding in as a miniature.
    x: VIEW.width / 2 + r * scale * 1.34 + shakeX,
    y: VIEW.horizon + GROUND_K / denom - height * scale + shakeY,
    scale, f, r,
    // Haze bites earlier and deeper: isles beyond the next crossing read as
    // silhouettes in warm air, not as complete detailed discs.
    haze: clamp((f - 430) / 1500, 0, 0.72),
  };
}

function skyOf(state) { return SKIES[state.skyMode] ?? SKIES.golden; }

function drawScene(ctx, state) {
  const sky = skyOf(state);
  drawSky(ctx, state, sky);
  drawDistantIsles(ctx, state, sky);
  drawCloudSeaBase(ctx, state, sky);

  // Island bases first (far to near), then bridges, then every standing object
  // depth-sorted together so trees, people and landmarks occlude correctly.
  const isleViews = ISLES
    .map((isle) => ({ isle, view: projectPoint(state, isle.x, isle.y) }))
    .filter((entry) => entry.view && entry.view.f > -420)
    .sort((a, b) => b.view.f - a.view.f);
  for (const cloud of state.clouds) drawCloudPuff(ctx, state, cloud, sky, 'far');
  for (const { isle, view } of isleViews) drawIslandBase(ctx, state, isle, view, sky);
  for (const bridge of BRIDGES) drawBridge(ctx, state, bridge, sky);

  const objects = collectObjects(state);
  objects.sort((a, b) => b.f - a.f);
  for (const object of objects) object.draw(ctx);

  drawAnchorBeams(ctx, state);
  drawParticles(ctx, state);
  drawWindStreaks(ctx, state);
  for (const cloud of state.clouds) drawCloudPuff(ctx, state, cloud, sky, 'near');
  drawAmbientMotes(ctx, state, sky);
  if (state.skyMode === 'dusk') drawRain(ctx, state);
  drawVignette(ctx, state);
}

function drawSky(ctx, state, sky) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.horizon + 60);
  gradient.addColorStop(0, sky.top);
  gradient.addColorStop(0.45, sky.mid);
  gradient.addColorStop(0.8, sky.low);
  gradient.addColorStop(1, sky.horizonGlow);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.horizon + 60);

  // Stars fading in toward the zenith.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 130; i++) {
    const x = (seeded(i * 7 + 1) * VIEW.width + angleDelta(0, state.cam.heading) * -160 + VIEW.width) % VIEW.width;
    const y = seeded(i * 7 + 2) * VIEW.horizon * 0.72;
    const twinkle = 0.55 + 0.45 * Math.sin(state.time * 1.7 + i * 2.3);
    ctx.globalAlpha = sky.starAlpha * twinkle * (1 - y / (VIEW.horizon * 0.85));
    ctx.fillRect(x, y, seeded(i * 7 + 3) > 0.85 ? 2.4 : 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  // Sun, placed by azimuth so turning the camera swings it across the sky.
  const sunDelta = angleDelta(state.cam.heading, SUN_HEADING);
  if (Math.abs(sunDelta) < 1.25) {
    const sunX = VIEW.width / 2 + Math.tan(sunDelta) * 780;
    const sunY = VIEW.horizon - 118;
    const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 210);
    halo.addColorStop(0, sky.sunHalo);
    halo.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 220, sunY - 220, 440, 440);
    ctx.fillStyle = sky.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();
    state.sunScreenX = sunX;
  } else {
    state.sunScreenX = null;
  }

  // Slow birds crossing the golden hour.
  ctx.strokeStyle = 'rgba(30, 38, 64, 0.75)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const speed = 14 + seeded(i * 13) * 10;
    const x = ((seeded(i * 13 + 1) * 1600 + state.time * speed) % 1600) - 160;
    const y = 92 + seeded(i * 13 + 2) * 110 + Math.sin(state.time * 0.9 + i * 2.1) * 7;
    const flap = Math.sin(state.time * 6 + i * 1.7) * 4;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + flap);
    ctx.quadraticCurveTo(x - 3, y - 3, x, y);
    ctx.quadraticCurveTo(x + 3, y - 3, x + 9, y + flap);
    ctx.stroke();
  }
}

// Far silhouettes beyond the chart edge: the world plainly continues.
const DISTANT = [
  { heading: -1.15, size: 170, spire: 62 }, { heading: -0.82, size: 110, spire: 0 },
  { heading: -0.45, size: 215, spire: 88 }, { heading: -0.12, size: 140, spire: 40 },
  { heading: 0.28, size: 235, spire: 78 }, { heading: 0.66, size: 125, spire: 0 },
  { heading: 1.02, size: 185, spire: 58 }, { heading: 2.6, size: 200, spire: 70 },
  { heading: -2.7, size: 160, spire: 46 }, { heading: 3.05, size: 220, spire: 84 },
];

function drawDistantIsles(ctx, state, sky) {
  for (const far of DISTANT) {
    const delta = angleDelta(state.cam.heading, far.heading);
    if (Math.abs(delta) > 1.15) continue;
    const x = VIEW.width / 2 + Math.tan(delta) * 820;
    const y = VIEW.horizon + 16 + Math.sin(far.heading * 7) * 7;
    ctx.fillStyle = sky.silhouette;
    ctx.globalAlpha = 0.27;
    ctx.beginPath();
    ctx.ellipse(x, y, far.size, far.size * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath(); // rock underside, mostly swallowed by cloud and haze
    ctx.moveTo(x - far.size * 0.92, y + 2);
    ctx.quadraticCurveTo(x - far.size * 0.3, y + far.size * 0.30, x, y + far.size * 0.44);
    ctx.quadraticCurveTo(x + far.size * 0.3, y + far.size * 0.30, x + far.size * 0.92, y + 2);
    ctx.closePath();
    ctx.fill();
    if (far.spire > 0) {
      ctx.beginPath();
      ctx.moveTo(x - 20, y - 4);
      ctx.quadraticCurveTo(x - 12, y - far.spire * 0.7, x - 4, y - far.spire);
      ctx.lineTo(x + 7, y - far.spire - 10);
      ctx.quadraticCurveTo(x + 15, y - far.spire * 0.6, x + 22, y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x - far.size * 0.42, y - 12, far.size * 0.20, 13, 0, Math.PI, 0);
      ctx.ellipse(x + far.size * 0.48, y - 9, far.size * 0.15, 10, 0, Math.PI, 0);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawCloudSeaBase(ctx, state, sky) {
  const gradient = ctx.createLinearGradient(0, VIEW.horizon, 0, VIEW.height);
  gradient.addColorStop(0, sky.seaTop);
  gradient.addColorStop(0.28, sky.cloudMid);
  gradient.addColorStop(0.68, sky.cloudShadow);
  gradient.addColorStop(1, sky.seaBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, VIEW.horizon, VIEW.width, VIEW.height - VIEW.horizon);

  // Sun glitter path across the cloud sea.
  if (state.sunScreenX !== null && state.sunScreenX !== undefined) {
    const glitter = ctx.createLinearGradient(state.sunScreenX - 150, 0, state.sunScreenX + 150, 0);
    glitter.addColorStop(0, 'rgba(255, 214, 150, 0)');
    glitter.addColorStop(0.5, 'rgba(255, 214, 150, 0.34)');
    glitter.addColorStop(1, 'rgba(255, 214, 150, 0)');
    ctx.fillStyle = glitter;
    ctx.beginPath();
    ctx.moveTo(state.sunScreenX - 42, VIEW.horizon);
    ctx.lineTo(state.sunScreenX + 42, VIEW.horizon);
    ctx.lineTo(state.sunScreenX + 210, VIEW.height);
    ctx.lineTo(state.sunScreenX - 210, VIEW.height);
    ctx.closePath();
    ctx.fill();
  }

  // Textured cloud sea: overlapping puff rows from horizon to frame bottom,
  // each puff a mauve shadow belly under a lit cream crown (the layered
  // read the dusk shot gets, in golden-hour colours). Rows grow and spread
  // toward the viewer and parallax as the camera turns, so the sea has
  // depth and surface — never a flat sand-coloured sheet.
  for (let row = 0; row < 9; row++) {
    const t = row / 8;
    const rowY = VIEW.horizon + 10 + Math.pow(t, 1.65) * (VIEW.height - VIEW.horizon - 6);
    const puffRx = 96 + t * t * 430;
    const puffRy = 9 + t * t * 56;
    const spacing = puffRx * 0.68;
    const shift = -angleDelta(0, state.cam.heading) * (90 + row * 95)
      + state.time * (2 + row * 2.2);
    const count = Math.ceil((VIEW.width + spacing * 2) / spacing);
    for (let i = -1; i < count; i++) {
      const seed = row * 131 + i * 17;
      const px = ((i * spacing + shift + seeded(seed) * spacing * 0.5) % (VIEW.width + spacing * 2)
        + VIEW.width + spacing * 2) % (VIEW.width + spacing * 2) - spacing;
      const py = rowY + (seeded(seed + 1) - 0.5) * puffRy * 1.1;
      const rx = puffRx * (0.78 + seeded(seed + 2) * 0.5);
      const ry = puffRy * (0.8 + seeded(seed + 3) * 0.45);
      // Shadow belly first, offset down-sun, then the lit crown on top.
      ctx.fillStyle = sky.cloudShadow;
      ctx.globalAlpha = 0.12 + t * 0.16;
      ctx.beginPath();
      ctx.ellipse(px + rx * 0.10, py + ry * 0.55, rx * 0.96, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sky.cloudMid;
      ctx.globalAlpha = 0.14 + t * 0.17;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sky.cloudLit;
      ctx.globalAlpha = 0.12 + t * 0.17;
      for (let lobe = 0; lobe < 3; lobe++) {
        const lx = px + (seeded(seed + 4 + lobe) - 0.5) * rx * 1.05;
        const ly = py - ry * (0.30 + seeded(seed + 8 + lobe) * 0.38);
        ctx.beginPath();
        ctx.ellipse(lx, ly, rx * (0.30 + seeded(seed + 12 + lobe) * 0.20), ry * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawCloudPuff(ctx, state, cloud, sky, layer) {
  const driftX = cloud.x + (state.time * cloud.drift) % 4200;
  const view = projectPoint(state, driftX > 3500 ? driftX - 4200 : driftX, cloud.y);
  if (!view) return;
  const isNear = view.f < TUNING.cameraDistance / state.cam.zoom - 40;
  if (layer === 'near' && !isNear) return;
  if (layer === 'far' && isNear) return;
  if (view.x < -420 || view.x > VIEW.width + 420) return;
  const rx = cloud.r * view.scale * 0.92;
  if (rx < 7) return;
  const ry = rx * 0.26;
  const baseY = view.y + ry * 0.9;
  ctx.globalAlpha = layer === 'near' ? 0.30 : clamp(0.58 - view.haze * 0.30, 0.28, 0.58);
  // Shadowed belly, lit crown, warm rim toward the sun — soft stacked layers.
  ctx.fillStyle = sky.cloudShadow;
  ctx.globalAlpha *= 0.78;
  ctx.beginPath();
  ctx.ellipse(view.x, baseY + ry * 0.42, rx * 0.94, ry * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha /= 0.78;
  ctx.fillStyle = sky.cloudMid;
  ctx.beginPath();
  ctx.ellipse(view.x, baseY, rx * 0.96, ry * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sky.cloudLit;
  for (let i = 0; i < 4; i++) {
    const px = view.x + (seeded(cloud.seed * 11 + i) - 0.5) * rx * 1.15;
    const py = baseY - ry * (0.28 + seeded(cloud.seed * 11 + i + 4) * 0.4);
    ctx.beginPath();
    ctx.ellipse(px, py, rx * (0.30 + seeded(cloud.seed * 11 + i + 8) * 0.22), ry * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// An irregular island rim: the shared seeded coastline from world.js, so the
// terrain disc, cliff rim, rock underside and chart outline are one shape.
function islandRimVertices(isle, cx, cy, rx, ry) {
  const vertices = [];
  for (let i = 0; i < ISLE_RIM_STEPS; i++) {
    const angle = isleRimAngle(isle, i);
    const wobble = isleRimWobble(isle, i);
    vertices.push({
      angle,
      x: cx + Math.cos(angle) * rx * wobble,
      y: cy + Math.sin(angle) * ry * wobble,
      wobble,
    });
  }
  return vertices;
}

function islandDiscPath(ctx, isle, cx, cy, rx, ry) {
  const vertices = islandRimVertices(isle, cx, cy, rx, ry);
  ctx.beginPath();
  vertices.forEach((vertex, i) => {
    const next = vertices[(i + 1) % vertices.length];
    const midX = (vertex.x + next.x) / 2;
    const midY = (vertex.y + next.y) / 2;
    if (i === 0) ctx.moveTo(midX, midY);
    else {
      const prev = vertices[i - 1];
      ctx.quadraticCurveTo(vertex.x, vertex.y, midX, midY);
      void prev;
    }
  });
  const first = vertices[0];
  const second = vertices[1];
  ctx.quadraticCurveTo(first.x, first.y, (first.x + second.x) / 2, (first.y + second.y) / 2);
  ctx.closePath();
  return vertices;
}

const ZONE_COLOURS = {
  meadow: { top: '#8fba5e', lit: '#b5d47e', rim: '#5d7f43', patch: '#7aa653' },
  pine:   { top: '#59835c', lit: '#7ba874', rim: '#3c5c40', patch: '#4c7350' },
  rock:   { top: '#97907f', lit: '#bab09a', rim: '#6e675a', patch: '#87806f' },
  sand:   { top: '#e6c98f', lit: '#f4ddab', rim: '#bd9a63', patch: '#dcbd80' },
  harbor: { top: '#93a95f', lit: '#b3c47c', rim: '#647544', patch: '#849a55' },
};

function drawIslandBase(ctx, state, isle, view, sky) {
  const colours = ZONE_COLOURS[isle.zone];
  const rx = isle.r * view.scale * 1.34;
  const ry = isle.r * view.scale * 0.35;
  const cx = view.x, cy = view.y;
  if (cx + rx < -80 || cx - rx > VIEW.width + 80) return;

  // Beyond the next crossing an isle is a hazy silhouette: a muted disc and
  // a short rock throat dissolving into cloud, no disc-and-cone diorama
  // detail competing with the one or two landmarks that matter this frame.
  if (view.f > 700) {
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = sky.silhouette;
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.94, cy + ry * 0.12);
    ctx.quadraticCurveTo(cx - rx * 0.34, cy + ry * 1.35, cx, cy + ry * 1.72);
    ctx.quadraticCurveTo(cx + rx * 0.34, cy + ry * 1.35, cx + rx * 0.94, cy + ry * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = colours.top;
    islandDiscPath(ctx, isle, cx, cy, rx, ry);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = sky.haze + '0.52)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.55, rx * 1.04, ry * 1.85, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Soft shadow the isle casts on the cloud sea far below.
  ctx.fillStyle = 'rgba(58, 48, 84, 0.17)';
  ctx.beginPath();
  ctx.ellipse(cx + rx * 0.16, cy + ry * 3.3, rx * 0.88, ry * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rock underside: a tapering, faceted cone hanging from the irregular rim,
  // with layered strata, a dark rim-shadow band and a sunlit west face. Tip
  // length, lean and rock tint vary per isle, so no two undersides match.
  // Shorter throat than a full cone: the underside suggests depth without
  // turning every isle into a hanging miniature.
  const tipY = cy + ry * (1.85 + seeded(isle.x * 11 + isle.y) * 0.8) + 30 * view.scale;
  const tipX = cx + (seeded(isle.x * 7) - 0.5) * rx * 0.34;
  const rim = islandRimVertices(isle, cx, cy, rx, ry);
  const southRim = rim.filter((v) => Math.sin(v.angle) > -0.25)
    .sort((a, b) => a.x - b.x);
  const ROCK_TINTS = {
    meadow: ['#a87f5a', '#7e6049', '#463633'],
    pine: ['#8d7458', '#66503f', '#3a3230'],
    rock: ['#9c8f78', '#756650', '#423a34'],
    sand: ['#c09a6c', '#96714e', '#584236'],
    harbor: ['#a37a54', '#7a5a42', '#44322e'],
  };
  const tint = ROCK_TINTS[isle.zone];
  const rock = ctx.createLinearGradient(cx - rx, cy, cx + rx, cy);
  rock.addColorStop(0, tint[0]);
  rock.addColorStop(0.42, tint[1]);
  rock.addColorStop(1, tint[2]);
  ctx.fillStyle = rock;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.99, cy + ry * 0.10);
  for (const vertex of southRim) ctx.lineTo(vertex.x, vertex.y + ry * 0.16);
  ctx.lineTo(cx + rx * 0.99, cy + ry * 0.10);
  ctx.quadraticCurveTo(cx + rx * 0.42, cy + ry * 1.8, tipX, tipY);
  ctx.quadraticCurveTo(cx - rx * 0.52, cy + ry * 1.7, cx - rx * 0.99, cy + ry * 0.10);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Facet shading: alternating light/dark wedges from rim to tip.
  for (let i = 0; i < 7; i++) {
    const fx = cx - rx + (i / 7) * rx * 2;
    ctx.fillStyle = i % 2 ? 'rgba(30, 22, 24, 0.16)' : 'rgba(255, 205, 150, 0.10)';
    ctx.beginPath();
    ctx.moveTo(fx, cy - ry * 0.2);
    ctx.lineTo(fx + rx * 0.30, cy - ry * 0.2);
    ctx.lineTo(tipX, tipY);
    ctx.closePath();
    ctx.fill();
  }
  // Layered strata: uneven bands that sag and pinch like real rock shelves.
  for (let i = 1; i <= 6; i++) {
    const bandY = cy + ry * (0.24 + i * 0.30);
    const sag = ry * (0.34 + seeded(isle.y + i * 17) * 0.3);
    ctx.strokeStyle = i % 2 ? 'rgba(40, 28, 26, 0.42)' : 'rgba(214, 170, 128, 0.30)';
    ctx.lineWidth = Math.max(1, (2 + (i % 3)) * view.scale);
    ctx.beginPath();
    ctx.moveTo(cx - rx, bandY + seeded(i * 31 + isle.x) * ry * 0.2);
    ctx.quadraticCurveTo(cx - rx * 0.3, bandY + sag, cx + rx * 0.25, bandY + sag * 0.8);
    ctx.quadraticCurveTo(cx + rx * 0.7, bandY + sag * 0.55, cx + rx, bandY - ry * 0.08);
    ctx.stroke();
    // Shelf shadow under every second band.
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(28, 20, 22, 0.18)';
      ctx.beginPath();
      ctx.moveTo(cx - rx, bandY + 3 * view.scale);
      ctx.quadraticCurveTo(cx, bandY + sag + 3 * view.scale, cx + rx, bandY);
      ctx.lineTo(cx + rx, bandY + ry * 0.22);
      ctx.quadraticCurveTo(cx, bandY + sag + ry * 0.22, cx - rx, bandY + ry * 0.24);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Rim shadow: the overhanging turf throws a dark band over the top rock.
  const rimShadow = ctx.createLinearGradient(0, cy - ry * 0.1, 0, cy + ry * 1.05);
  rimShadow.addColorStop(0, 'rgba(24, 18, 20, 0.52)');
  rimShadow.addColorStop(1, 'rgba(24, 18, 20, 0)');
  ctx.fillStyle = rimShadow;
  ctx.fillRect(cx - rx, cy - ry * 0.1, rx * 2, ry * 1.2);
  ctx.fillStyle = 'rgba(255, 196, 130, 0.16)';
  ctx.beginPath();
  ctx.moveTo(cx - rx, cy);
  ctx.lineTo(cx - rx * 0.25, cy);
  ctx.lineTo(tipX, tipY);
  ctx.closePath();
  ctx.fill();
  // Weather cracks running down the cone, and two hanging rock spurs that
  // break the clean cone silhouette at seeded spots.
  ctx.strokeStyle = 'rgba(32, 22, 22, 0.5)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const startX = cx + (seeded(isle.x + i * 53) - 0.5) * rx * 1.5;
    const startY = cy + ry * (0.3 + seeded(isle.y + i * 59) * 0.5);
    ctx.lineWidth = Math.max(1, 2.6 * view.scale);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(startX + (tipX - startX) * 0.3 + (seeded(i * 61 + isle.x) - 0.5) * rx * 0.12,
      startY + (tipY - startY) * 0.38);
    ctx.lineTo(startX + (tipX - startX) * 0.55 + (seeded(i * 67 + isle.y) - 0.5) * rx * 0.1,
      startY + (tipY - startY) * 0.72);
    ctx.stroke();
  }
  for (let i = 0; i < 2; i++) {
    const spurX = cx + (seeded(isle.x * 13 + i * 71) - 0.5) * rx * 1.25;
    const spurY = cy + ry * (1.15 + seeded(isle.y * 13 + i * 73) * 0.9);
    const spurW = rx * (0.10 + seeded(i * 79 + isle.r) * 0.08);
    const spurL = ry * (0.85 + seeded(i * 83 + isle.r) * 0.7);
    ctx.fillStyle = 'rgba(46, 34, 32, 0.55)';
    ctx.beginPath();
    ctx.moveTo(spurX - spurW, spurY);
    ctx.lineTo(spurX + spurW, spurY);
    ctx.lineTo(spurX + (seeded(i * 89) - 0.5) * spurW, spurY + spurL);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 205, 150, 0.20)';
    ctx.beginPath();
    ctx.moveTo(spurX - spurW, spurY);
    ctx.lineTo(spurX, spurY);
    ctx.lineTo(spurX + (seeded(i * 89) - 0.5) * spurW, spurY + spurL);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Cliff rim, then the terrain disc with a lit gradient toward the sun.
  ctx.fillStyle = colours.rim;
  islandDiscPath(ctx, isle, cx, cy + Math.max(2, 11 * view.scale), rx, ry);
  ctx.fill();
  const terrain = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.4, rx * 0.1, cx, cy, rx);
  terrain.addColorStop(0, colours.lit);
  terrain.addColorStop(0.65, colours.top);
  terrain.addColorStop(1, colours.rim);
  ctx.fillStyle = terrain;
  islandDiscPath(ctx, isle, cx, cy, rx, ry);
  ctx.fill();

  ctx.save();
  islandDiscPath(ctx, isle, cx, cy, rx, ry);
  ctx.clip();
  // Two-tone mottling per zone: worn earth and lush growth in uneven drifts,
  // strong enough to read at screenshot distance — no flat board-game colour.
  const mottleTones = [colours.patch, colours.lit, colours.rim];
  for (let i = 0; i < 34; i++) {
    const px = cx + (seeded(isle.x + i * 19) - 0.5) * rx * 1.8;
    const py = cy + (seeded(isle.y + i * 23) - 0.5) * ry * 1.75;
    ctx.fillStyle = mottleTones[i % mottleTones.length];
    ctx.globalAlpha = i % 3 === 2 ? 0.34 : 0.52;
    ctx.beginPath();
    ctx.ellipse(px, py,
      rx * (0.10 + seeded(i * 7 + isle.r) * 0.22),
      ry * (0.22 + seeded(i * 11 + isle.r) * 0.30),
      seeded(i * 3) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Zone texture, drawn in the ground plane: grass strokes on meadow and
  // harbour turf, needle-dark drifts under pines, wind ripples on sand,
  // cracked slabs on rock, worn cobbles around the harbour heart.
  ctx.lineCap = 'round';
  if (isle.zone === 'meadow' || isle.zone === 'harbor' || isle.zone === 'pine') {
    ctx.strokeStyle = isle.zone === 'pine' ? 'rgba(34, 66, 42, 0.65)' : 'rgba(66, 104, 44, 0.6)';
    ctx.lineWidth = Math.max(1, 2.4 * view.scale);
    for (let i = 0; i < 46; i++) {
      const px = cx + (seeded(isle.x * 3 + i * 43) - 0.5) * rx * 1.82;
      const py = cy + (seeded(isle.y * 3 + i * 47) - 0.5) * ry * 1.78;
      const h = (7 + seeded(i * 7 + isle.r) * 8) * view.scale;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + 2 * view.scale, py - h * 0.6, px + 4.5 * view.scale, py - h);
      ctx.moveTo(px + 5 * view.scale, py);
      ctx.quadraticCurveTo(px + 4 * view.scale, py - h * 0.55, px + 1 * view.scale, py - h * 0.85);
      ctx.stroke();
    }
  }
  if (isle.zone === 'sand') {
    ctx.strokeStyle = 'rgba(168, 128, 74, 0.55)';
    ctx.lineWidth = Math.max(1, 2.6 * view.scale);
    for (let i = 0; i < 16; i++) {
      const py = cy + (seeded(isle.y * 3 + i * 47) - 0.5) * ry * 1.7;
      const px = cx + (seeded(isle.x * 3 + i * 43) - 0.5) * rx * 1.3;
      const w = rx * (0.22 + seeded(i * 7 + isle.r) * 0.3);
      ctx.beginPath();
      ctx.moveTo(px - w / 2, py);
      ctx.quadraticCurveTo(px, py - ry * 0.16, px + w / 2, py);
      ctx.stroke();
    }
  }
  if (isle.zone === 'rock' || isle.zone === 'pine') {
    ctx.strokeStyle = 'rgba(64, 56, 46, 0.5)';
    ctx.lineWidth = Math.max(1, 2.2 * view.scale);
    for (let i = 0; i < 12; i++) {
      const px = cx + (seeded(isle.x * 3 + i * 43) - 0.5) * rx * 1.7;
      const py = cy + (seeded(isle.y * 3 + i * 47) - 0.5) * ry * 1.65;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (seeded(i * 11) - 0.5) * rx * 0.24, py + ry * 0.14);
      ctx.lineTo(px + (seeded(i * 13) - 0.5) * rx * 0.34, py + ry * 0.3);
      ctx.stroke();
    }
  }
  if (isle.zone === 'harbor') {
    // Cobble plaza worn smooth around the crane and chart office.
    for (let i = 0; i < 30; i++) {
      const px = cx + (seeded(isle.x * 4 + i * 53) - 0.5) * rx * 0.95;
      const py = cy + (seeded(isle.y * 4 + i * 59) - 0.5) * ry * 1.05;
      ctx.fillStyle = i % 2 ? 'rgba(150, 138, 116, 0.5)' : 'rgba(196, 182, 150, 0.5)';
      ctx.beginPath();
      ctx.ellipse(px, py, Math.max(1.4, 9 * view.scale), Math.max(0.9, 3.6 * view.scale), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Fine speckle: stones, dry tufts and worn spots at reading distance.
  for (let i = 0; i < 56; i++) {
    const px = cx + (seeded(isle.x * 2 + i * 37) - 0.5) * rx * 1.85;
    const py = cy + (seeded(isle.y * 2 + i * 41) - 0.5) * ry * 1.8;
    ctx.fillStyle = i % 2 ? 'rgba(70, 54, 36, 0.42)' : 'rgba(255, 240, 200, 0.4)';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(px, py, Math.max(1, (3.5 + seeded(i * 13) * 7) * view.scale),
      Math.max(0.8, 2.6 * view.scale), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Path ribbons: from the dock rim, every bridge landing, the signpost and
  // the resident's doorstep to the landmark, and on to the anchor pylon —
  // the routes people actually walk, worn pale with a dark trodden edge.
  const lm = landmarkPoint(isle);
  const lmView = projectPoint(state, lm.x, lm.y);
  const pathStarts = [{ x: isle.x + isle.r * 0.18, y: isle.y + isle.r * 0.92 }];
  for (const bridge of BRIDGES) {
    const ends = bridgeEnds(bridge);
    if (bridge.a === isle.id) pathStarts.push({ x: ends.ax, y: ends.ay });
    if (bridge.b === isle.id) pathStarts.push({ x: ends.bx, y: ends.by });
  }
  for (const sign of SIGNPOSTS) if (sign.isle === isle.id) pathStarts.push(signpostPoint(sign));
  for (const npc of NPCS) if (npc.isle === isle.id) pathStarts.push(npcPoint(npc));
  const drawPathRibbon = (from, to, widthScale) => {
    const fromView = projectPoint(state, from.x, from.y);
    const toView = projectPoint(state, to.x, to.y);
    if (!fromView || !toView) return;
    const bendX = (fromView.x + toView.x) / 2 + (seeded(from.x + to.x) - 0.5) * rx * 0.3;
    const bendY = (fromView.y + toView.y) / 2 + ry * 0.12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(88, 64, 38, 0.72)';
    ctx.lineWidth = Math.max(3, 40 * view.scale * widthScale);
    ctx.beginPath();
    ctx.moveTo(fromView.x, fromView.y);
    ctx.quadraticCurveTo(bendX, bendY, toView.x, toView.y + 5 * view.scale);
    ctx.stroke();
    ctx.strokeStyle = isle.zone === 'sand' ? 'rgba(198, 154, 96, 0.97)' : 'rgba(232, 208, 158, 0.97)';
    ctx.lineWidth = Math.max(2.4, 31 * view.scale * widthScale);
    ctx.beginPath();
    ctx.moveTo(fromView.x, fromView.y);
    ctx.quadraticCurveTo(bendX, bendY, toView.x, toView.y + 5 * view.scale);
    ctx.stroke();
    // Stepping stones worn into the ribbon.
    ctx.fillStyle = 'rgba(120, 104, 84, 0.8)';
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const sx = (1 - t) * (1 - t) * fromView.x + 2 * (1 - t) * t * bendX + t * t * toView.x;
      const sy = (1 - t) * (1 - t) * fromView.y + 2 * (1 - t) * t * bendY + t * t * toView.y;
      ctx.beginPath();
      ctx.ellipse(sx, sy, Math.max(1.2, 6.5 * view.scale), Math.max(0.8, 2.6 * view.scale), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  if (lmView) {
    for (const start of pathStarts) drawPathRibbon(start, lm, 1);
    if (isle.anchor) drawPathRibbon(lm, anchorPoint(isle), 0.72);
    ctx.fillStyle = 'rgba(226, 205, 160, 0.92)';
    ctx.beginPath();
    ctx.ellipse(lmView.x, lmView.y + 4 * view.scale, 52 * view.scale, 15 * view.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Rim clumps: grass tufts and weathered rocks gripping the island edge,
  // breaking the silhouette where turf meets sky.
  const rimRing = islandRimVertices(isle, cx, cy, rx, ry);
  rimRing.forEach((vertex, i) => {
    if (view.scale < 0.09) return;
    const roll = seeded(isle.x + i * 43);
    const s = view.scale * (0.8 + roll * 0.7);
    if (roll < 0.55) {
      ctx.strokeStyle = isle.zone === 'sand' ? 'rgba(150, 122, 66, 0.95)' : 'rgba(62, 102, 52, 0.95)';
      ctx.lineWidth = Math.max(1, 2.6 * s);
      ctx.lineCap = 'round';
      for (let blade = -2; blade <= 2; blade++) {
        ctx.beginPath();
        ctx.moveTo(vertex.x + blade * 4 * s, vertex.y + 2 * s);
        ctx.quadraticCurveTo(
          vertex.x + blade * 6 * s, vertex.y - 10 * s,
          vertex.x + (blade * 8 + 3) * s, vertex.y - (15 + roll * 9) * s);
        ctx.stroke();
      }
    } else if (roll < 0.85) {
      ctx.fillStyle = '#7d7466';
      ctx.beginPath();
      ctx.moveTo(vertex.x - 13 * s, vertex.y + 3 * s);
      ctx.lineTo(vertex.x - 6 * s, vertex.y - 13 * s);
      ctx.lineTo(vertex.x + 5 * s, vertex.y - 17 * s);
      ctx.lineTo(vertex.x + 13 * s, vertex.y - 5 * s);
      ctx.lineTo(vertex.x + 10 * s, vertex.y + 3 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9a8f7a';
      ctx.beginPath();
      ctx.moveTo(vertex.x - 6 * s, vertex.y - 13 * s);
      ctx.lineTo(vertex.x + 5 * s, vertex.y - 17 * s);
      ctx.lineTo(vertex.x + 6 * s, vertex.y - 4 * s);
      ctx.lineTo(vertex.x - 4 * s, vertex.y - 3 * s);
      ctx.closePath();
      ctx.fill();
    }
  });

  if (isle.zone === 'harbor') drawHarborDock(ctx, state, isle);
  if (view.haze > 0.04) {
    ctx.fillStyle = sky.haze + (view.haze * 0.72).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.9, rx * 1.02, ry * 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Cedar plank dock reaching south from Port Saffra, where the skiff moors.
function drawHarborDock(ctx, state, isle) {
  const corners = [
    [isle.x + 26, isle.y + isle.r * 0.55], [isle.x + 118, isle.y + isle.r * 0.55],
    [isle.x + 132, isle.y + isle.r * 1.04], [isle.x + 12, isle.y + isle.r * 1.04],
  ].map(([x, y]) => projectPoint(state, x, y));
  if (corners.some((c) => !c)) return;
  ctx.fillStyle = '#8a6748';
  ctx.beginPath();
  corners.forEach((c, i) => i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 48, 30, 0.65)';
  ctx.lineWidth = 1.6;
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    ctx.beginPath();
    ctx.moveTo(lerp(corners[0].x, corners[3].x, t), lerp(corners[0].y, corners[3].y, t));
    ctx.lineTo(lerp(corners[1].x, corners[2].x, t), lerp(corners[1].y, corners[2].y, t));
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4e34';
  for (const [px, py] of [[isle.x + 16, isle.y + isle.r * 1.02], [isle.x + 128, isle.y + isle.r * 1.02]]) {
    const post = projectPoint(state, px, py);
    if (post) ctx.fillRect(post.x - 3 * post.scale, post.y - 34 * post.scale, 6 * post.scale, 40 * post.scale);
  }
}

function drawBridge(ctx, state, bridge, sky) {
  const ends = bridgeEnds(bridge);
  const steps = 14;
  const deck = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = lerp(ends.ax, ends.bx, t);
    const y = lerp(ends.ay, ends.by, t);
    const sag = Math.sin(t * Math.PI) * 26;
    deck.push(projectPoint(state, x, y, -sag));
  }
  if (deck.some((p) => !p)) return;
  if (deck.every((p) => p.x < -160 || p.x > VIEW.width + 160)) return;

  // Deck shadow drifting on the clouds below.
  ctx.strokeStyle = 'rgba(58, 48, 84, 0.22)';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, 17 * deck[7].scale);
  ctx.beginPath();
  deck.forEach((p, i) => i === 0 ? ctx.moveTo(p.x + 14, p.y + 66 * p.scale) : ctx.lineTo(p.x + 14, p.y + 66 * p.scale));
  ctx.stroke();

  // Plank deck.
  ctx.strokeStyle = '#9c764f';
  ctx.lineWidth = Math.max(2.5, 30 * deck[7].scale);
  ctx.beginPath();
  deck.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(84, 58, 36, 0.55)';
  ctx.lineWidth = Math.max(1, 2 * deck[7].scale);
  for (let i = 1; i < steps; i++) {
    const p = deck[i];
    ctx.beginPath();
    ctx.moveTo(p.x - 15 * p.scale, p.y);
    ctx.lineTo(p.x + 15 * p.scale, p.y);
    ctx.stroke();
  }
  // Rope rails on posts, both sides.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = 'rgba(66, 48, 34, 0.9)';
    ctx.lineWidth = Math.max(1.2, 3 * deck[7].scale);
    ctx.beginPath();
    deck.forEach((p, i) => {
      const railY = p.y - 30 * p.scale + Math.sin(i / steps * Math.PI * 6) * 2.4 * p.scale;
      const railX = p.x + side * 16 * p.scale;
      i === 0 ? ctx.moveTo(railX, railY) : ctx.lineTo(railX, railY);
    });
    ctx.stroke();
    ctx.fillStyle = '#6b4e34';
    for (let i = 0; i <= steps; i += 2) {
      const p = deck[i];
      ctx.fillRect(p.x + side * 16 * p.scale - 2 * p.scale, p.y - 32 * p.scale, 4 * p.scale, 34 * p.scale);
    }
  }
  if (deck[7].haze > 0.05) {
    ctx.fillStyle = sky.haze + (deck[7].haze * 0.4).toFixed(3) + ')';
    ctx.fillRect(Math.min(deck[0].x, deck[steps].x) - 30, Math.min(deck[0].y, deck[steps].y) - 46,
      Math.abs(deck[steps].x - deck[0].x) + 60, Math.abs(deck[steps].y - deck[0].y) + 80);
  }
}

// ---- Standing objects, depth-sorted together --------------------------------

function collectObjects(state) {
  const objects = [];
  const add = (x, y, draw) => {
    const view = projectPoint(state, x, y);
    // Near-plane clip: anything closer to the camera than ~100 units (well
    // behind the hero) would loom giant at the frame edge, so it is culled.
    if (!view || view.f < 100 || view.f > 3200) return;
    if (view.x < -340 || view.x > VIEW.width + 340) return;
    objects.push({ f: view.f, draw: (ctx) => draw(ctx, view) });
  };

  // Decor only where it can be read: beyond ~950 units it is clutter on a
  // silhouette, and culling it keeps one or two landmarks legible per frame.
  for (const decor of state.decor) {
    const view = projectPoint(state, decor.x, decor.y);
    if (!view || view.f < 100 || view.f > 760) continue;
    if (view.x < -340 || view.x > VIEW.width + 340) continue;
    objects.push({ f: view.f, draw: (ctx) => drawDecor(ctx, state, decor, view) });
  }
  for (const isle of ISLES) {
    const lm = landmarkPoint(isle);
    add(lm.x, lm.y, (ctx, view) => {
      // Far landmarks fade into the haze with their isle — except the
      // current anchor target, which stays readable as the destination.
      const isTarget = currentObjective(state).isleId === isle.id;
      const fade = isTarget ? clamp(1.3 - view.f / 1600, 0.72, 1)
        : clamp(1.32 - view.f / 820, 0.16, 1);
      ctx.globalAlpha = fade;
      drawLandmark(ctx, state, isle, view);
      ctx.globalAlpha = 1;
    });
    if (isle.anchor) {
      const point = anchorPoint(isle);
      add(point.x, point.y, (ctx, view) => drawAnchorPylon(ctx, state, isle, view));
    }
  }
  for (const fragment of FRAGMENTS) {
    if (!fragment.taken) add(fragment.x, fragment.y, (ctx, view) => drawFragment(ctx, state, fragment, view));
  }
  for (const sign of SIGNPOSTS) {
    const point = signpostPoint(sign);
    // Slight draw priority: carved boards stay readable instead of being
    // sliced by a palm frond or tree that happens to stand just in front.
    const view = projectPoint(state, point.x, point.y);
    if (!view || view.f < 100 || view.f > 900) continue;
    if (view.x < -340 || view.x > VIEW.width + 340) continue;
    objects.push({ f: view.f - 70, draw: (ctx) => drawSignpost(ctx, view, sign) });
  }
  for (const npc of NPCS) {
    const point = npcPoint(npc);
    add(point.x, point.y, (ctx, view) => drawNpc(ctx, state, npc, view));
  }
  if (!state.riding) {
    add(state.skiff.x, state.skiff.y, (ctx, view) => drawSkiff(ctx, state, view, false));
    add(state.hero.x, state.hero.y, (ctx, view) => drawHero(ctx, state, view));
  } else {
    add(state.skiff.x, state.skiff.y, (ctx, view) => drawSkiff(ctx, state, view, true));
  }
  return objects;
}

function groundShadow(ctx, view, width) {
  ctx.fillStyle = 'rgba(40, 34, 52, 0.30)';
  ctx.beginPath();
  ctx.ellipse(view.x + width * 0.16, view.y + 3 * view.scale, width, width * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawDecor(ctx, state, decor, view) {
  const s = view.scale * decor.size;
  if (s < 0.035) return;
  ctx.globalAlpha = clamp(1 - view.haze * 0.45, 0.55, 1);
  const x = view.x, y = view.y;
  if (decor.kind === 'pine') {
    groundShadow(ctx, view, 20 * s);
    ctx.fillStyle = '#5d4230';
    ctx.fillRect(x - 3 * s, y - 26 * s, 6 * s, 26 * s);
    const greens = ['#2f5d3e', '#386b47', '#43804f'];
    for (let i = 0; i < 3; i++) {
      const w = (44 - i * 10) * s, top = y - (96 - i * 26) * s;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y - (22 + i * 24) * s);
      ctx.lineTo(x, top);
      ctx.lineTo(x + w / 2, y - (22 + i * 24) * s);
      ctx.closePath();
      ctx.fill();
    }
  } else if (decor.kind === 'tree') {
    groundShadow(ctx, view, 24 * s);
    ctx.strokeStyle = '#6b4a32';
    ctx.lineWidth = 7 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 4 * s, y - 30 * s, x - 2 * s, y - 48 * s);
    ctx.stroke();
    const blobs = [[0, -72, 34], [-24, -56, 24], [24, -58, 25], [2, -92, 24]];
    blobs.forEach(([bx, by, br], i) => {
      ctx.fillStyle = i % 2 ? '#5d9247' : '#6ea653';
      ctx.beginPath();
      ctx.arc(x + bx * s, y + by * s, br * s, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(255, 205, 140, 0.35)';
    ctx.beginPath();
    ctx.arc(x - 12 * s, y - 84 * s, 16 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (decor.kind === 'palm') {
    groundShadow(ctx, view, 20 * s);
    ctx.strokeStyle = '#8a6a48';
    ctx.lineWidth = 6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 16 * s, y - 44 * s, x + 30 * s, y - 78 * s);
    ctx.stroke();
    ctx.strokeStyle = '#4e8a52';
    ctx.lineWidth = 4.5 * s;
    for (let i = 0; i < 6; i++) {
      const angle = -Math.PI * (0.08 + i * 0.17);
      ctx.beginPath();
      ctx.moveTo(x + 30 * s, y - 78 * s);
      ctx.quadraticCurveTo(
        x + (30 + Math.cos(angle) * 30) * s, y + (-78 + Math.sin(angle) * 22 - 8) * s,
        x + (30 + Math.cos(angle) * 52) * s, y + (-78 + Math.sin(angle) * 30 + 14) * s);
      ctx.stroke();
    }
  } else if (decor.kind === 'rock') {
    groundShadow(ctx, view, 22 * s);
    ctx.fillStyle = '#7d7668';
    ctx.beginPath();
    ctx.moveTo(x - 26 * s, y);
    ctx.lineTo(x - 14 * s, y - 30 * s);
    ctx.lineTo(x + 6 * s, y - 42 * s);
    ctx.lineTo(x + 26 * s, y - 16 * s);
    ctx.lineTo(x + 22 * s, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9a927f';
    ctx.beginPath();
    ctx.moveTo(x - 14 * s, y - 30 * s);
    ctx.lineTo(x + 6 * s, y - 42 * s);
    ctx.lineTo(x + 8 * s, y - 8 * s);
    ctx.lineTo(x - 10 * s, y - 6 * s);
    ctx.closePath();
    ctx.fill();
  } else if (decor.kind === 'house') {
    groundShadow(ctx, view, 40 * s);
    const wall = ['#e8d9bc', '#dfc9a8', '#e5cfb4'][decor.seed % 3];
    const roof = ['#b85c46', '#a34f3e', '#c06a4a'][decor.seed % 3];
    ctx.fillStyle = wall;
    ctx.fillRect(x - 38 * s, y - 52 * s, 76 * s, 52 * s);
    ctx.fillStyle = 'rgba(90, 60, 40, 0.25)';
    ctx.fillRect(x + 14 * s, y - 52 * s, 24 * s, 52 * s);
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(x - 46 * s, y - 50 * s);
    ctx.lineTo(x, y - 88 * s);
    ctx.lineTo(x + 46 * s, y - 50 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d4230';
    ctx.fillRect(x - 9 * s, y - 32 * s, 18 * s, 32 * s);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(x - 28 * s, y - 40 * s, 13 * s, 15 * s);
    ctx.fillRect(x + 17 * s, y - 40 * s, 13 * s, 15 * s);
    ctx.strokeStyle = '#5d4230';
    ctx.lineWidth = 2 * s;
    ctx.strokeRect(x - 28 * s, y - 40 * s, 13 * s, 15 * s);
    ctx.strokeRect(x + 17 * s, y - 40 * s, 13 * s, 15 * s);
  } else if (decor.kind === 'crate') {
    groundShadow(ctx, view, 20 * s);
    ctx.fillStyle = '#a07a50';
    ctx.fillRect(x - 18 * s, y - 30 * s, 36 * s, 30 * s);
    ctx.strokeStyle = '#6f5133';
    ctx.lineWidth = 3 * s;
    ctx.strokeRect(x - 18 * s, y - 30 * s, 36 * s, 30 * s);
    ctx.beginPath();
    ctx.moveTo(x - 18 * s, y - 30 * s);
    ctx.lineTo(x + 18 * s, y);
    ctx.moveTo(x + 18 * s, y - 30 * s);
    ctx.lineTo(x - 18 * s, y);
    ctx.stroke();
    ctx.fillStyle = '#b08a5c';
    ctx.fillRect(x - 12 * s, y - 52 * s, 26 * s, 22 * s);
    ctx.strokeRect(x - 12 * s, y - 52 * s, 26 * s, 22 * s);
  } else if (decor.kind === 'flowers') {
    const petals = ['#f2a541', '#e8836b', '#f6ead2', '#c96f9a'];
    for (let i = 0; i < 9; i++) {
      const px = x + (seeded(decor.seed + i) - 0.5) * 64 * s;
      const py = y + (seeded(decor.seed + i + 20) - 0.5) * 16 * s;
      ctx.fillStyle = petals[i % petals.length];
      ctx.beginPath();
      ctx.arc(px, py - 5 * s, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else { // tuft
    ctx.strokeStyle = 'rgba(70, 110, 58, 0.85)';
    ctx.lineWidth = Math.max(1, 2.4 * s);
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 5 * s, y);
      ctx.quadraticCurveTo(x + i * 7 * s, y - 12 * s, x + (i * 9 + 3) * s, y - 19 * s);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// ---- Landmarks: the tall silhouettes that pull the voyage forward -----------

function drawLandmark(ctx, state, isle, view) {
  const s = view.scale;
  const x = view.x, y = view.y;
  if (isle.landmark === 'crane') drawCrane(ctx, state, x, y, s);
  else if (isle.landmark === 'windmill') drawWindmill(ctx, state, x, y, s);
  else if (isle.landmark === 'spire') drawSpire(ctx, state, x, y, s, isle);
  else if (isle.landmark === 'waterfall') drawWaterfall(ctx, state, isle, view);
  else if (isle.landmark === 'observatory') drawObservatory(ctx, state, x, y, s);
  else if (isle.landmark === 'crown') drawCrown(ctx, state, x, y, s);
  else drawRouteArch(ctx, x, y, s);
}

function drawCrane(ctx, state, x, y, s) {
  groundShadow(ctx, { x, y, scale: s }, 64 * s);
  ctx.strokeStyle = '#6b4a30';
  ctx.lineCap = 'round';
  ctx.lineWidth = 11 * s;
  ctx.beginPath();
  ctx.moveTo(x - 44 * s, y);
  ctx.lineTo(x - 30 * s, y - 238 * s);
  ctx.moveTo(x + 40 * s, y);
  ctx.lineTo(x - 30 * s, y - 238 * s);
  ctx.stroke();
  ctx.lineWidth = 9 * s;
  ctx.beginPath();
  ctx.moveTo(x - 108 * s, y - 262 * s);
  ctx.lineTo(x + 128 * s, y - 300 * s);
  ctx.stroke();
  ctx.lineWidth = 4 * s;
  ctx.strokeStyle = 'rgba(60, 44, 30, 0.85)';
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, y - 238 * s);
  ctx.lineTo(x + 118 * s, y - 298 * s);
  ctx.moveTo(x - 30 * s, y - 238 * s);
  ctx.lineTo(x - 100 * s, y - 264 * s);
  ctx.stroke();
  // Hanging crate, swaying gently over the dock.
  const sway = Math.sin(state.time * 0.7) * 9 * s;
  ctx.beginPath();
  ctx.moveTo(x + 96 * s, y - 296 * s);
  ctx.lineTo(x + 96 * s + sway, y - 168 * s);
  ctx.stroke();
  ctx.fillStyle = '#a07a50';
  ctx.fillRect(x + 68 * s + sway, y - 168 * s, 56 * s, 46 * s);
  ctx.strokeStyle = '#6f5133';
  ctx.lineWidth = 3.5 * s;
  ctx.strokeRect(x + 68 * s + sway, y - 168 * s, 56 * s, 46 * s);
  ctx.beginPath();
  ctx.moveTo(x + 68 * s + sway, y - 168 * s);
  ctx.lineTo(x + 124 * s + sway, y - 122 * s);
  ctx.moveTo(x + 124 * s + sway, y - 168 * s);
  ctx.lineTo(x + 68 * s + sway, y - 122 * s);
  ctx.stroke();
  // Counterweight and a striped harbour pennant.
  ctx.fillStyle = '#7d7668';
  ctx.fillRect(x - 128 * s, y - 238 * s, 34 * s, 30 * s);
  ctx.fillStyle = '#c96f4a';
  ctx.beginPath();
  ctx.moveTo(x + 128 * s, y - 300 * s);
  ctx.quadraticCurveTo(x + 158 * s, y - 306 * s + Math.sin(state.time * 3) * 3 * s, x + 182 * s, y - 292 * s);
  ctx.quadraticCurveTo(x + 156 * s, y - 286 * s, x + 128 * s, y - 284 * s);
  ctx.closePath();
  ctx.fill();
}

function drawWindmill(ctx, state, x, y, s) {
  groundShadow(ctx, { x, y, scale: s }, 52 * s);
  ctx.fillStyle = '#e9dcbe';
  ctx.beginPath();
  ctx.moveTo(x - 42 * s, y);
  ctx.lineTo(x - 27 * s, y - 196 * s);
  ctx.lineTo(x + 27 * s, y - 196 * s);
  ctx.lineTo(x + 42 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(120, 84, 50, 0.22)';
  ctx.beginPath();
  ctx.moveTo(x + 8 * s, y);
  ctx.lineTo(x + 10 * s, y - 196 * s);
  ctx.lineTo(x + 27 * s, y - 196 * s);
  ctx.lineTo(x + 42 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a34f3e';
  ctx.beginPath();
  ctx.moveTo(x - 36 * s, y - 194 * s);
  ctx.lineTo(x, y - 244 * s);
  ctx.lineTo(x + 36 * s, y - 194 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5d4230';
  ctx.fillRect(x - 11 * s, y - 44 * s, 22 * s, 44 * s);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(x - 8 * s, y - 150 * s, 16 * s, 20 * s);
  ctx.fillRect(x - 8 * s, y - 104 * s, 16 * s, 20 * s);
  // Four lattice sails turning in the meadow wind.
  const hubX = x, hubY = y - 208 * s;
  const angle = state.time * 0.55;
  for (let i = 0; i < 4; i++) {
    const a = angle + i * Math.PI / 2;
    const tipX = hubX + Math.cos(a) * 118 * s;
    const tipY = hubY + Math.sin(a) * 118 * s;
    const sideX = Math.cos(a + Math.PI / 2) * 21 * s;
    const sideY = Math.sin(a + Math.PI / 2) * 21 * s;
    ctx.fillStyle = 'rgba(246, 234, 210, 0.92)';
    ctx.beginPath();
    ctx.moveTo(hubX + Math.cos(a) * 18 * s, hubY + Math.sin(a) * 18 * s);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX + sideX, tipY + sideY);
    ctx.lineTo(hubX + Math.cos(a) * 18 * s + sideX, hubY + Math.sin(a) * 18 * s + sideY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b4a30';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.moveTo(hubX, hubY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4a30';
  ctx.beginPath();
  ctx.arc(hubX, hubY, 9 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawSpire(ctx, state, x, y, s, isle) {
  groundShadow(ctx, { x, y, scale: s }, 58 * s);
  const body = ctx.createLinearGradient(x - 52 * s, y, x + 52 * s, y);
  body.addColorStop(0, '#cfc3ab');
  body.addColorStop(0.55, '#a89a80');
  body.addColorStop(1, '#77694f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x - 54 * s, y);
  ctx.quadraticCurveTo(x - 34 * s, y - 210 * s, x - 24 * s, y - 356 * s);
  ctx.lineTo(x + 24 * s, y - 356 * s);
  ctx.quadraticCurveTo(x + 34 * s, y - 210 * s, x + 54 * s, y);
  ctx.closePath();
  ctx.fill();
  // Buttresses and stone bands.
  ctx.fillStyle = 'rgba(90, 76, 56, 0.55)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * 62 * s, y);
    ctx.lineTo(x + side * 30 * s, y - 150 * s);
    ctx.lineTo(x + side * 40 * s, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90, 76, 56, 0.4)';
  ctx.lineWidth = 3 * s;
  for (let i = 1; i <= 4; i++) {
    const bandY = y - i * 76 * s;
    ctx.beginPath();
    ctx.moveTo(x - (52 - i * 5) * s, bandY);
    ctx.quadraticCurveTo(x, bandY + 9 * s, x + (52 - i * 5) * s, bandY);
    ctx.stroke();
  }
  // Lit arched windows climbing the tower.
  for (let i = 0; i < 5; i++) {
    const wy = y - (70 + i * 58) * s;
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, wy);
    ctx.lineTo(x - 8 * s, wy - 20 * s);
    ctx.quadraticCurveTo(x, wy - 32 * s, x + 8 * s, wy - 20 * s);
    ctx.lineTo(x + 8 * s, wy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#4a4e7a';
  ctx.beginPath();
  ctx.moveTo(x - 34 * s, y - 352 * s);
  ctx.quadraticCurveTo(x, y - 452 * s, x + 34 * s, y - 352 * s);
  ctx.closePath();
  ctx.fill();
  // Beacon crystal: amber while drifting, teal once anchored.
  const anchored = state.quest.anchored[isle.id];
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 2.6);
  ctx.fillStyle = anchored ? '#7fe3d0' : '#ffd27a';
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.arc(x, y - 452 * s, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.28 * pulse;
  ctx.beginPath();
  ctx.arc(x, y - 452 * s, 26 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawWaterfall(ctx, state, isle, view) {
  const s = view.scale, x = view.x, y = view.y;
  groundShadow(ctx, view, 70 * s);
  // The cliff the river pours from.
  const cliff = ctx.createLinearGradient(x - 96 * s, y, x + 96 * s, y);
  cliff.addColorStop(0, '#8d7a62');
  cliff.addColorStop(1, '#5d4c3e');
  ctx.fillStyle = cliff;
  ctx.beginPath();
  ctx.moveTo(x - 104 * s, y + 8 * s);
  ctx.lineTo(x - 72 * s, y - 150 * s);
  ctx.quadraticCurveTo(x, y - 196 * s, x + 72 * s, y - 150 * s);
  ctx.lineTo(x + 104 * s, y + 8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7aa653';
  ctx.beginPath();
  ctx.ellipse(x, y - 168 * s, 78 * s, 22 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pool on the summit, then the falls themselves, animated strands.
  ctx.fillStyle = '#9fd8d2';
  ctx.beginPath();
  ctx.ellipse(x, y - 172 * s, 46 * s, 13 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  const fallTop = y - 164 * s;
  const fallBottom = y + 208 * s;
  const fall = ctx.createLinearGradient(0, fallTop, 0, fallBottom);
  fall.addColorStop(0, 'rgba(214, 244, 240, 0.95)');
  fall.addColorStop(0.7, 'rgba(150, 216, 214, 0.75)');
  fall.addColorStop(1, 'rgba(150, 216, 214, 0.05)');
  ctx.fillStyle = fall;
  ctx.beginPath();
  ctx.moveTo(x - 30 * s, fallTop);
  ctx.quadraticCurveTo(x - 36 * s, (fallTop + fallBottom) / 2, x - 44 * s, fallBottom);
  ctx.lineTo(x + 44 * s, fallBottom);
  ctx.quadraticCurveTo(x + 36 * s, (fallTop + fallBottom) / 2, x + 30 * s, fallTop);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = Math.max(1, 3 * s);
  ctx.setLineDash([16 * s, 22 * s]);
  ctx.lineDashOffset = -state.time * 190 * s;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 13 * s, fallTop + 6 * s);
    ctx.quadraticCurveTo(x + i * 15 * s, (fallTop + fallBottom) / 2, x + i * 18 * s, fallBottom - 14 * s);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Mist where the river lands on the clouds, and a faint rainbow in the spray.
  ctx.fillStyle = 'rgba(255, 244, 226, 0.55)';
  for (let i = 0; i < 5; i++) {
    const mx = x + (seeded(i * 31) - 0.5) * 110 * s + Math.sin(state.time * 0.8 + i * 2) * 7 * s;
    ctx.beginPath();
    ctx.ellipse(mx, fallBottom - 6 * s, (30 + seeded(i * 17) * 26) * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.30;
  const rainbow = ['#e8836b', '#f2a541', '#f6e27a', '#7fc97f', '#6ba8d8'];
  rainbow.forEach((colour, i) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.arc(x + 66 * s, y + 30 * s, (86 - i * 6) * s, Math.PI * 1.05, Math.PI * 1.72);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

function drawObservatory(ctx, state, x, y, s) {
  groundShadow(ctx, { x, y, scale: s }, 66 * s);
  ctx.fillStyle = '#b8ab90';
  ctx.fillRect(x - 58 * s, y - 104 * s, 116 * s, 104 * s);
  ctx.fillStyle = 'rgba(90, 76, 56, 0.3)';
  ctx.fillRect(x + 22 * s, y - 104 * s, 36 * s, 104 * s);
  ctx.fillStyle = '#5d4230';
  ctx.fillRect(x - 12 * s, y - 48 * s, 24 * s, 48 * s);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(x - 42 * s, y - 82 * s, 17 * s, 22 * s);
  ctx.fillRect(x + 28 * s, y - 82 * s, 17 * s, 22 * s);
  // Copper-teal dome with its observing slit.
  const dome = ctx.createLinearGradient(x - 66 * s, y - 104 * s, x + 66 * s, y - 104 * s);
  dome.addColorStop(0, '#4fae9d');
  dome.addColorStop(0.6, '#2a7d72');
  dome.addColorStop(1, '#1d5a52');
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.arc(x, y - 104 * s, 66 * s, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#14213d';
  ctx.fillRect(x - 9 * s, y - 172 * s, 18 * s, 70 * s);
  // Telescope tube angled up through the slit, hunting the storm's edge.
  ctx.save();
  ctx.translate(x, y - 132 * s);
  ctx.rotate(-0.62 + Math.sin(state.time * 0.12) * 0.05);
  ctx.fillStyle = '#c9a86a';
  ctx.fillRect(-11 * s, -96 * s, 22 * s, 104 * s);
  ctx.fillStyle = '#8a6f3e';
  ctx.fillRect(-14 * s, -104 * s, 28 * s, 16 * s);
  ctx.restore();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.arc(x, y - 178 * s, 5 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrown(ctx, state, x, y, s) {
  groundShadow(ctx, { x, y, scale: s }, 84 * s);
  // Twin pillars and the great arch of Aurelia.
  for (const side of [-1, 1]) {
    const px = x + side * 78 * s;
    const pillar = ctx.createLinearGradient(px - 20 * s, y, px + 20 * s, y);
    pillar.addColorStop(0, '#ddd0b2');
    pillar.addColorStop(1, '#9a8a68');
    ctx.fillStyle = pillar;
    ctx.fillRect(px - 19 * s, y - 238 * s, 38 * s, 238 * s);
    ctx.fillStyle = '#b85c46';
    ctx.fillRect(px - 25 * s, y - 254 * s, 50 * s, 18 * s);
    ctx.fillRect(px - 25 * s, y - 22 * s, 50 * s, 22 * s);
    // Hanging banner in chart-keeper teal and amber.
    const wave = Math.sin(state.time * 1.8 + side) * 5 * s;
    ctx.fillStyle = '#1f6f66';
    ctx.beginPath();
    ctx.moveTo(px - 14 * s, y - 232 * s);
    ctx.lineTo(px + 14 * s, y - 232 * s);
    ctx.lineTo(px + 14 * s + wave, y - 142 * s);
    ctx.lineTo(px + wave, y - 122 * s);
    ctx.lineTo(px - 14 * s + wave, y - 142 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2a541';
    ctx.beginPath();
    ctx.arc(px + wave * 0.5, y - 196 * s, 8 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#cbbd9c';
  ctx.lineWidth = 22 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y - 238 * s, 78 * s, Math.PI, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 100, 66, 0.5)';
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.arc(x, y - 238 * s, 90 * s, Math.PI, 0);
  ctx.stroke();
  // The crown crystal, floating and turning above the arch.
  const bob = Math.sin(state.time * 1.1) * 8 * s;
  const cy = y - 356 * s + bob;
  const glow = ctx.createRadialGradient(x, cy, 2, x, cy, 74 * s);
  glow.addColorStop(0, 'rgba(255, 210, 122, 0.55)');
  glow.addColorStop(1, 'rgba(255, 210, 122, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 80 * s, cy - 80 * s, 160 * s, 160 * s);
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.moveTo(x, cy - 46 * s);
  ctx.lineTo(x + 26 * s, cy - 6 * s);
  ctx.lineTo(x, cy + 52 * s);
  ctx.lineTo(x - 26 * s, cy - 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.moveTo(x, cy - 46 * s);
  ctx.lineTo(x + 13 * s, cy - 6 * s);
  ctx.lineTo(x, cy + 52 * s);
  ctx.closePath();
  ctx.fill();
}

function drawRouteArch(ctx, x, y, s) {
  groundShadow(ctx, { x, y, scale: s }, 44 * s);
  ctx.fillStyle = '#8d8271';
  ctx.fillRect(x - 44 * s, y - 118 * s, 20 * s, 118 * s);
  ctx.fillRect(x + 24 * s, y - 104 * s, 20 * s, 104 * s);
  ctx.save();
  ctx.translate(x, y - 124 * s);
  ctx.rotate(-0.06);
  ctx.fillStyle = '#9a8f7a';
  ctx.fillRect(-58 * s, -14 * s, 116 * s, 24 * s);
  ctx.restore();
  ctx.fillStyle = 'rgba(60, 50, 40, 0.35)';
  ctx.fillRect(x - 44 * s, y - 118 * s, 7 * s, 118 * s);
  ctx.fillRect(x + 37 * s, y - 104 * s, 7 * s, 104 * s);
}

// ---- People, vessel and small wonders ---------------------------------------

function drawAnchorPylon(ctx, state, isle, view) {
  const s = view.scale, x = view.x, y = view.y;
  const anchored = state.quest.anchored[isle.id];
  const isTarget = currentObjective(state).isleId === isle.id && state.quest.stage === 'anchor';
  groundShadow(ctx, view, 46 * s);
  // Stone ring.
  ctx.strokeStyle = '#8d8271';
  ctx.lineWidth = 7 * s;
  ctx.beginPath();
  ctx.ellipse(x, y, 46 * s, 15 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const angle = i / 5 * Math.PI * 2 + 0.4;
    const px = x + Math.cos(angle) * 46 * s;
    const py = y + Math.sin(angle) * 15 * s;
    ctx.fillStyle = i % 2 ? '#7d7466' : '#978c78';
    ctx.beginPath();
    ctx.moveTo(px - 8 * s, py);
    ctx.lineTo(px - 5 * s, py - (30 + (i % 3) * 7) * s);
    ctx.lineTo(px + 6 * s, py - (34 + (i % 3) * 7) * s);
    ctx.lineTo(px + 8 * s, py);
    ctx.closePath();
    ctx.fill();
  }
  // The anchor crystal, hovering over the ring.
  const bob = Math.sin(state.time * 1.6 + isle.x) * 6 * s;
  const cy = y - 74 * s + bob;
  const colour = anchored ? '#2a9d8f' : '#f2a541';
  const glow = ctx.createRadialGradient(x, cy, 2, x, cy, (isTarget ? 84 : 52) * s);
  glow.addColorStop(0, anchored ? 'rgba(127,227,208,0.55)' : 'rgba(255,210,122,0.60)');
  glow.addColorStop(1, 'rgba(255,210,122,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 90 * s, cy - 90 * s, 180 * s, 180 * s);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, cy - 34 * s);
  ctx.lineTo(x + 19 * s, cy - 4 * s);
  ctx.lineTo(x, cy + 38 * s);
  ctx.lineTo(x - 19 * s, cy - 4 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.moveTo(x, cy - 34 * s);
  ctx.lineTo(x + 9 * s, cy - 4 * s);
  ctx.lineTo(x, cy + 38 * s);
  ctx.closePath();
  ctx.fill();
  if (isTarget) {
    const ringPulse = 1 + Math.sin(state.time * 3.2) * 0.08;
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.85)';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.ellipse(x, y, 62 * s * ringPulse, 20 * s * ringPulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// Light beams over anchor isles: amber for the current target (visible across
// the chart, pulling you forward), teal once anchored, faint for the rest.
function drawAnchorBeams(ctx, state) {
  const objective = currentObjective(state);
  for (const isle of ISLES) {
    if (!isle.anchor) continue;
    const point = anchorPoint(isle);
    const view = projectPoint(state, point.x, point.y, 80);
    if (!view || view.f < -60) continue;
    const anchored = state.quest.anchored[isle.id];
    const isTarget = objective.isleId === isle.id && state.quest.stage === 'anchor';
    // Only the current target (and faintly, secured isles) beam: five beams
    // at once was skyline clutter, and the chart already shows the rest.
    if (!isTarget && !anchored) continue;
    const width = Math.max(3, (isTarget ? 21 : 13) * view.scale);
    const topY = Math.max(-30, view.y - 560 * view.scale - 120);
    const beam = ctx.createLinearGradient(0, topY, 0, view.y);
    const rgb = anchored ? '127, 227, 208' : '255, 196, 96';
    const strength = isTarget ? 0.42 + Math.sin(state.time * 2.4) * 0.10 : anchored ? 0.20 : 0.10;
    beam.addColorStop(0, `rgba(${rgb}, 0)`);
    beam.addColorStop(1, `rgba(${rgb}, ${strength.toFixed(3)})`);
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(view.x - width * 0.32, topY);
    ctx.lineTo(view.x + width * 0.32, topY);
    ctx.lineTo(view.x + width, view.y);
    ctx.lineTo(view.x - width, view.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFragment(ctx, state, fragment, view) {
  const s = view.scale;
  const bob = Math.sin(state.time * 2.2 + fragment.id * 1.7) * 7 * s;
  const x = view.x, y = view.y - 44 * s + bob;
  const glow = ctx.createRadialGradient(x, y, 1, x, y, 42 * s);
  glow.addColorStop(0, 'rgba(255, 233, 176, 0.75)');
  glow.addColorStop(1, 'rgba(255, 233, 176, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 46 * s, y - 46 * s, 92 * s, 92 * s);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(state.time * 1.8 + fragment.id) * 0.35);
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.moveTo(0, -19 * s);
  ctx.lineTo(12 * s, 0);
  ctx.lineTo(0, 19 * s);
  ctx.lineTo(-12 * s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2a541';
  ctx.beginPath();
  ctx.arc(0, 0, 4.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Short destination boards, carved large enough to read at hero distance.
const SIGN_LABELS = {
  saffra: ['TERNWICK →', '← SKIFF DOCK'],
  ternwick: ['LUMEN FALLS →', '← PORT SAFFRA'],
  vesper: ['SIROCCO →', '← OPEN CLOUD'],
  lumen: ['AURELIA ↑', '← BRINEWATCH'],
  brinewatch: ['AURELIA →', '← LUMEN FALLS'],
  aurelia: ['END OF CHART', '← BRINEWATCH'],
  mistral: ['GULLS ONLY', '← PORT SAFFRA'],
  sirocco: ['AURELIA ↖', '← VESPER'],
};

function drawSignpost(ctx, view, sign) {
  const s = view.scale, x = view.x, y = view.y;
  // Boards carry carved text only at reading distance. Farther away they are
  // plain weathered boards (carved grooves, no letters), and a signpost whose
  // boards would clip the frame edge fades out instead of showing cut text.
  const boardHalf = 65 * s;
  const edgeMargin = Math.min(x - boardHalf, VIEW.width - (x + boardHalf));
  const alpha = clamp(edgeMargin / 46, 0, 1) * clamp(1 - view.haze * 0.55, 0.45, 1);
  if (alpha <= 0.02) return;
  ctx.globalAlpha = alpha;
  groundShadow(ctx, view, 14 * s);
  ctx.fillStyle = '#6b4e34';
  ctx.fillRect(x - 3.5 * s, y - 78 * s, 7 * s, 78 * s);
  const labels = SIGN_LABELS[sign.isle] ?? ['', ''];
  const readable = s >= 0.60;
  const board = (topY, direction, label, colour) => {
    const half = 52 * s;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x - half, topY);
    ctx.lineTo(x + half, topY);
    ctx.lineTo(x + half + direction * 13 * s, topY + 10 * s);
    ctx.lineTo(x + half, topY + 20 * s);
    ctx.lineTo(x - half, topY + 20 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 48, 28, 0.7)';
    ctx.lineWidth = Math.max(1, 1.8 * s);
    ctx.stroke();
    if (readable) {
      // Fit the carved letters inside the board, whatever the distance.
      let fontSize = 12.5 * s;
      ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
      const width = ctx.measureText(label).width;
      const maxWidth = half * 2 - 14 * s;
      if (width > maxWidth) {
        fontSize *= maxWidth / width;
        ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
      }
      ctx.fillStyle = '#3a2817';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + direction * 3 * s, topY + 10.5 * s);
    } else if (s > 0.16) {
      // Carved grooves where letters would be: texture, not fake text.
      ctx.strokeStyle = 'rgba(58, 40, 23, 0.55)';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath();
      ctx.moveTo(x - half * 0.62, topY + 10 * s);
      ctx.lineTo(x + half * 0.62, topY + 10 * s);
      ctx.stroke();
    }
  };
  board(y - 80 * s, 1, labels[0], '#a87f52');
  board(y - 56 * s, -1, labels[1], '#96703f');
  ctx.globalAlpha = 1;
}

function drawNpc(ctx, state, npc, view) {
  // Same stature as the hero (she was drawn far smaller): a harbour master
  // stands eye to eye with the chart-keeper at the same distance.
  const s = view.scale * 1.42, x = view.x, y = view.y;
  const idle = Math.sin(state.time * 1.6 + npc.id.length * 2.2) * 2.2 * s;
  groundShadow(ctx, view, 22 * s);
  // Long coat.
  ctx.fillStyle = npc.coat;
  ctx.beginPath();
  ctx.moveTo(x - 15 * s, y - 76 * s + idle);
  ctx.quadraticCurveTo(x - 24 * s, y - 34 * s, x - 21 * s, y);
  ctx.lineTo(x + 21 * s, y);
  ctx.quadraticCurveTo(x + 24 * s, y - 34 * s, x + 15 * s, y - 76 * s + idle);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.moveTo(x + 4 * s, y - 76 * s + idle);
  ctx.quadraticCurveTo(x + 24 * s, y - 34 * s, x + 21 * s, y);
  ctx.lineTo(x + 6 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2a541';
  ctx.fillRect(x - 3 * s, y - 70 * s + idle, 6 * s, 26 * s);
  // Head and hat.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(x, y - 90 * s + idle, 13.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2c22';
  if (npc.hat === 'tricorn') {
    ctx.beginPath();
    ctx.ellipse(x, y - 100 * s + idle, 24 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - 102 * s + idle, 13 * s, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#f2a541';
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.ellipse(x, y - 100 * s + idle, 24 * s, 7 * s, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
  } else if (npc.hat === 'hood') {
    ctx.fillStyle = npc.coat;
    ctx.beginPath();
    ctx.arc(x, y - 92 * s + idle, 17 * s, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(x + 15 * s, y - 70 * s + idle, x + 8 * s, y - 68 * s + idle);
    ctx.lineTo(x - 8 * s, y - 68 * s + idle);
    ctx.quadraticCurveTo(x - 15 * s, y - 70 * s + idle, x - 17 * s, y - 92 * s + idle);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(x, y - 96 * s + idle, 14 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x - 14 * s, y - 98 * s + idle, 34 * s, 4.5 * s);
  }
  // A gentle wave when the hero is close.
  const heroNear = Math.hypot(state.hero.x - (npcPoint(npc).x), state.hero.y - (npcPoint(npc).y)) < 178;
  if (heroNear && !state.riding && state.mode === 'play') {
    const wave = Math.sin(state.time * 5) * 0.5;
    ctx.strokeStyle = npc.coat;
    ctx.lineWidth = 8 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 16 * s, y - 68 * s + idle);
    ctx.lineTo(x + (30 + wave * 8) * s, y - 96 * s + idle);
    ctx.stroke();
    drawNamePill(ctx, npc.name, x, y - 128 * s + idle, s);
  }
}

function drawNamePill(ctx, text, x, y, s) {
  ctx.font = `600 ${Math.max(11, 15 * s)}px system-ui, sans-serif`;
  const width = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(16, 27, 48, 0.78)';
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 13, width, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#f6ead2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

// The cartographer, drawn large in the foreground: teal cloak, amber scarf
// streaming in the sky-wind, chart tube across her back. Back three-quarter
// view; she leans into turns and her stride swings with real weight.
function drawHero(ctx, state, view) {
  const hero = state.hero;
  const s = view.scale * 1.0;
  const x = view.x, y = view.y;
  const stride = hero.moving ? Math.sin(hero.walkPhase) : 0;
  const bob = hero.moving ? Math.abs(Math.cos(hero.walkPhase)) * 5 * s : Math.sin(state.time * 1.8) * 1.6 * s;
  const lean = clamp(angleDelta(state.cam.heading, hero.heading), -1, 1);
  groundShadow(ctx, view, 34 * s);
  // Dark contact core right under the boots, so she stands ON the isle.
  ctx.fillStyle = 'rgba(34, 28, 46, 0.42)';
  ctx.beginPath();
  ctx.ellipse(x + 3 * s, y + 2 * s, 24 * s, 7.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs and boots.
  ctx.strokeStyle = '#37415e';
  ctx.lineWidth = 12 * s;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const swing = stride * side * 17 * s;
    ctx.beginPath();
    ctx.moveTo(x + side * 10 * s, y - 52 * s - bob);
    ctx.lineTo(x + side * 12 * s + swing * 0.4, y - 26 * s - bob * 0.4);
    ctx.lineTo(x + side * 13 * s + swing, y - Math.max(0, -stride * side) * 9 * s);
    ctx.stroke();
    ctx.fillStyle = '#4a3423';
    ctx.beginPath();
    ctx.ellipse(x + side * 13 * s + swing + 4 * s, y - Math.max(0, -stride * side) * 9 * s, 10 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cloak: the big readable silhouette, hem swaying against the stride.
  const sway = (hero.moving ? Math.sin(hero.walkPhase * 0.5) * 7 : Math.sin(state.time * 1.3) * 4) * s - lean * 12 * s;
  const cloak = ctx.createLinearGradient(x - 40 * s, y - 118 * s, x + 40 * s, y);
  cloak.addColorStop(0, '#2a7d72');
  cloak.addColorStop(0.55, '#1f6f66');
  cloak.addColorStop(1, '#174f4a');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x - 21 * s, y - 116 * s - bob);
  ctx.quadraticCurveTo(x - 44 * s, y - 74 * s - bob, x - 40 * s + sway, y - 30 * s);
  ctx.quadraticCurveTo(x - 18 * s + sway, y - 20 * s, x + sway, y - 29 * s);
  ctx.quadraticCurveTo(x + 18 * s + sway, y - 20 * s, x + 40 * s + sway, y - 30 * s);
  ctx.quadraticCurveTo(x + 44 * s, y - 74 * s - bob, x + 21 * s, y - 116 * s - bob);
  ctx.quadraticCurveTo(x, y - 126 * s - bob, x - 21 * s, y - 116 * s - bob);
  ctx.closePath();
  ctx.fill();
  // Amber cloak trim and a warm sunlit edge.
  ctx.strokeStyle = '#f2a541';
  ctx.lineWidth = 3.4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 40 * s + sway, y - 31 * s);
  ctx.quadraticCurveTo(x - 18 * s + sway, y - 21 * s, x + sway, y - 30 * s);
  ctx.quadraticCurveTo(x + 18 * s + sway, y - 21 * s, x + 40 * s + sway, y - 31 * s);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 205, 140, 0.65)';
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 22 * s, y - 114 * s - bob);
  ctx.quadraticCurveTo(x - 43 * s, y - 74 * s - bob, x - 39 * s + sway, y - 34 * s);
  ctx.stroke();
  // Woven belt with a brass buckle, cinching the cloak silhouette.
  ctx.strokeStyle = '#6b4a30';
  ctx.lineWidth = 7 * s;
  ctx.beginPath();
  ctx.moveTo(x - 27 * s, y - 74 * s - bob);
  ctx.quadraticCurveTo(x, y - 68 * s - bob, x + 27 * s, y - 74 * s - bob);
  ctx.stroke();
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(x - 5 * s, y - 76 * s - bob, 10 * s, 8 * s);

  // Chart tube slung diagonally across the back, satchel at the hip.
  ctx.save();
  ctx.translate(x + 2 * s, y - 88 * s - bob);
  ctx.rotate(0.72);
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath();
  ctx.roundRect(-9 * s, -40 * s, 18 * s, 80 * s, 8 * s);
  ctx.fill();
  ctx.fillStyle = '#8a6f3e';
  ctx.fillRect(-9 * s, -40 * s, 18 * s, 10 * s);
  ctx.fillRect(-9 * s, 30 * s, 18 * s, 10 * s);
  ctx.restore();
  ctx.fillStyle = '#8a5a3b';
  ctx.beginPath();
  ctx.roundRect(x - 38 * s, y - 66 * s - bob, 24 * s, 28 * s, 5 * s);
  ctx.fill();
  ctx.fillStyle = '#f2a541';
  ctx.fillRect(x - 38 * s, y - 66 * s - bob, 24 * s, 7 * s);

  // Arms swinging with the stride.
  ctx.strokeStyle = '#1f6f66';
  ctx.lineWidth = 11 * s;
  for (const side of [-1, 1]) {
    const swing = -stride * side * 13 * s;
    ctx.beginPath();
    ctx.moveTo(x + side * 22 * s, y - 108 * s - bob);
    ctx.quadraticCurveTo(x + side * 34 * s, y - 82 * s - bob, x + side * 30 * s + swing, y - 58 * s - bob * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath();
    ctx.arc(x + side * 30 * s + swing, y - 56 * s - bob * 0.5, 6.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head from behind: hair covers the back of the skull to the nape.
  const headY = y - 132 * s - bob;
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(x + lean * 5 * s, headY, 15.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a20';
  ctx.beginPath();
  ctx.arc(x + lean * 5 * s, headY - 2 * s, 16.5 * s, Math.PI * 0.86, Math.PI * 2.14);
  ctx.quadraticCurveTo(x + 15 * s + lean * 5 * s, headY + 13 * s, x + 6 * s + lean * 5 * s, headY + 15 * s);
  ctx.lineTo(x - 8 * s + lean * 5 * s, headY + 15 * s);
  ctx.quadraticCurveTo(x - 16 * s + lean * 5 * s, headY + 12 * s, x - 16.5 * s + lean * 5 * s, headY - 2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 205, 140, 0.5)';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.arc(x + lean * 5 * s, headY - 3 * s, 15 * s, Math.PI * 1.12, Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 11 * s + lean * 5 * s, headY - 17 * s, 8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2a541';
  ctx.lineWidth = 4.5 * s;
  ctx.beginPath();
  ctx.arc(x + lean * 5 * s, headY - 4 * s, 15.5 * s, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  // The amber scarf, streaming behind her in the sky-wind.
  const wind = hero.sprinting ? 1.35 : hero.moving ? 1.0 : 0.68;
  const flutter = Math.sin(state.time * 6.2) * 7 * s * wind;
  ctx.fillStyle = '#f2a541';
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, headY + 12 * s);
  ctx.quadraticCurveTo(x - 46 * s * wind, headY + 4 * s + flutter, x - 78 * s * wind, headY + 20 * s + flutter * 1.7);
  ctx.quadraticCurveTo(x - 44 * s * wind, headY + 22 * s + flutter, x - 10 * s, headY + 21 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d98a2e';
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, headY + 19 * s);
  ctx.quadraticCurveTo(x - 42 * s * wind, headY + 22 * s + flutter, x - 68 * s * wind, headY + 36 * s + flutter * 1.5);
  ctx.quadraticCurveTo(x - 38 * s * wind, headY + 33 * s + flutter, x - 10 * s, headY + 26 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f6b95c';
  ctx.beginPath();
  ctx.ellipse(x, headY + 15 * s, 17 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The sky-skiff: cedar hull, cream sail with the amber sun of the chart-keepers.
// Even larger than the hero when she rides at the tiller.
function drawSkiff(ctx, state, view, riding) {
  const skiff = state.skiff;
  const s = view.scale;
  const bob = Math.sin(state.time * 1.35 + 1.2) * 5 * s;
  const x = view.x, y = view.y + bob;
  const lean = clamp(angleDelta(state.cam.heading, skiff.heading), -1.2, 1.2);
  const speedWay = riding ? clamp(Math.abs(skiff.speed) / 430, 0, 1) : 0;

  // Cloud wake and hull shadow.
  ctx.fillStyle = 'rgba(58, 48, 84, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 18 * s, y + 26 * s, 118 * s, 26 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (speedWay > 0.12) {
    ctx.fillStyle = 'rgba(255, 241, 220, 0.5)';
    for (let i = 0; i < 6; i++) {
      const t = i / 6;
      ctx.beginPath();
      ctx.ellipse(x + lean * -30 * s, y + (30 + t * 90) * s, (34 + t * 88 * speedWay) * s, (9 + t * 15) * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Hull: a crescent of cedar planks with a raised prow.
  const hull = ctx.createLinearGradient(x - 120 * s, y, x + 120 * s, y);
  hull.addColorStop(0, '#a4713f');
  hull.addColorStop(0.5, '#8a5a34');
  hull.addColorStop(1, '#5f3d24');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(x - 128 * s, y - 44 * s);
  ctx.quadraticCurveTo(x - 96 * s, y + 22 * s, x - 30 * s, y + 30 * s);
  ctx.quadraticCurveTo(x + 62 * s, y + 34 * s, x + 112 * s, y - 18 * s);
  ctx.quadraticCurveTo(x + 128 * s, y - 52 * s, x + 118 * s, y - 74 * s);
  ctx.quadraticCurveTo(x + 60 * s, y - 40 * s, x - 20 * s, y - 38 * s);
  ctx.quadraticCurveTo(x - 92 * s, y - 38 * s, x - 128 * s, y - 44 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 34, 20, 0.55)';
  ctx.lineWidth = 2.6 * s;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x - 118 * s, y - (26 - i * 16) * s);
    ctx.quadraticCurveTo(x, y + (2 + i * 9) * s, x + 112 * s, y - (34 - i * 14) * s);
    ctx.stroke();
  }
  ctx.strokeStyle = '#f2a541';
  ctx.lineWidth = 4.5 * s;
  ctx.beginPath();
  ctx.moveTo(x - 128 * s, y - 44 * s);
  ctx.quadraticCurveTo(x - 20 * s, y - 34 * s, x + 118 * s, y - 72 * s);
  ctx.stroke();
  // Prow curl with a brass sun disc.
  ctx.strokeStyle = '#8a5a34';
  ctx.lineWidth = 9 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 116 * s, y - 70 * s);
  ctx.quadraticCurveTo(x + 138 * s, y - 102 * s, x + 122 * s, y - 122 * s);
  ctx.stroke();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.arc(x + 122 * s, y - 126 * s, 10 * s, 0, Math.PI * 2);
  ctx.fill();

  // Mast, boom and rigging.
  const mastX = x - 6 * s, mastTop = y - 318 * s;
  ctx.strokeStyle = '#6b4a30';
  ctx.lineWidth = 8 * s;
  ctx.beginPath();
  ctx.moveTo(mastX, y - 34 * s);
  ctx.lineTo(mastX + lean * 10 * s, mastTop);
  ctx.stroke();
  ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.moveTo(mastX, y - 52 * s);
  ctx.lineTo(x - 112 * s, y - 66 * s);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(52, 40, 28, 0.75)';
  ctx.lineWidth = 2.2 * s;
  ctx.beginPath();
  ctx.moveTo(mastX + lean * 10 * s, mastTop);
  ctx.lineTo(x + 120 * s, y - 108 * s);
  ctx.moveTo(mastX + lean * 10 * s, mastTop);
  ctx.lineTo(x - 124 * s, y - 46 * s);
  ctx.stroke();

  // The great cream sail, belly full of sky-wind.
  const sailFull = riding ? 0.45 + skiff.sail * 0.55 : 0.62;
  const belly = (34 + sailFull * 42 + Math.sin(state.time * 2.1) * 5) * s;
  const sail = ctx.createLinearGradient(mastX - 120 * s, mastTop, mastX + 30 * s, y);
  sail.addColorStop(0, '#fdf3da');
  sail.addColorStop(0.7, '#f3dfba');
  sail.addColorStop(1, '#dfc294');
  ctx.fillStyle = sail;
  ctx.beginPath();
  ctx.moveTo(mastX + lean * 10 * s, mastTop + 6 * s);
  ctx.quadraticCurveTo(mastX - 66 * s - belly, y - 196 * s, x - 112 * s, y - 66 * s);
  ctx.quadraticCurveTo(mastX - 52 * s, y - 52 * s, mastX, y - 52 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(160, 120, 70, 0.5)';
  ctx.lineWidth = 2 * s;
  ctx.stroke();
  // Sail seams: stitched cloth panels curving with the belly.
  ctx.strokeStyle = 'rgba(178, 140, 88, 0.45)';
  ctx.lineWidth = Math.max(1, 1.8 * s);
  ctx.setLineDash([5 * s, 4 * s]);
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(mastX + lean * 10 * s - 4 * s, mastTop + 6 * s + t * 40 * s);
    ctx.quadraticCurveTo(mastX - 58 * s - belly * (1 - t * 0.4), y - (196 - t * 120) * s,
      mastX - 6 * s, y - (52 + t * 8) * s);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // The chart-keepers' sun, embroidered: stitched ring, tapered rays of
  // alternating length, a shaded disc and a teal diamond heart.
  const emblemX = mastX - 52 * s - belly * 0.42, emblemY = y - 188 * s;
  ctx.strokeStyle = '#d98a2e';
  ctx.lineWidth = Math.max(1.2, 2.6 * s);
  ctx.setLineDash([4.5 * s, 3.5 * s]);
  ctx.beginPath();
  ctx.arc(emblemX, emblemY, 40 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + 0.26;
    const long = i % 2 === 0;
    const inner = 29 * s, outer = (long ? 47 : 38) * s;
    const spread = 0.085;
    ctx.fillStyle = long ? '#e8942f' : '#f2a541';
    ctx.beginPath();
    ctx.moveTo(emblemX + Math.cos(a - spread) * inner, emblemY + Math.sin(a - spread) * inner);
    ctx.lineTo(emblemX + Math.cos(a) * outer, emblemY + Math.sin(a) * outer);
    ctx.lineTo(emblemX + Math.cos(a + spread) * inner, emblemY + Math.sin(a + spread) * inner);
    ctx.closePath();
    ctx.fill();
  }
  const disc = ctx.createRadialGradient(
    emblemX - 9 * s, emblemY - 10 * s, 3 * s, emblemX, emblemY, 28 * s);
  disc.addColorStop(0, '#ffcf7d');
  disc.addColorStop(0.65, '#f2a541');
  disc.addColorStop(1, '#d97f26');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(emblemX, emblemY, 27 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(146, 84, 24, 0.65)';
  ctx.lineWidth = Math.max(1, 2 * s);
  ctx.beginPath();
  ctx.arc(emblemX, emblemY, 27 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(emblemX, emblemY);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#1f6f66';
  ctx.fillRect(-7 * s, -7 * s, 14 * s, 14 * s);
  ctx.fillStyle = '#fdf3da';
  ctx.fillRect(-3 * s, -3 * s, 6 * s, 6 * s);
  ctx.restore();
  ctx.strokeStyle = '#1f6f66';
  ctx.lineWidth = 9 * s;
  ctx.beginPath();
  ctx.moveTo(x - 108 * s, y - 70 * s);
  ctx.quadraticCurveTo(mastX - 50 * s, y - 56 * s, mastX - 2 * s, y - 56 * s);
  ctx.stroke();
  // Pennant at the masthead.
  ctx.fillStyle = '#c96f4a';
  ctx.beginPath();
  ctx.moveTo(mastX + lean * 10 * s, mastTop);
  ctx.quadraticCurveTo(mastX + 34 * s, mastTop - 4 * s + Math.sin(state.time * 4) * 4 * s, mastX + 58 * s, mastTop + 8 * s);
  ctx.quadraticCurveTo(mastX + 30 * s, mastTop + 12 * s, mastX + lean * 10 * s, mastTop + 14 * s);
  ctx.closePath();
  ctx.fill();

  // Cargo: chart crates and a coiled rope.
  ctx.fillStyle = '#a07a50';
  ctx.fillRect(x + 38 * s, y - 66 * s, 40 * s, 30 * s);
  ctx.strokeStyle = '#6f5133';
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(x + 38 * s, y - 66 * s, 40 * s, 30 * s);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.ellipse(x + 92 * s, y - 44 * s, 17 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (riding) drawHeroAtTiller(ctx, state, x, y, s);
}

// Seated at the stern, hand on the tiller, scarf flying with the speed.
function drawHeroAtTiller(ctx, state, x, y, s) {
  const hx = x - 78 * s, hy = y - 44 * s;
  const flutter = Math.sin(state.time * 7) * 6 * s;
  ctx.fillStyle = '#f2a541';
  ctx.beginPath();
  ctx.moveTo(hx - 8 * s, hy - 62 * s);
  ctx.quadraticCurveTo(hx - 62 * s, hy - 74 * s + flutter, hx - 108 * s, hy - 52 * s + flutter * 1.7);
  ctx.quadraticCurveTo(hx - 58 * s, hy - 42 * s + flutter, hx - 8 * s, hy - 46 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1f6f66';
  ctx.beginPath();
  ctx.moveTo(hx - 20 * s, hy - 58 * s);
  ctx.quadraticCurveTo(hx - 28 * s, hy - 16 * s, hx - 16 * s, hy + 6 * s);
  ctx.lineTo(hx + 22 * s, hy + 6 * s);
  ctx.quadraticCurveTo(hx + 26 * s, hy - 26 * s, hx + 16 * s, hy - 58 * s);
  ctx.quadraticCurveTo(hx, hy - 68 * s, hx - 20 * s, hy - 58 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f2a541';
  ctx.lineWidth = 3.4 * s;
  ctx.beginPath();
  ctx.moveTo(hx - 16 * s, hy + 4 * s);
  ctx.lineTo(hx + 22 * s, hy + 4 * s);
  ctx.stroke();
  ctx.strokeStyle = '#1f6f66';
  ctx.lineWidth = 10 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx + 14 * s, hy - 50 * s);
  ctx.quadraticCurveTo(hx + 34 * s, hy - 34 * s, hx + 44 * s, hy - 18 * s);
  ctx.stroke();
  ctx.strokeStyle = '#6b4a30';
  ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.moveTo(hx + 44 * s, hy - 18 * s);
  ctx.lineTo(x - 122 * s, y - 30 * s);
  ctx.stroke();
  const headY = hy - 76 * s;
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.arc(hx, headY, 15 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a20';
  ctx.beginPath();
  ctx.arc(hx, headY - 3 * s, 15.5 * s, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(hx, headY - 21 * s, hx - 15.5 * s, headY - 2 * s);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx + 11 * s, headY - 16 * s, 7.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2a541';
  ctx.lineWidth = 4.5 * s;
  ctx.beginPath();
  ctx.arc(hx, headY - 4 * s, 15 * s, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.fillStyle = '#f6b95c';
  ctx.beginPath();
  ctx.ellipse(hx, headY + 14 * s, 16 * s, 7.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const view = projectPoint(state, particle.x, particle.y, 30 + particle.life * 46);
    if (!view) continue;
    const fade = 1 - particle.life / particle.maxLife;
    ctx.globalAlpha = clamp(fade, 0, 1) * 0.9;
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(view.x, view.y, Math.max(1, particle.size * view.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Wind-lane streaks while sailing: short ribbons of air streaming past the
// hull, bright and long on a tailwind run, thin and amber when beating into
// the wind — the speed consequence is visible before it is read in knots.
function drawWindStreaks(ctx, state) {
  if (!state.riding || Math.abs(state.skiff.speed) < 46) return;
  const wind = windInfo(state.skiff.heading);
  const speedWay = clamp(Math.abs(state.skiff.speed) / 430, 0, 1);
  const tail = wind.alignment > 0.35;
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const cycle = (seeded(i * 37 + 3) + state.time * (0.14 + speedWay * 0.30) * (1 + seeded(i * 37) * 0.5)) % 1;
    const x = VIEW.width + 60 - cycle * (VIEW.width + 160);
    const y = 330 + seeded(i * 37 + 1) * 300 + Math.sin(state.time * 2.2 + i * 1.9) * 7;
    const length = (46 + speedWay * 92) * (0.6 + seeded(i * 37 + 2) * 0.7);
    const alpha = Math.sin(cycle * Math.PI) * (tail ? 0.34 : 0.20) * (0.4 + speedWay * 0.6);
    ctx.strokeStyle = tail ? `rgba(210, 246, 236, ${alpha.toFixed(3)})`
      : `rgba(255, 205, 140, ${alpha.toFixed(3)})`;
    ctx.lineWidth = tail ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + length * 0.5, y - 6, x + length, y - 2);
    ctx.stroke();
  }
}

// Golden motes drifting through the foreground air.
function drawAmbientMotes(ctx, state, sky) {
  ctx.fillStyle = sky.horizonGlow;
  for (let i = 0; i < 46; i++) {
    const x = ((seeded(i * 41 + 1) * 1400 + state.time * (9 + seeded(i * 41) * 16)) % 1400) - 60;
    const y = 180 + seeded(i * 41 + 2) * 480 + Math.sin(state.time * 0.7 + i * 1.9) * 16;
    ctx.globalAlpha = 0.10 + seeded(i * 41 + 3) * 0.22;
    ctx.beginPath();
    ctx.arc(x, y, 1.4 + seeded(i * 41 + 4) * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawRain(ctx, state) {
  ctx.strokeStyle = 'rgba(200, 214, 240, 0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = ((seeded(i * 53 + 1) * 1500 + state.time * 260) % 1500) - 110;
    const y = ((seeded(i * 53 + 2) * 760 + state.time * 620) % 760) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 17);
  }
  ctx.stroke();
  // Storm band crowding the top of the sky.
  const band = ctx.createLinearGradient(0, 0, 0, 150);
  band.addColorStop(0, 'rgba(24, 24, 52, 0.72)');
  band.addColorStop(1, 'rgba(24, 24, 52, 0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, VIEW.width, 150);
}

function drawVignette(ctx, state) {
  if (state.skyMode === 'dusk') {
    ctx.fillStyle = 'rgba(42, 32, 84, 0.14)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
  const vignette = ctx.createRadialGradient(640, 350, 380, 640, 380, 820);
  vignette.addColorStop(0, 'rgba(20, 24, 48, 0)');
  vignette.addColorStop(1, state.skyMode === 'dusk' ? 'rgba(16, 14, 40, 0.42)' : 'rgba(30, 26, 54, 0.30)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}
