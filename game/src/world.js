// The chart itself: nine named sky-isles over a cloud sea, rope bridges between
// some of them, open cloud gaps for the skiff between the rest. North is -y, so
// the whole voyage pulls toward the horizon. All layout data lives here.

// Classic scripts loaded in order by index.html (config first), so the game
// runs identically from file:// and from any static HTTP server.
const ISLES = [
  { id: 'saffra',    name: 'Port Saffra',     x: 1400, y: 1710, r: 305, zone: 'harbor', landmark: 'crane',
    blurb: 'Home harbour of the chart-keepers. Saffron sails, cedar planks, gulls.' },
  { id: 'mistral',   name: 'Mistral Cay',     x: 690,  y: 1490, r: 185, zone: 'sand',   landmark: 'arch',
    blurb: 'A wind-scoured sand cay. The gulls own it; chart fragments wash up here.' },
  { id: 'gullrock',  name: 'Gullrock',        x: 2160, y: 1480, r: 175, zone: 'rock',   landmark: 'arch',
    blurb: 'One grey tooth of rock, loud with gulls, good for a quiet fragment hunt.' },
  { id: 'ternwick',  name: 'Ternwick Meadow', x: 1040, y: 1260, r: 265, zone: 'meadow', landmark: 'windmill', anchor: true,
    blurb: 'Miller’s meadow. Its windmill has turned for the sky-routes for a century.' },
  { id: 'vesper',    name: 'Vesper Spire',    x: 1760, y: 1130, r: 245, zone: 'rock',   landmark: 'spire', anchor: true,
    blurb: 'The bell-spire that marks the eastern crossing. Visible from everywhere.' },
  { id: 'lumen',     name: 'Lumen Falls',     x: 1230, y: 800,  r: 270, zone: 'meadow', landmark: 'waterfall', anchor: true,
    blurb: 'A river that pours off the world’s edge and rains on the clouds below.' },
  { id: 'sirocco',   name: 'Sirocco Shelf',   x: 2200, y: 680,  r: 260, zone: 'sand',   landmark: 'arch',
    blurb: 'Warm sand terraces and old route-stones. The fast skiff lane runs past it.' },
  { id: 'brinewatch',name: 'Brinewatch Pines',x: 640,  y: 600,  r: 275, zone: 'pine',   landmark: 'observatory', anchor: true,
    blurb: 'Pine-dark isle of the star-watchers. Their dome charts the storm season.' },
  { id: 'aurelia',   name: 'Aurelia Crown',   x: 1420, y: 300,  r: 325, zone: 'meadow', landmark: 'crown', anchor: true,
    blurb: 'The crown of the chart. Anchor her, and every sky-route holds for winter.' },
];

function isleById(id) { return ISLES.find((isle) => isle.id === id); }

// One shared coastline per isle: seeded harmonics give every isle a lobed,
// irregular rim (never a plain disc), and the SAME ring shapes the in-world
// terrain, the cliff edge and the chart coastline, so map matches world.
const ISLE_RIM_STEPS = 16;
function isleRimAngle(isle, i) {
  return i / ISLE_RIM_STEPS * Math.PI * 2 + seeded(isle.x + isle.y) * 0.3;
}
function isleRimWobble(isle, i) {
  const angle = isleRimAngle(isle, i);
  const phaseA = seeded(isle.x * 5 + isle.y) * Math.PI * 2;
  const phaseB = seeded(isle.x + isle.y * 7) * Math.PI * 2;
  return 1
    + Math.sin(angle * 3 + phaseA) * 0.075
    + Math.sin(angle * 5 + phaseB) * 0.045
    + (seeded(isle.x * 3 + isle.y + i * 29) - 0.5) * 0.085;
}

// Rope bridges: walkable, safe, slower. Everything not bridged is a skiff crossing.
const BRIDGES = [
  { a: 'saffra', b: 'ternwick' },
  { a: 'ternwick', b: 'lumen' },
  { a: 'vesper', b: 'sirocco' },
  { a: 'lumen', b: 'brinewatch' },
  { a: 'brinewatch', b: 'aurelia' },
];

// Suggested skiff lanes, drawn dotted on the chart (the open cloud is free sailing).
const SKIFF_LANES = [
  { a: 'saffra', b: 'vesper' },
  { a: 'saffra', b: 'mistral' },
  { a: 'saffra', b: 'gullrock' },
  { a: 'ternwick', b: 'vesper' },
  { a: 'lumen', b: 'aurelia' },
  { a: 'sirocco', b: 'aurelia' },
];

const ANCHOR_ORDER = ['ternwick', 'vesper', 'lumen', 'brinewatch', 'aurelia'];

