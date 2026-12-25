// Broadcast-standard interface: slim quest chip, compass strip, chart minimap,
// stamina and fragment strip, designed cards for title / help / map / dialogue /
// pause / completion. One type system, five colour tokens, HUD never dominates.

const ZONE_FILL = { meadow: '#8fba5e', pine: '#59835c', rock: '#97907f', sand: '#e6c98f', harbor: '#93a95f' };

function drawUI(ctx, state) {
  state.buttons = [];
  if (state.mode === 'title') { drawTitle(ctx, state); return; }
  if (state.mode === 'play' || state.mode === 'dialogue') drawHud(ctx, state);
  if (state.banner && state.time < state.banner.until && state.mode !== 'map') drawBanner(ctx, state);
  if (state.toast && state.time < state.toast.until && state.mode === 'play') drawToast(ctx, state);
  if (state.mode === 'map') drawFullMap(ctx, state);
  else if (state.mode === 'dialogue') drawDialogue(ctx, state);
  else if (state.mode === 'help') drawHelp(ctx, state);
  else if (state.mode === 'pause') drawPause(ctx, state);
  else if (state.mode === 'complete') drawComplete(ctx, state);
}

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = TOKEN.inkSoft;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 234, 210, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function text(ctx, value, x, y, { font = `600 15px ${FONT.ui}`, colour = TOKEN.parchment, align = 'left', baseline = 'middle' } = {}) {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(value, x, y);
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, options = {}) {
  const words = value.split(' ');
  let line = '', cursorY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    ctx.font = options.font ?? `500 17px ${FONT.ui}`;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cursorY, options);
      line = word;
      cursorY += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cursorY, options);
  return cursorY + lineHeight;
}

function button(ctx, state, id, label, x, y, w, h, primary = false) {
  const hover = state.mouseX >= x && state.mouseX <= x + w && state.mouseY >= y && state.mouseY <= y + h;
  ctx.fillStyle = primary ? (hover ? '#ffb84d' : TOKEN.amber) : (hover ? 'rgba(246,234,210,0.22)' : 'rgba(16,27,48,0.72)');
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = primary ? 'rgba(255,243,207,0.9)' : 'rgba(246,234,210,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    font: `700 16px ${FONT.ui}`,
    colour: primary ? '#3a2410' : TOKEN.parchment,
    align: 'center',
  });
  state.buttons.push({ id, x, y, w, h });
}

function drawHud(ctx, state) {
  drawQuestChip(ctx, state);
  drawCompass(ctx, state);
  drawMinimap(ctx, state);
  if (state.mode === 'dialogue') return;
  drawStatusStrip(ctx, state);
  text(ctx, state.riding ? 'W sail · A/D steer · S/Space brake · E dock · M chart'
                         : 'WASD move · Shift sprint · E interact · M chart · H help',
    VIEW.width - 22, VIEW.height - 24, { font: `600 13.5px ${FONT.ui}`, colour: 'rgba(246,234,210,0.88)', align: 'right' });
  if (state.prompt && state.mode === 'play') drawPrompt(ctx, state);
  drawTargetMarker(ctx, state);
}

function drawQuestChip(ctx, state) {
  const objective = currentObjective(state);
  panel(ctx, 20, 18, 348, 76, 14);
  ctx.fillStyle = TOKEN.amber;
  ctx.fillRect(20, 18, 5, 76);
  text(ctx, objective.title.toUpperCase(), 40, 38, { font: `700 12.5px ${FONT.ui}`, colour: TOKEN.amberBright });
  text(ctx, objective.text, 40, 62, { font: `650 18px ${FONT.ui}` });
  if (objective.target) {
    const leagues = (dist(state.hero.x, state.hero.y, objective.target.x, objective.target.y) / 250).toFixed(1);
    text(ctx, `${leagues} leagues`, 352, 38, { font: `600 13px ${FONT.ui}`, colour: TOKEN.parchmentDim, align: 'right' });
  }
  // Anchor pips: five diamonds filling teal as isles are secured.
  for (let i = 0; i < 5; i++) {
    const px = 46 + i * 24, py = 82;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = i < anchorsDone(state) ? TOKEN.tealBright : 'rgba(246,234,210,0.28)';
    ctx.fillRect(-5.5, -5.5, 11, 11);
    ctx.restore();
  }
}

function drawCompass(ctx, state) {
  const cx = VIEW.width / 2, y = 30, halfWidth = 190;
  panel(ctx, cx - halfWidth, 16, halfWidth * 2, 34, 17);
  const points = [
    { heading: 0, label: 'N' }, { heading: Math.PI / 4, label: 'NE' },
    { heading: Math.PI / 2, label: 'E' }, { heading: Math.PI * 3 / 4, label: 'SE' },
    { heading: Math.PI, label: 'S' }, { heading: -Math.PI * 3 / 4, label: 'SW' },
    { heading: -Math.PI / 2, label: 'W' }, { heading: -Math.PI / 4, label: 'NW' },
  ];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - halfWidth + 6, 16, halfWidth * 2 - 12, 34, 17);
  ctx.clip();
  for (const point of points) {
    const delta = angleDelta(state.cam.heading, point.heading);
    if (Math.abs(delta) > 1.16) continue; // never half-clip a label at the pill edge
    const x = cx + delta * 150;
    const major = point.label.length === 1;
    text(ctx, point.label, x, 34, {
      font: `700 ${major ? 16 : 12}px ${FONT.ui}`,
      colour: point.label === 'N' ? TOKEN.amberBright : TOKEN.parchmentDim,
      align: 'center',
    });
  }
  for (let i = -12; i <= 12; i++) {
    const heading = Math.round(state.cam.heading / (Math.PI / 12)) * (Math.PI / 12) + i * Math.PI / 12;
    const x = cx + angleDelta(state.cam.heading, heading) * 150;
    ctx.strokeStyle = 'rgba(246,234,210,0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 44);
    ctx.lineTo(x, i % 3 === 0 ? 50 : 47);
    ctx.stroke();
  }
  // Objective diamond riding the TOP edge of the compass pill, clear of the
  // cardinal labels it used to sit on (NW especially).
  const objective = currentObjective(state);
  if (objective.target) {
    const bearing = Math.atan2(objective.target.x - state.hero.x, -(objective.target.y - state.hero.y));
    const delta = clamp(angleDelta(state.cam.heading, bearing), -1.22, 1.22);
    const x = cx + delta * 150;
    ctx.save();
    ctx.translate(x, 20);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = TOKEN.amber;
    ctx.strokeStyle = 'rgba(255,243,207,0.95)';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.strokeRect(-5, -5, 10, 10);
    ctx.restore();
  }
  // Wind-lane tick on the bottom edge: teal chevron at the bearing the
  // prevailing wind blows toward, so a tailwind course can be steered by.
  const windDelta = angleDelta(state.cam.heading, WIND.heading);
  if (Math.abs(windDelta) < 1.22) {
    const wx = cx + windDelta * 150;
    ctx.fillStyle = TOKEN.tealBright;
    ctx.beginPath();
    ctx.moveTo(wx, 49);
    ctx.lineTo(wx - 6, 41);
    ctx.lineTo(wx + 6, 41);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = TOKEN.parchment;
  ctx.beginPath();
  ctx.moveTo(cx - 6, 52);
  ctx.lineTo(cx + 6, 52);
  ctx.lineTo(cx, 60);
  ctx.closePath();
  ctx.fill();
}

