// Screenshot scenes (?shot=cover|map|harbor|dusk): real game states posed at a
// fixed time so the four dossier images render identically on every capture.
// Each scene is a moment a player genuinely reaches, arranged for the camera.

function applyShot(state, name) {
  state.shot = name;
  state.time = 14.25;
  state.playTime = 372;

  if (name === 'cover') {
    // SAILING, not standing: mid-crossing on the open cloud between Port
    // Saffra (terrain filling the frame bottom, rope bridge to Ternwick on
    // the left) and ONE destination landmark — Vesper Spire large on the
    // horizon right. Hero at the tiller of a big foreground skiff running
    // downwind in the NE wind lane, wake and wind streaks streaming.
    state.mode = 'play';
    state.quest.stage = 'anchor';
    state.quest.anchorIndex = 1; // Ternwick secured, Vesper is the next anchor
    state.quest.anchored = { ternwick: true };
    state.quest.discovered = { saffra: true, ternwick: true, vesper: true };
    state.riding = true;
    // East of Port Saffra, clear of its rim, running north up the wind lane:
    // origin terrain + crane fill the left foreground, Vesper Spire is the
    // one destination landmark on the horizon right of the sail.
    state.skiff.x = 1680; state.skiff.y = 1540;
    state.skiff.heading = 0.19;            // NNE toward Vesper, downwind
    state.skiff.speed = 372;               // under way, wake + streaks showing
    state.skiff.sail = 1;
    state.hero.x = state.skiff.x; state.hero.y = state.skiff.y;
    state.hero.heading = state.skiff.heading;
    state.hero.moving = true;
    state.wind = windInfo(state.skiff.heading);
    state.cam.heading = -0.32;             // camera NNW: origin left, spire right
    state.prompt = null;
  } else if (name === 'map') {
    // Mid-voyage chart: two isles anchored, amber route running to Lumen Falls.
    state.mode = 'map';
    state.quest.stage = 'anchor';
    state.quest.anchorIndex = 2;
    state.quest.anchored = { ternwick: true, vesper: true };
    state.quest.fragmentsFound = 5;
    state.quest.discovered = {
      saffra: true, ternwick: true, vesper: true, lumen: true,
      mistral: true, gullrock: true, sirocco: true,
    };
    state.hero.x = 1490; state.hero.y = 1548; state.hero.heading = -0.5;
    state.skiff.x = 1490; state.skiff.y = 1548; state.skiff.heading = -0.5;
    state.riding = true;
    state.cam.heading = -0.7;
  } else if (name === 'harbor') {
    // A close two-shot, unlike the cover's wide sail: Marisol and the hero
    // large at the same scale under the harbour crane, houses and the dock
    // signpost behind them, terrain filling the frame bottom, far isles
    // only hazy silhouettes. Dialogue card slim at the very bottom.
    state.mode = 'dialogue';
    state.quest.stage = 'harbor';
    const marisol = npcPoint(NPCS[0]);
    state.hero.x = 1290; state.hero.y = 1700;
    state.hero.heading = headingOf(marisol.x - state.hero.x, marisol.y - state.hero.y);
    state.cam.heading = 0.10;
    state.cam.zoom = 1.25;
    state.skiff.x = 1620; state.skiff.y = 1960; state.skiff.heading = -0.30;
    state.dialogue = { npc: NPCS[0], line: 1 };
    state.quest.discovered = { saffra: true };
  } else if (name === 'dusk') {
    // Storm-season dusk on Aurelia Crown, the fifth and final anchor secured.
    state.mode = 'play';
    state.skyMode = 'dusk';
    state.quest.stage = 'done';
    state.quest.anchorIndex = 5;
    state.quest.anchored = {
      ternwick: true, vesper: true, lumen: true, brinewatch: true, aurelia: true,
    };
    state.quest.fragmentsFound = 10;
    state.quest.discovered = {
      saffra: true, ternwick: true, vesper: true, lumen: true,
      brinewatch: true, aurelia: true, sirocco: true, mistral: true,
    };
    // Hero stands clear west of the Aurelia signpost (1420,470) so no
    // board crosses her body or legs.
    state.hero.x = 1306; state.hero.y = 436;
    state.hero.heading = 0.10;
    state.skiff.x = 1664; state.skiff.y = 572;
    state.skiff.heading = -0.5;
    state.cam.heading = 0.06;
    state.banner = {
      title: 'AURELIA CROWN ANCHORED',
      sub: '5 of 5 — every sky-route holds. The chart is true again.',
      until: state.time + 4.2,
    };
  }
}