const NPCS = [
  { id: 'marisol', name: 'Harbor Master Marisol', isle: 'saffra', dx: -158, dy: -96, coat: '#8a3b4d', hat: 'tricorn',
    lines: [
      'Chart-keeper. The storm season is six weeks out, and five isles are drifting off their moorings.',
      'Take my skiff — she’s moored at the south dock. Bridges where they stand, open cloud where they don’t.',
      'Anchor Ternwick first, then follow the amber beams: Vesper, Lumen, Brinewatch, and Aurelia Crown last.',
      'Press M for your chart. The amber line always shows the next anchor. Fair winds, cartographer.',
    ] },
  { id: 'pell', name: 'Miller Pell', isle: 'ternwick', dx: 90, dy: 60, coat: '#5d6e46', hat: 'cap',
    lines: ['Mind the blades, chart-keeper. When Ternwick drifts, my flour ends up in the clouds.',
            'Anchor pylon’s by the mill. Stand close and press E — the crystal does the rest.'] },
  { id: 'sister', name: 'Sister Vesper', isle: 'vesper', dx: -80, dy: 70, coat: '#4a4e7a', hat: 'hood',
    lines: ['The spire bell rings when an isle is lost. It has rung four times this month.',
            'Anchor us, and I will ring it once for joy instead.'] },
  { id: 'tova', name: 'Tova of the Falls', isle: 'lumen', dx: 110, dy: 40, coat: '#2a7d8f', hat: 'cap',
    lines: ['The falls pour a river into the sky. On calm days you can hear it land, far below.',
            'Fragments of the old star-chart turn up in the pool. Help yourself.'] },
  { id: 'orun', name: 'Star-Watcher Orun', isle: 'brinewatch', dx: 80, dy: 90, coat: '#33395e', hat: 'hood',
    lines: ['I have charted the storm’s edge for forty years. It has never come this close.',
            'Aurelia Crown is the keystone. Anchor her and the whole chart holds.'] },
];

const SIGNPOSTS = [
  // At the dock junction east of the crane, where a new arrival reads it.
  { isle: 'saffra', dx: 150, dy: 90, text: 'PORT SAFFRA — bridges north-west to Ternwick. Skiff dock south. Chart office: Marisol.' },
  { isle: 'ternwick', dx: -60, dy: 130, text: 'TERNWICK MEADOW — bridge north to Lumen Falls. Open cloud east to Vesper Spire (skiff).' },
  { isle: 'vesper', dx: 60, dy: 120, text: 'VESPER SPIRE — bridge north-east to Sirocco Shelf. No bridge home: sail, or walk the long way.' },
  { isle: 'lumen', dx: -40, dy: 150, text: 'LUMEN FALLS — bridge west to Brinewatch Pines. Skiff lane north to Aurelia Crown.' },
  { isle: 'brinewatch', dx: 30, dy: 140, text: 'BRINEWATCH PINES — the high bridge runs north-east to Aurelia Crown. Mind the wind.' },
  { isle: 'aurelia', dx: 0, dy: 170, text: 'AURELIA CROWN — end of the chart. Anchor her before the storm season.' },
  { isle: 'mistral', dx: 0, dy: 80, text: 'MISTRAL CAY — nothing here but gulls and whatever the wind dropped.' },
  { isle: 'sirocco', dx: -50, dy: 120, text: 'SIROCCO SHELF — old route-stones. The fast lane to Aurelia sails north-west.' },
];

// Twelve star-chart fragments: a reason to leave the quest line and explore.
const FRAGMENTS = [
  { isle: 'mistral', dx: -60, dy: -40 }, { isle: 'mistral', dx: 90, dy: 60 },
  { isle: 'gullrock', dx: 20, dy: -70 }, { isle: 'gullrock', dx: -80, dy: 50 },
  { isle: 'ternwick', dx: -170, dy: -90 }, { isle: 'vesper', dx: 140, dy: -60 },
  { isle: 'lumen', dx: -150, dy: 90 }, { isle: 'lumen', dx: 60, dy: -160 },
  { isle: 'sirocco', dx: 120, dy: -110 }, { isle: 'sirocco', dx: -140, dy: 70 },
  { isle: 'brinewatch', dx: -180, dy: -60 }, { isle: 'aurelia', dx: -210, dy: 60 },
].map((f, i) => {
  const isle = isleById(f.isle);
  return { id: i, isle: f.isle, x: isle.x + f.dx, y: isle.y + f.dy, taken: false };
});

function anchorPoint(isle) { return { x: isle.x + isle.r * 0.34, y: isle.y + isle.r * 0.30 }; }
function landmarkPoint(isle) { return { x: isle.x - isle.r * 0.12, y: isle.y - isle.r * 0.18 }; }
function npcPoint(npc) { const i = isleById(npc.isle); return { x: i.x + npc.dx, y: i.y + npc.dy }; }
function signpostPoint(sign) { const i = isleById(sign.isle); return { x: i.x + sign.dx, y: i.y + sign.dy }; }

