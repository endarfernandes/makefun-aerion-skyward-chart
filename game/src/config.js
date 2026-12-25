// AERION: Skyward Chart — shared constants, palette and tuning.
// One type system (system font), five colour tokens, used by every screen.

// Horizon sits a touch lower than a diorama framing: more sky above, the
// near terrain filling the frame bottom, far isles sinking into haze.
const VIEW = { width: 1280, height: 720, horizon: 306 };
const WORLD = { width: 2800, height: 2000 };

// Broadcast tokens: deep sky ink, parchment, amber accent, teal secondary, clay.
const TOKEN = {
  ink: '#14213d',
  inkSoft: 'rgba(16, 27, 48, 0.78)',
  parchment: '#f6ead2',
  parchmentDim: 'rgba(246, 234, 210, 0.72)',
  amber: '#f2a541',
  amberBright: '#ffd27a',
  teal: '#2a9d8f',
  tealBright: '#7fe3d0',
  clay: '#c96f4a',
};

const FONT = {
  display: 'Georgia, "Times New Roman", serif',
  ui: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
};

// Two sky moods: the golden-hour charting day and the storm-season dusk.
const SKIES = {
  golden: {
    top: '#27406e', mid: '#5f7fa8', low: '#e8a56b', horizonGlow: '#ffd9a0',
    sun: '#fff3cf', sunHalo: 'rgba(255, 190, 110, 0.55)',
    // Cream/amber crowns over mauve shadow bellies: the golden cloud sea
    // must read as layered cloud, never as a flat sheet of desert sand.
    cloudLit: '#ffe9c4', cloudMid: '#eebd8d', cloudShadow: '#a97a72',
    seaTop: '#f2d3a4', seaBottom: '#5f5178', haze: 'rgba(246, 199, 148, ',
    silhouette: '#4a5578', starAlpha: 0.25,
  },
  dusk: {
    top: '#191b3d', mid: '#453a6e', low: '#b85c5e', horizonGlow: '#ff9e6b',
    sun: '#ffd9b0', sunHalo: 'rgba(255, 130, 90, 0.5)',
    cloudLit: '#e8b7a5', cloudMid: '#a97a86', cloudShadow: '#57496b',
    seaTop: '#c98d84', seaBottom: '#37304f', haze: 'rgba(198, 130, 128, ',
    silhouette: '#2c2a4e', starAlpha: 0.8,
  },
};

const TUNING = {
  walkSpeed: 168,          // world units per second on foot
  sprintSpeed: 268,
  turnRate: 4.3,           // radians per second the hero swings to a heading
  cameraTurnRate: 1.15,    // how lazily the camera settles behind the hero
  cameraDistance: 296,     // ground distance from camera to hero (pulled back: hero reads smaller against the isles, terrain fills the frame bottom)
  staminaMax: 100,
  staminaDrain: 26,
  staminaRegen: 17,
  skiffThrust: 385,
  skiffMaxSpeed: 430,
  skiffTurnRate: 1.5,
  skiffDrag: 0.55,         // fraction of speed kept per second at full sail drag
  interactRadius: 92,
  fragmentRadius: 46,
  discoveryRadius: 1.02,   // times the isle radius
};

// The prevailing sky-wind: a steady lane blowing toward the north-east, the
// direction the whole voyage pulls. Sailing with it is measurably faster,
// tacking against it measurably slower — route choice has a consequence.
const WIND = {
  heading: 0.45,           // direction the wind blows TOWARD (NE), heading convention
  label: 'NE',
  thrustBoost: 0.45,       // ±45% sail thrust at full alignment
  speedBoost: 0.22,        // ±22% top speed at full alignment
};

function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }

// Smallest signed angle from a to b, in (-PI, PI].
function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Deterministic pseudo-random in [0,1) from an integer seed: decor never flickers.
function seeded(seed) {
  let n = (seed * 2654435761) >>> 0;
  n = (n ^ (n >> 15)) >>> 0;
  n = (n * 2246822519) >>> 0;
  return ((n ^ (n >> 13)) >>> 0) / 4294967296;
}