// The whole chart in miniature: every isle, bridge and the amber route line.
function drawMinimap(ctx, state) {
  // ~15% smaller than before: the world, not the chart, owns the frame.
  const cx = VIEW.width - 102, cy = 118, radius = 80;
  ctx.fillStyle = 'rgba(20, 33, 61, 0.82)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246,234,210,0.4)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  drawChart(ctx, state, cx - radius, cy - radius, radius * 2, radius * 2, { labels: false, mini: true });
  ctx.restore();
  text(ctx, 'N', cx, cy - radius - 16, { font: `700 14px ${FONT.ui}`, colour: TOKEN.amberBright, align: 'center' });
  text(ctx, 'M — full chart', cx, cy + radius + 20, { font: `600 12.5px ${FONT.ui}`, colour: TOKEN.parchmentDim, align: 'center' });
}

// The amber route: from the hero, along real crossings (rope bridges and
// skiff lanes, shortest path over the isle graph) to the objective point —
// never a straight line that pretends the cloud is a road. Returns world
// points plus the isle names the route passes, for the side panel.
function chartRoute(state) {
  const objective = currentObjective(state);
  if (!objective.target) return null;
  const targetIsle = objective.isleId ? isleById(objective.isleId) : nearestIsle(objective.target.x, objective.target.y).isle;
  const startIsle = nearestIsle(state.hero.x, state.hero.y).isle;
  const edges = [...BRIDGES, ...SKIFF_LANES];
  const previous = { [startIsle.id]: null };
  const queue = [startIsle.id];
  while (queue.length) {
    const id = queue.shift();
    if (id === targetIsle.id) break;
    for (const edge of edges) {
      const next = edge.a === id ? edge.b : edge.b === id ? edge.a : null;
      if (next && !(next in previous)) { previous[next] = id; queue.push(next); }
    }
  }
  const islePath = [];
  for (let id = targetIsle.id; id; id = previous[id]) islePath.unshift(isleById(id));
  const points = [{ x: state.hero.x, y: state.hero.y }];
  for (let i = 0; i < islePath.length - 1; i++) {
    const a = islePath[i], b = islePath[i + 1];
    const bridge = BRIDGES.find((br) =>
      (br.a === a.id && br.b === b.id) || (br.a === b.id && br.b === a.id));
    if (bridge) {
      const ends = bridgeEnds(bridge);
      points.push({ x: (ends.ax + ends.bx) / 2, y: (ends.ay + ends.by) / 2, waypoint: true });
    }
    if (i + 1 < islePath.length - 1) points.push({ x: b.x, y: b.y, waypoint: true });
  }
  points.push({ x: objective.target.x, y: objective.target.y });
  let length = 0;
  for (let i = 1; i < points.length; i++) length += dist(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
  return { points, islePath, length, objective };
}

// Shared chart painter for the minimap and the full map. North up, always.
function drawChart(ctx, state, x, y, w, h, { labels, mini }) {
  const sea = ctx.createLinearGradient(0, y, 0, y + h);
  sea.addColorStop(0, '#2c4470');
  sea.addColorStop(0.55, '#47648c');
  sea.addColorStop(1, '#7d7f96');
  ctx.fillStyle = sea;
  ctx.fillRect(x, y, w, h);
  // Charted cloud banks.
  ctx.fillStyle = 'rgba(246, 234, 210, 0.16)';
  for (let i = 0; i < (mini ? 10 : 26); i++) {
    const px = x + ((i * 173) % 100) / 100 * w;
    const py = y + ((i * 257) % 100) / 100 * h;
    ctx.beginPath();
    ctx.ellipse(px, py, w * 0.055, h * 0.028, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Uniform scale, letterboxed: the chart matches the world's true shape.
  const scale = Math.min(w / 2800, h / 2000);
  const offsetX = x + (w - 2800 * scale) / 2;
  const offsetY = y + (h - 2000 * scale) / 2;
  const px = (wx) => offsetX + wx * scale;
  const py = (wy) => offsetY + wy * scale;
  const pr = (wr) => wr * scale;

  // Skiff lanes dotted, bridges solid.
  ctx.strokeStyle = 'rgba(127, 227, 208, 0.55)';
  ctx.lineWidth = mini ? 1.2 : 2;
  ctx.setLineDash([2, 6]);
  for (const lane of SKIFF_LANES) {
    const a = isleById(lane.a), b = isleById(lane.b);
    ctx.beginPath();
    ctx.moveTo(px(a.x), py(a.y));
    ctx.quadraticCurveTo(px((a.x + b.x) / 2 + 60), py((a.y + b.y) / 2), px(b.x), py(b.y));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(246, 234, 210, 0.85)';
  ctx.lineWidth = mini ? 2 : 3.4;
  for (const bridge of BRIDGES) {
    const ends = bridgeEnds(bridge);
    ctx.beginPath();
    ctx.moveTo(px(ends.ax), py(ends.ay));
    ctx.lineTo(px(ends.bx), py(ends.by));
    ctx.stroke();
  }

  // Isles with their terrain colours; undiscovered ones stay chart-ghosts.
  for (const isle of ISLES) {
    const discovered = state.quest.discovered[isle.id];
    ctx.globalAlpha = discovered ? 1 : 0.42;
    // Charted coastline: the exact shared rim ring from world.js, smoothed
    // the same way as in-world, so the chart shape matches the isle you sail to.
    const chartIslePath = (offsetX, offsetY) => {
      const vertices = [];
      for (let i = 0; i < ISLE_RIM_STEPS; i++) {
        const angle = isleRimAngle(isle, i);
        const wobble = isleRimWobble(isle, i);
        vertices.push({
          x: px(isle.x) + offsetX + Math.cos(angle) * pr(isle.r) * 0.94 * wobble,
          y: py(isle.y) + offsetY + Math.sin(angle) * pr(isle.r) * 0.94 * wobble,
        });
      }
      ctx.beginPath();
      vertices.forEach((vertex, i) => {
        const next = vertices[(i + 1) % vertices.length];
        const midX = (vertex.x + next.x) / 2;
        const midY = (vertex.y + next.y) / 2;
        if (i === 0) ctx.moveTo(midX, midY);
        else ctx.quadraticCurveTo(vertex.x, vertex.y, midX, midY);
      });
      const first = vertices[0], second = vertices[1];
      ctx.quadraticCurveTo(first.x, first.y, (first.x + second.x) / 2, (first.y + second.y) / 2);
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(30, 34, 58, 0.45)';
    chartIslePath(3, pr(isle.r) * 0.22);
    ctx.fill();
    ctx.fillStyle = ZONE_FILL[isle.zone];
    chartIslePath(0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246,234,210,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Sunlit inner ground and a scatter of charted detail.
    ctx.fillStyle = 'rgba(255, 243, 207, 0.20)';
    ctx.beginPath();
    ctx.arc(px(isle.x) - pr(isle.r) * 0.22, py(isle.y) - pr(isle.r) * 0.24, pr(isle.r) * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(20, 33, 61, 0.28)';
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4 + isle.x;
      const rr = pr(isle.r) * (0.3 + (i % 3) * 0.2);
      ctx.beginPath();
      ctx.arc(px(isle.x) + Math.cos(angle) * rr, py(isle.y) + Math.sin(angle) * rr, Math.max(1.4, pr(13)), 0, Math.PI * 2);
      ctx.fill();
    }
    if (isle.anchor) {
      const point = anchorPoint(isle);
      ctx.save();
      ctx.translate(px(point.x), py(point.y));
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = state.quest.anchored[isle.id] ? TOKEN.tealBright : TOKEN.amber;
      const size = mini ? 4.4 : 7;
      ctx.fillRect(-size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // The amber route follows real crossings to the objective point itself —
  // the same destination the side panel names — with waypoint dots at every
  // bridge and isle it passes, and a labelled ring on the target.
  const route = chartRoute(state);
  if (route) {
    const destination = route.points[route.points.length - 1];
    ctx.strokeStyle = 'rgba(20, 33, 61, 0.55)';
    ctx.lineWidth = mini ? 4 : 7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    route.points.forEach((point, i) =>
      i === 0 ? ctx.moveTo(px(point.x), py(point.y)) : ctx.lineTo(px(point.x), py(point.y)));
    ctx.stroke();
    ctx.strokeStyle = TOKEN.amber;
    ctx.lineWidth = mini ? 2.4 : 4;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -state.time * 26;
    ctx.beginPath();
    route.points.forEach((point, i) =>
      i === 0 ? ctx.moveTo(px(point.x), py(point.y)) : ctx.lineTo(px(point.x), py(point.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    for (const point of route.points) {
      if (!point.waypoint) continue;
      ctx.fillStyle = TOKEN.amberBright;
      ctx.strokeStyle = TOKEN.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px(point.x), py(point.y), mini ? 2.6 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const pulse = 1 + Math.sin(state.time * 3.4) * 0.18;
    ctx.strokeStyle = TOKEN.amberBright;
    ctx.lineWidth = mini ? 2 : 3;
    ctx.beginPath();
    ctx.arc(px(destination.x), py(destination.y), (mini ? 7.5 : 14) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20, 33, 61, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(px(destination.x), py(destination.y), (mini ? 10.5 : 19) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(px(destination.x), py(destination.y));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = TOKEN.amber;
    ctx.strokeStyle = TOKEN.ink;
    ctx.lineWidth = 1.2;
    const diamond = mini ? 6 : 10;
    ctx.fillRect(-diamond / 2, -diamond / 2, diamond, diamond);
    ctx.strokeRect(-diamond / 2, -diamond / 2, diamond, diamond);
    ctx.restore();
    if (labels) {
      const tag = route.objective.isleId && state.quest.stage === 'anchor' ? 'NEXT ANCHOR' : 'OBJECTIVE';
      ctx.font = `800 11px ${FONT.ui}`;
      const width = ctx.measureText(tag).width + 18;
      const tagX = clamp(px(destination.x), x + width / 2 + 4, x + w - width / 2 - 4);
      const tagY = py(destination.y) + 34;
      ctx.fillStyle = TOKEN.amber;
      ctx.beginPath();
      ctx.roundRect(tagX - width / 2, tagY - 11, width, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#3a2410';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, tagX, tagY + 1);
    }
  }

  // Isle names over the route line, each on a dark pill INSIDE its own disc
  // (upper half, so the anchor diamond and route ring stay visible below
  // it). A name can never be mistaken for the neighbouring isle, the route
  // passes cleanly behind the pills, and none can clip the panel.
  if (labels) {
    ctx.font = `700 16px ${FONT.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const isle of ISLES) {
      ctx.globalAlpha = state.quest.discovered[isle.id] ? 1 : 0.55;
      const labelX = clamp(px(isle.x), x + 76, x + w - 76);
      const labelY = py(isle.y) - pr(isle.r) * 0.40;
      const width = ctx.measureText(isle.name).width + 20;
      ctx.fillStyle = 'rgba(16, 27, 48, 0.78)';
      ctx.beginPath();
      ctx.roundRect(labelX - width / 2, labelY - 13, width, 26, 13);
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 234, 210, 0.30)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = TOKEN.parchment;
      ctx.fillText(isle.name, labelX, labelY + 1);
    }
    ctx.globalAlpha = 1;
  }

  // Skiff marker, then the hero arrow on top.
  if (!state.riding) {
    ctx.fillStyle = '#fdf3da';
    ctx.beginPath();
    ctx.moveTo(px(state.skiff.x), py(state.skiff.y) - (mini ? 5 : 8));
    ctx.lineTo(px(state.skiff.x) + (mini ? 4 : 6), py(state.skiff.y) + (mini ? 4 : 6));
    ctx.lineTo(px(state.skiff.x) - (mini ? 4 : 6), py(state.skiff.y) + (mini ? 4 : 6));
    ctx.closePath();
    ctx.fill();
  }
  // Hero marker: a ringed chart pin with a heading wedge — deliberately not
  // cursor-shaped, so it never reads as a stray mouse pointer in a still.
  // On the full chart it carries a YOU tag, matching the legend glyph.
  ctx.save();
  ctx.translate(px(state.hero.x), py(state.hero.y));
  ctx.rotate(state.riding ? state.skiff.heading : state.hero.heading);
  const pin = mini ? 7.5 : 12;
  ctx.fillStyle = TOKEN.amber;
  ctx.strokeStyle = TOKEN.ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -pin * 2.0);
  ctx.lineTo(pin * 0.66, -pin * 0.45);
  ctx.lineTo(-pin * 0.66, -pin * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = TOKEN.ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(px(state.hero.x), py(state.hero.y), mini ? 6 : 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = TOKEN.clay;
  ctx.beginPath();
  ctx.arc(px(state.hero.x), py(state.hero.y), mini ? 2.7 : 4.2, 0, Math.PI * 2);
  ctx.fill();
  if (labels) {
    ctx.font = `800 11px ${FONT.ui}`;
    const width = ctx.measureText('YOU').width + 18;
    const tagX = clamp(px(state.hero.x) + 34, x + width / 2 + 4, x + w - width / 2 - 4);
    const tagY = py(state.hero.y) + 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(tagX - width / 2, tagY - 11, width, 22, 11);
    ctx.fill();
    ctx.strokeStyle = TOKEN.ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = TOKEN.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('YOU', tagX, tagY + 1);
  }
}

function drawStatusStrip(ctx, state) {
  // Taller panel with every line fully inside it (the sound line used to be
  // clipped by the panel's bottom edge).
  panel(ctx, 20, VIEW.height - 82, 362, 64, 14);
  if (state.riding) {
    const knots = Math.abs(state.skiff.speed) / 14;
    const wind = windInfo(state.skiff.heading);
    text(ctx, 'SKY-SKIFF', 38, VIEW.height - 66, { font: `700 12px ${FONT.ui}`, colour: TOKEN.tealBright });
    text(ctx, `${knots.toFixed(0)} knots`, 38, VIEW.height - 44, { font: `650 19px ${FONT.ui}` });
    ctx.fillStyle = 'rgba(246,234,210,0.22)';
    ctx.beginPath();
    ctx.roundRect(150, VIEW.height - 53, 150, 9, 5);
    ctx.fill();
    ctx.fillStyle = TOKEN.tealBright;
    ctx.beginPath();
    ctx.roundRect(150, VIEW.height - 53, 150 * clamp(Math.abs(state.skiff.speed) / wind.maxSpeed, 0, 1), 9, 5);
    ctx.fill();
    const windText = wind.kind === 'tailwind' ? `Wind ${WIND.label} · tailwind — fast lane`
      : wind.kind === 'headwind' ? `Wind ${WIND.label} · headwind — slow going`
      : `Wind ${WIND.label} · crosswind`;
    text(ctx, windText, 38, VIEW.height - 26,
      { font: `600 12.5px ${FONT.ui}`, colour: wind.kind === 'tailwind' ? TOKEN.tealBright : TOKEN.parchmentDim });
  } else {
    text(ctx, 'STAMINA', 38, VIEW.height - 66, { font: `700 12px ${FONT.ui}`, colour: TOKEN.tealBright });
    ctx.fillStyle = 'rgba(246,234,210,0.22)';
    ctx.beginPath();
    ctx.roundRect(38, VIEW.height - 53, 168, 10, 5);
    ctx.fill();
    const stamina = state.hero.stamina / 100;
    ctx.fillStyle = stamina < 0.25 ? '#e8836b' : TOKEN.tealBright;
    ctx.beginPath();
    ctx.roundRect(38, VIEW.height - 53, 168 * stamina, 10, 5);
    ctx.fill();
    text(ctx, isMuted() ? 'N — sound off' : 'N — sound on', 38, VIEW.height - 26,
      { font: `600 12.5px ${FONT.ui}`, colour: TOKEN.parchmentDim });
  }
  // Star-chart fragments.
  ctx.save();
  ctx.translate(226, VIEW.height - 60);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = TOKEN.amberBright;
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
  text(ctx, `${state.quest.fragmentsFound}/${FRAGMENTS.length} fragments`, 242, VIEW.height - 59,
    { font: `650 15px ${FONT.ui}` });
}

function drawPrompt(ctx, state) {
  ctx.font = `650 16.5px ${FONT.ui}`;
  const width = ctx.measureText(state.prompt).width + 44;
  const x = VIEW.width / 2 - width / 2, y = VIEW.height - 118;
  panel(ctx, x, y, width, 42, 21);
  ctx.fillStyle = TOKEN.amber;
  ctx.beginPath();
  ctx.arc(x + 22, y + 21, 4.5, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, state.prompt, VIEW.width / 2 + 8, y + 22, { font: `650 16.5px ${FONT.ui}`, align: 'center' });
}

// Off-screen objective arrow, so the next anchor is never lost.
function drawTargetMarker(ctx, state) {
  if (state.mode !== 'play') return;
  const objective = currentObjective(state);
  if (!objective.target) return;
  const view = projectPoint(state, objective.target.x, objective.target.y, 120);
  const onScreen = view && view.x > 70 && view.x < VIEW.width - 70 && view.y > 90 && view.y < VIEW.height - 90;
  if (onScreen) {
    const bob = Math.sin(state.time * 3) * 5;
    ctx.save();
    ctx.translate(view.x, view.y - 46 + bob);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = TOKEN.amber;
    ctx.fillRect(-8, -8, 16, 16);
    ctx.strokeStyle = 'rgba(255,243,207,0.95)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-8, -8, 16, 16);
    ctx.restore();
    return;
  }
  const bearing = Math.atan2(objective.target.x - state.hero.x, -(objective.target.y - state.hero.y));
  const delta = angleDelta(state.cam.heading, bearing);
  const edgeX = clamp(VIEW.width / 2 + Math.sin(delta) * 560, 56, VIEW.width - 56);
  const edgeY = Math.cos(delta) < 0 ? VIEW.height - 150 : 128;
  ctx.save();
  ctx.translate(edgeX, edgeY);
  ctx.rotate(delta);
  ctx.fillStyle = TOKEN.amber;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(11, 10);
  ctx.lineTo(0, 3);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const leagues = (dist(state.hero.x, state.hero.y, objective.target.x, objective.target.y) / 250).toFixed(1);
  text(ctx, `${leagues} lg`, edgeX, edgeY + 28, { font: `700 13px ${FONT.ui}`, colour: TOKEN.amberBright, align: 'center' });
}

function drawBanner(ctx, state) {
  const remaining = state.banner.until - state.time;
  const alpha = clamp(Math.min(remaining / 0.7, (4.6 - remaining) / 0.45 + 0.25), 0, 1);
  ctx.globalAlpha = alpha;
  const y = 158;
  ctx.fillStyle = 'rgba(16,27,48,0.88)';
  ctx.beginPath();
  ctx.roundRect(VIEW.width / 2 - 430, y - 46, 860, 106, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,165,65,0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 330, y - 46);
  ctx.lineTo(VIEW.width / 2 + 330, y - 46);
  ctx.moveTo(VIEW.width / 2 - 330, y + 60);
  ctx.lineTo(VIEW.width / 2 + 330, y + 60);
  ctx.stroke();
  try { ctx.letterSpacing = '7px'; } catch { /* older canvas */ }
  text(ctx, state.banner.title, VIEW.width / 2, y - 8, {
    font: `700 40px ${FONT.display}`, colour: TOKEN.parchment, align: 'center',
  });
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas */ }
  text(ctx, state.banner.sub, VIEW.width / 2, y + 32, {
    font: `italic 600 16.5px ${FONT.display}`, colour: TOKEN.amberBright, align: 'center',
  });
  ctx.globalAlpha = 1;
}

function drawToast(ctx, state) {
  ctx.font = `600 15.5px ${FONT.ui}`;
  const width = Math.min(860, ctx.measureText(state.toast.text).width + 48);
  const x = VIEW.width / 2 - width / 2, y = VIEW.height - 172;
  panel(ctx, x, y, width, 40, 12);
  text(ctx, state.toast.text, VIEW.width / 2, y + 21, { font: `600 15.5px ${FONT.ui}`, align: 'center' });
}

// ---- Designed cards: title, help, full chart, dialogue, pause, completion ---

function dimWorld(ctx, alpha = 0.44) {
  ctx.fillStyle = `rgba(13, 20, 40, ${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function card(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(18, 29, 52, 0.94)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,165,65,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246,234,210,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 9, y + 9, w - 18, h - 18, 14);
  ctx.stroke();
}

function drawTitle(ctx, state) {
  const shade = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  shade.addColorStop(0, 'rgba(13,20,40,0.34)');
  shade.addColorStop(0.45, 'rgba(13,20,40,0)');
  shade.addColorStop(1, 'rgba(13,20,40,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  try { ctx.letterSpacing = '16px'; } catch { /* older canvas */ }
  text(ctx, 'AERION', VIEW.width / 2 + 8, 118, {
    font: `700 96px ${FONT.display}`, colour: TOKEN.parchment, align: 'center',
  });
  try { ctx.letterSpacing = '9px'; } catch { /* older canvas */ }
  text(ctx, 'SKYWARD CHART', VIEW.width / 2 + 5, 176, {
    font: `600 27px ${FONT.display}`, colour: TOKEN.amberBright, align: 'center',
  });
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas */ }
  ctx.strokeStyle = 'rgba(242,165,65,0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 230, 202);
  ctx.lineTo(VIEW.width / 2 - 26, 202);
  ctx.moveTo(VIEW.width / 2 + 26, 202);
  ctx.lineTo(VIEW.width / 2 + 230, 202);
  ctx.stroke();
  ctx.save();
  ctx.translate(VIEW.width / 2, 202);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = TOKEN.amber;
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();

  text(ctx, 'Five sky-isles are drifting off their moorings. You are the chart-keeper',
    VIEW.width / 2, 240, { font: `italic 600 19px ${FONT.display}`, colour: TOKEN.parchment, align: 'center' });
  text(ctx, 'who must anchor them — by rope bridge and sky-skiff — before the storm season.',
    VIEW.width / 2, 268, { font: `italic 600 19px ${FONT.display}`, colour: TOKEN.parchment, align: 'center' });

  button(ctx, state, 'start', 'Begin the voyage', VIEW.width / 2 - 150, 556, 300, 54, true);
  button(ctx, state, 'help', 'How to play', VIEW.width / 2 - 110, 624, 220, 44, false);
  text(ctx, 'WASD move · mouse drag look · E interact & board · M chart · Shift sprint',
    VIEW.width / 2, 692, { font: `600 14.5px ${FONT.ui}`, colour: TOKEN.parchmentDim, align: 'center' });
}

function drawHelp(ctx, state) {
  dimWorld(ctx, 0.52);
  card(ctx, 300, 46, 680, 628);
  text(ctx, 'How to chart the sky', VIEW.width / 2, 96, {
    font: `700 34px ${FONT.display}`, align: 'center',
  });
  const rows = [
    ['Move', 'W A S D — the camera settles behind you; drag the mouse to look around'],
    ['Sprint', 'Hold Shift (watch your stamina, bottom left)'],
    ['Interact', 'E — talk, read signposts, anchor an isle, board or dock the skiff'],
    ['Sail', 'W for sail, A / D to steer, S or Space to brake. Dock at any isle rim with E'],
    ['Wind lane', 'Wind blows north-east (teal compass chevron): sail with it for speed, against it and the skiff labours'],
    ['Chart', 'M — full map with the amber route line to your next anchor'],
    ['Pause / sound', 'Esc or P pauses · N mutes the wind and strings'],
  ];
  let y = 146;
  for (const [key, value] of rows) {
    text(ctx, key, 356, y, { font: `700 16.5px ${FONT.ui}`, colour: TOKEN.amberBright });
    y = wrapText(ctx, value, 500, y, 424, 23, { font: `500 16px ${FONT.ui}` }) + 10;
  }
  ctx.strokeStyle = 'rgba(242,165,65,0.5)';
  ctx.beginPath();
  ctx.moveTo(356, y + 2);
  ctx.lineTo(924, y + 2);
  ctx.stroke();
  wrapText(ctx,
    'Every crossing is a choice: rope bridges are safe but slow, the open cloud is fast ' +
    'but you steer it yourself. Follow the amber beam, and anchor all five isles before ' +
    'the storm season closes the sky.',
    356, y + 32, 568, 25, { font: `italic 600 16.5px ${FONT.display}`, colour: TOKEN.parchment });
  button(ctx, state, 'close-help', state.helpFrom === 'title' ? 'Back' : 'Back to the voyage',
    VIEW.width / 2 - 130, 606, 260, 46, true);
}

function drawFullMap(ctx, state) {
  dimWorld(ctx, 0.5);
  card(ctx, 132, 36, 1016, 648);
  text(ctx, 'The Skyward Chart', 172, 82, { font: `700 33px ${FONT.display}` });
  const objective = currentObjective(state);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(168, 108, 652, 508, 14);
  ctx.clip();
  drawChart(ctx, state, 168, 108, 652, 508, { labels: true, mini: false });
  ctx.restore();
  ctx.strokeStyle = 'rgba(246,234,210,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(168, 108, 652, 508, 14);
  ctx.stroke();

  // Side column: objective, the route it follows, compass rose, legend with
  // the exact glyphs used on the chart, and the voyage tally.
  const sideX = 856;
  const route = chartRoute(state);
  text(ctx, state.quest.stage === 'anchor' ? 'NEXT ANCHOR' : 'OBJECTIVE', sideX, 122,
    { font: `700 12.5px ${FONT.ui}`, colour: TOKEN.amberBright });
  wrapText(ctx, objective.text, sideX, 148, 256, 26, { font: `650 20px ${FONT.ui}` });
  if (route) {
    const shortName = (isle) => isle.name.replace(/^Port /, '').split(' ')[0];
    text(ctx, `Route: ${route.islePath.map(shortName).join(' → ')}`, sideX, 198,
      { font: `600 14px ${FONT.ui}`, colour: TOKEN.parchmentDim });
    text(ctx, `${(route.length / 250).toFixed(1)} leagues via bridge & sky`, sideX, 222,
      { font: `600 15px ${FONT.ui}`, colour: TOKEN.parchmentDim });
  }
  ctx.save();
  ctx.translate(sideX + 128, 284);
  ctx.strokeStyle = 'rgba(246,234,210,0.8)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(6, -10);
    ctx.lineTo(0, -32);
    ctx.lineTo(-6, -10);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
  text(ctx, 'N', sideX + 128, 240, { font: `700 16px ${FONT.ui}`, colour: TOKEN.amberBright, align: 'center' });

  const legend = [
    ['route', 'amber route to next anchor'],
    ['target', 'next anchor (ringed)'],
    ['anchored', 'isle anchored'],
    ['bridge', 'rope bridge (on foot)'],
    ['lane', 'skiff lane (open cloud)'],
    ['you', 'you, chart-keeper'],
  ];
  let legendY = 352;
  for (const [glyph, label] of legend) {
    const gx = sideX + 14, gy = legendY;
    if (glyph === 'route') {
      ctx.strokeStyle = TOKEN.amber;
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(sideX, gy); ctx.lineTo(sideX + 28, gy); ctx.stroke();
      ctx.setLineDash([]);
    } else if (glyph === 'target') {
      ctx.strokeStyle = TOKEN.amberBright;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(gx, gy, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.translate(gx, gy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = TOKEN.amber; ctx.fillRect(-4, -4, 8, 8); ctx.restore();
    } else if (glyph === 'anchored') {
      ctx.save(); ctx.translate(gx, gy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = TOKEN.tealBright; ctx.fillRect(-5, -5, 10, 10); ctx.restore();
    } else if (glyph === 'bridge') {
      ctx.strokeStyle = 'rgba(246,234,210,0.9)';
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(sideX, gy); ctx.lineTo(sideX + 28, gy); ctx.stroke();
    } else if (glyph === 'lane') {
      ctx.strokeStyle = 'rgba(127,227,208,0.8)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([2, 5]);
      ctx.beginPath(); ctx.moveTo(sideX, gy); ctx.lineTo(sideX + 28, gy); ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = TOKEN.amber;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 13); ctx.lineTo(gx + 6, gy - 4); ctx.lineTo(gx - 6, gy - 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = TOKEN.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(gx, gy + 2, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = TOKEN.clay;
      ctx.beginPath(); ctx.arc(gx, gy + 2, 3, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, label, sideX + 42, legendY, { font: `600 15px ${FONT.ui}`, colour: TOKEN.parchmentDim });
    legendY += 30;
  }
  ctx.strokeStyle = 'rgba(242,165,65,0.45)';
  ctx.beginPath();
  ctx.moveTo(sideX, legendY + 4);
  ctx.lineTo(sideX + 256, legendY + 4);
  ctx.stroke();
  text(ctx, `Anchors secured  ${anchorsDone(state)} of 5`, sideX, legendY + 32, { font: `650 16.5px ${FONT.ui}` });
  text(ctx, `Star-chart fragments  ${state.quest.fragmentsFound} of ${FRAGMENTS.length}`, sideX, legendY + 60, { font: `650 16.5px ${FONT.ui}` });
  text(ctx, `Isles discovered  ${Object.keys(state.quest.discovered).length} of ${ISLES.length}`, sideX, legendY + 88, { font: `650 16.5px ${FONT.ui}` });
  text(ctx, 'M or Esc — close the chart', 1112, 652, {
    font: `600 14.5px ${FONT.ui}`, colour: TOKEN.parchmentDim, align: 'right',
  });
}

function drawDialogue(ctx, state) {
  const dialogue = state.dialogue;
  if (!dialogue) return;
  const npc = dialogue.npc;
  // Lower, slimmer card: the harbour, both speakers' full figures and the
  // crane stay visible above it instead of being swallowed by the panel.
  const x = 210, y = 536, w = 860, h = 150;
  card(ctx, x, y, w, h);
  // Portrait medallion: a designed little character portrait — harbour
  // backdrop, shaped face with shading, wavy hair, gold-trimmed collar with
  // an anchor brooch, and the hat of her trade, in a double-ring frame.
  const px = x + 78, py = y + 75;
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, 52, 0, Math.PI * 2);
  ctx.clip();
  const backdrop = ctx.createLinearGradient(px, py - 52, px, py + 52);
  backdrop.addColorStop(0, '#46608e');
  backdrop.addColorStop(0.55, '#c98a63');
  backdrop.addColorStop(1, '#e8a56b');
  ctx.fillStyle = backdrop;
  ctx.fillRect(px - 52, py - 52, 104, 104);
  // Sun disc and harbour silhouettes behind her: crane jib, mast, rooftops.
  ctx.fillStyle = 'rgba(255, 227, 176, 0.9)';
  ctx.beginPath();
  ctx.arc(px + 30, py - 26, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(38, 44, 74, 0.55)';
  ctx.beginPath();
  ctx.moveTo(px - 52, py + 30);
  ctx.lineTo(px - 38, py + 12); ctx.lineTo(px - 26, py + 22);
  ctx.lineTo(px - 14, py + 8); ctx.lineTo(px - 2, py + 20);
  ctx.lineTo(px + 12, py + 10); ctx.lineTo(px + 26, py + 22);
  ctx.lineTo(px + 40, py + 14); ctx.lineTo(px + 52, py + 26);
  ctx.lineTo(px + 52, py + 52); ctx.lineTo(px - 52, py + 52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(38, 44, 74, 0.7)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px - 40, py + 26); ctx.lineTo(px - 34, py - 22);
  ctx.moveTo(px - 46, py - 26); ctx.lineTo(px - 8, py - 34);
  ctx.moveTo(px + 38, py + 24); ctx.lineTo(px + 38, py - 30);
  ctx.stroke();
  ctx.fillStyle = 'rgba(253, 243, 218, 0.85)';
  ctx.beginPath();
  ctx.moveTo(px + 38, py - 30); ctx.lineTo(px + 38, py + 6); ctx.lineTo(px + 22, py + 6);
  ctx.closePath();
  ctx.fill();
  // Coat with shaded side, gold-trimmed collar and anchor brooch.
  ctx.fillStyle = npc.coat;
  ctx.beginPath();
  ctx.moveTo(px - 42, py + 52);
  ctx.quadraticCurveTo(px - 38, py + 14, px - 15, py + 8);
  ctx.lineTo(px + 15, py + 8);
  ctx.quadraticCurveTo(px + 38, py + 14, px + 42, py + 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.moveTo(px + 6, py + 8);
  ctx.quadraticCurveTo(px + 38, py + 14, px + 42, py + 52);
  ctx.lineTo(px + 12, py + 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f6ead2';
  ctx.beginPath();
  ctx.moveTo(px - 10, py + 8); ctx.lineTo(px + 10, py + 8); ctx.lineTo(px, py + 26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = TOKEN.amber;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(px - 15, py + 8); ctx.lineTo(px, py + 30); ctx.lineTo(px + 15, py + 8);
  ctx.stroke();
  // Anchor brooch at the collar point.
  ctx.strokeStyle = TOKEN.amberBright;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(px, py + 33, 3.4, 0, Math.PI * 2);
  ctx.moveTo(px, py + 36.4); ctx.lineTo(px, py + 46);
  ctx.moveTo(px - 5, py + 40); ctx.lineTo(px + 5, py + 40);
  ctx.moveTo(px - 7, py + 42);
  ctx.quadraticCurveTo(px, py + 50, px + 7, py + 42);
  ctx.stroke();
  // Neck with shadow, then a shaped face: brow, cheek, tapered jaw.
  ctx.fillStyle = '#d99a6e';
  ctx.fillRect(px - 7, py - 4, 14, 15);
  ctx.fillStyle = 'rgba(150, 90, 54, 0.55)';
  ctx.fillRect(px - 7, py - 4, 14, 6);
  const skin = ctx.createLinearGradient(px - 20, py - 40, px + 20, py);
  skin.addColorStop(0, '#f2c79c');
  skin.addColorStop(0.6, '#eebd94');
  skin.addColorStop(1, '#dda878');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(px - 19, py - 34);
  ctx.quadraticCurveTo(px - 21, py - 12, px - 13, py - 1);
  ctx.quadraticCurveTo(px - 6, py + 7, px, py + 7);
  ctx.quadraticCurveTo(px + 6, py + 7, px + 13, py - 1);
  ctx.quadraticCurveTo(px + 21, py - 12, px + 19, py - 34);
  ctx.quadraticCurveTo(px, py - 44, px - 19, py - 34);
  ctx.closePath();
  ctx.fill();
  // Ears with gold studs.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath();
  ctx.ellipse(px - 20, py - 16, 4, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(px + 20, py - 16, 4, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = TOKEN.amberBright;
  ctx.beginPath();
  ctx.arc(px - 20, py - 9, 2.2, 0, Math.PI * 2);
  ctx.arc(px + 20, py - 9, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Wavy hair framing the face, with a sunlit strand.
  const hair = npc.id === 'marisol' ? '#4a2c1e' : '#3a2c22';
  ctx.fillStyle = hair;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(px + side * 13, py - 40);
    ctx.quadraticCurveTo(px + side * 24, py - 30, px + side * 22, py - 14);
    ctx.quadraticCurveTo(px + side * 25, py - 2, px + side * 19, py + 8);
    ctx.quadraticCurveTo(px + side * 15, py - 2, px + side * 16, py - 14);
    ctx.quadraticCurveTo(px + side * 17, py - 28, px + side * 10, py - 36);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(px, py - 36, 20, 11, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(214, 150, 96, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - 15, py - 38);
  ctx.quadraticCurveTo(px - 20, py - 22, px - 18, py - 6);
  ctx.stroke();
  // Eyes with lashes and catchlights, brows, nose shading, lips, blush.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(px + side * 8, py - 19, 4.0, 2.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2415';
    ctx.beginPath();
    ctx.arc(px + side * 8, py - 19, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px + side * 8 - 0.9, py - 20, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2c1e14';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(px + side * 8, py - 19.6, 4.6, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.strokeStyle = hair;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px + side * 13, py - 26);
    ctx.quadraticCurveTo(px + side * 8, py - 29, px + side * 3.5, py - 26.5);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(160, 100, 64, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(px + 1.5, py - 17);
  ctx.quadraticCurveTo(px - 1, py - 11, px + 0.5, py - 9);
  ctx.stroke();
  ctx.fillStyle = '#b45a4a';
  ctx.beginPath();
  ctx.moveTo(px - 7, py - 3.5);
  ctx.quadraticCurveTo(px - 2, py - 6, px, py - 4.2);
  ctx.quadraticCurveTo(px + 2, py - 6, px + 7, py - 3.5);
  ctx.quadraticCurveTo(px, py + 2.4, px - 7, py - 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(232, 131, 107, 0.4)';
  ctx.beginPath();
  ctx.ellipse(px - 14, py - 9, 5.5, 3.6, 0, 0, Math.PI * 2);
  ctx.ellipse(px + 14, py - 9, 5.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Hat by trade: Marisol's tricorn with amber trim and cockade, hood, cap.
  if (npc.hat === 'tricorn') {
    ctx.fillStyle = '#33241c';
    ctx.beginPath();
    ctx.moveTo(px - 21, py - 40);
    ctx.quadraticCurveTo(px - 20, py - 58, px, py - 59);
    ctx.quadraticCurveTo(px + 20, py - 58, px + 21, py - 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 205, 140, 0.20)';
    ctx.beginPath();
    ctx.moveTo(px - 21, py - 40);
    ctx.quadraticCurveTo(px - 20, py - 58, px - 4, py - 59);
    ctx.lineTo(px - 6, py - 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a1d16';
    ctx.beginPath();
    ctx.ellipse(px, py - 40, 36, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = TOKEN.amber;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(px, py - 40, 36, 9.5, 0, Math.PI * 0.06, Math.PI * 0.94);
    ctx.stroke();
    // Cockade: amber rosette with teal heart on the brim.
    ctx.fillStyle = TOKEN.amber;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(px + 25 + Math.cos(a) * 3.6, py - 35 + Math.sin(a) * 3.6, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1f6f66';
    ctx.beginPath();
    ctx.arc(px + 25, py - 35, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (npc.hat === 'hood') {
    ctx.strokeStyle = npc.coat;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(px, py - 18, 25, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
    ctx.strokeStyle = TOKEN.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py - 18, 30, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#4a3a2c';
    ctx.beginPath();
    ctx.arc(px, py - 36, 21, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(px - 21, py - 38, 50, 6);
    ctx.strokeStyle = TOKEN.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 21, py - 32);
    ctx.lineTo(px + 29, py - 32);
    ctx.stroke();
  }
  ctx.restore();
  // Double-ring frame with four rivets.
  ctx.strokeStyle = TOKEN.amber;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(px, py, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 234, 210, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(px, py, 47, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = TOKEN.amberBright;
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(px + Math.cos(a) * 52, py + Math.sin(a) * 52, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, npc.name, x + 156, y + 42, { font: `700 21px ${FONT.display}`, colour: TOKEN.amberBright });
  wrapText(ctx, npc.lines[dialogue.line], x + 156, y + 82, w - 200, 27, { font: `500 19px ${FONT.ui}` });
  const last = dialogue.line >= npc.lines.length - 1;
  text(ctx, last ? 'E — farewell' : `E — continue  (${dialogue.line + 1}/${npc.lines.length})`,
    x + w - 34, y + h - 28, { font: `700 14.5px ${FONT.ui}`, colour: TOKEN.parchmentDim, align: 'right' });
}

function drawPause(ctx, state) {
  dimWorld(ctx, 0.52);
  card(ctx, 440, 196, 400, 328);
  text(ctx, 'Becalmed', VIEW.width / 2, 258, { font: `700 38px ${FONT.display}`, align: 'center' });
  text(ctx, 'The sky waits for you, chart-keeper.', VIEW.width / 2, 296, {
    font: `italic 600 16.5px ${FONT.display}`, colour: TOKEN.parchmentDim, align: 'center',
  });
  button(ctx, state, 'resume', 'Resume the voyage', VIEW.width / 2 - 140, 330, 280, 48, true);
  button(ctx, state, 'help', 'How to play', VIEW.width / 2 - 140, 392, 280, 46, false);
  button(ctx, state, 'restart', 'Restart from Port Saffra', VIEW.width / 2 - 140, 452, 280, 46, false);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function drawComplete(ctx, state) {
  dimWorld(ctx, 0.38);
  card(ctx, 340, 128, 600, 464);
  try { ctx.letterSpacing = '5px'; } catch { /* older canvas */ }
  text(ctx, 'THE CHART HOLDS', VIEW.width / 2 + 3, 196, {
    font: `700 42px ${FONT.display}`, align: 'center',
  });
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas */ }
  wrapText(ctx,
    'Five isles anchored, every sky-route reopened. When the storm season comes, ' +
    'it will find the chart exactly where you left it — true.',
    420, 248, 440, 27, { font: `italic 600 17.5px ${FONT.display}`, align: 'center' });
  const stats = [
    ['Voyage time', formatTime(state.playTime)],
    ['Isles anchored', `${anchorsDone(state)} of 5`],
    ['Star-chart fragments', `${state.quest.fragmentsFound} of ${FRAGMENTS.length}`],
    ['Isles discovered', `${Object.keys(state.quest.discovered).length} of ${ISLES.length}`],
  ];
  let y = 336;
  for (const [label, value] of stats) {
    text(ctx, label, 440, y, { font: `600 16.5px ${FONT.ui}`, colour: TOKEN.parchmentDim });
    text(ctx, value, 840, y, { font: `700 18px ${FONT.ui}`, colour: TOKEN.amberBright, align: 'right' });
    y += 38;
  }
  button(ctx, state, 'sail-on', 'Sail on, chart-keeper', VIEW.width / 2 - 150, 496, 300, 50, true);
  button(ctx, state, 'restart', 'Chart it again', VIEW.width / 2 - 110, 556, 220, 42, false);
}