// Bridge deck endpoints sit at each isle's rim, aimed at the other isle.
function bridgeEnds(bridge) {
  const a = isleById(bridge.a), b = isleById(bridge.b);
  const d = dist(a.x, a.y, b.x, b.y) || 1;
  const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
  return {
    ax: a.x + ux * a.r * 0.82, ay: a.y + uy * a.r * 0.82,
    bx: b.x - ux * b.r * 0.82, by: b.y - uy * b.r * 0.82,
  };
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1);
  return dist(px, py, ax + vx * t, ay + vy * t);
}

// On foot you need ground: an isle disc or a bridge deck. The skiff needs neither.
function isWalkable(x, y) {
  for (const isle of ISLES) if (dist(x, y, isle.x, isle.y) < isle.r * 0.97) return true;
  for (const bridge of BRIDGES) {
    const e = bridgeEnds(bridge);
    if (distanceToSegment(x, y, e.ax, e.ay, e.bx, e.by) < 34) return true;
  }
  return false;
}

function nearestIsle(x, y) {
  let best = null, bestD = Infinity;
  for (const isle of ISLES) {
    const d = dist(x, y, isle.x, isle.y) - isle.r;
    if (d < bestD) { bestD = d; best = isle; }
  }
  return { isle: best, edgeDistance: bestD };
}

// Deterministic decoration per isle: trees, rocks, houses, flowers, path stones.
// Generated once from seeds so the world is identical every visit.
function buildDecor() {
  const decor = [];
  ISLES.forEach((isle, ii) => {
    const count = Math.round(isle.r / 9);
    for (let i = 0; i < count; i++) {
      const s = ii * 1000 + i * 17;
      const angle = seeded(s) * Math.PI * 2;
      const radius = (0.25 + seeded(s + 1) * 0.68) * isle.r;
      const x = isle.x + Math.cos(angle) * radius;
      const y = isle.y + Math.sin(angle) * radius;
      const lm = landmarkPoint(isle);
      if (dist(x, y, lm.x, lm.y) < isle.r * 0.30) continue;      // keep the landmark clearing
      if (isle.id === 'saffra' && x > 1180 && x < 1620 && y > 1640) continue; // spawn + dock clearing
      if (isle.anchor && dist(x, y, anchorPoint(isle).x, anchorPoint(isle).y) < 70) continue;
      const roll = seeded(s + 2);
      let kind = 'tuft';
      if (isle.zone === 'pine') kind = roll < 0.72 ? 'pine' : roll < 0.88 ? 'rock' : 'tuft';
      else if (isle.zone === 'meadow') kind = roll < 0.34 ? 'tree' : roll < 0.48 ? 'rock' : roll < 0.72 ? 'flowers' : 'tuft';
      else if (isle.zone === 'sand') kind = roll < 0.30 ? 'palm' : roll < 0.55 ? 'rock' : 'tuft';
      else if (isle.zone === 'rock') kind = roll < 0.55 ? 'rock' : roll < 0.75 ? 'pine' : 'tuft';
      else if (isle.zone === 'harbor') kind = roll < 0.17 ? 'house' : roll < 0.32 ? 'crate' : roll < 0.55 ? 'tree' : 'tuft';
      decor.push({ kind, x, y, seed: s, size: 0.75 + seeded(s + 3) * 0.7, isle: isle.id });
    }
  });
  // Port Saffra's fixed harbour buildings: the chart office east of the
  // crane and a warehouse by the dock junction — always there, always
  // readable, not left to the decor dice.
  decor.push({ kind: 'house', x: 1492, y: 1592, seed: 7001, size: 1.25, isle: 'saffra' });
  decor.push({ kind: 'house', x: 1562, y: 1614, seed: 7002, size: 1.0, isle: 'saffra' });
  decor.push({ kind: 'crate', x: 1448, y: 1768, seed: 7003, size: 1.15, isle: 'saffra' });
  decor.push({ kind: 'crate', x: 1536, y: 1836, seed: 7004, size: 1.0, isle: 'saffra' });
  return decor;
}

// Cloud-sea puffs scattered over (and beyond) the whole chart, for the render.
function buildClouds() {
  const clouds = [];
  for (let i = 0; i < 340; i++) {
    clouds.push({
      x: -700 + seeded(i * 31 + 5) * 4200,
      y: -800 + seeded(i * 31 + 6) * 3400,
      r: 90 + seeded(i * 31 + 7) * 210,
      drift: 4 + seeded(i * 31 + 8) * 9,
      seed: i,
    });
  }
  return clouds;
}
