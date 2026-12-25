// The voyage: speak to the harbor master, then anchor five drifting isles in
// order before the storm season. Also owns discovery banners, star-chart
// fragments, signposts, dialogue flow and the completion moment.

function createQuest() {
  return {
    stage: 'harbor',          // 'harbor' -> 'anchor' (index walks ANCHOR_ORDER) -> 'done'
    anchorIndex: 0,
    anchored: {},             // isleId -> true
    fragmentsFound: 0,
    discovered: { saffra: true },
    talkedTo: {},
  };
}

function currentObjective(state) {
  const quest = state.quest;
  if (quest.stage === 'harbor') {
    return { title: 'The Drifting Chart', text: 'Speak with Marisol, Harbor Master', target: npcPoint(NPCS[0]), isleId: 'saffra' };
  }
  if (quest.stage === 'anchor') {
    const isle = isleById(ANCHOR_ORDER[quest.anchorIndex]);
    return {
      title: `Anchor ${quest.anchorIndex + 1} of 5`,
      text: `Re-anchor ${isle.name}`,
      target: anchorPoint(isle),
      isleId: isle.id,
    };
  }
  return { title: 'Chart Restored', text: 'Every sky-route holds.', target: null, isleId: null };
}

function anchorsDone(state) {
  return Object.keys(state.quest.anchored).length;
}

// What E would do right now, in priority order. Returns a prompt for the HUD.
function nearestInteraction(state) {
  if (state.riding) return null;
  const hero = state.hero;
  const objective = currentObjective(state);

  if (objective.isleId && state.quest.stage === 'anchor') {
    const isle = isleById(objective.isleId);
    const point = anchorPoint(isle);
    if (dist(hero.x, hero.y, point.x, point.y) < TUNING.interactRadius + 26) {
      return { kind: 'anchor', isle, prompt: `E — anchor ${isle.name}` };
    }
  }
  for (const npc of NPCS) {
    const point = npcPoint(npc);
    if (dist(hero.x, hero.y, point.x, point.y) < TUNING.interactRadius) {
      return { kind: 'npc', npc, prompt: `E — talk to ${npc.name}` };
    }
  }
  for (const sign of SIGNPOSTS) {
    const point = signpostPoint(sign);
    if (dist(hero.x, hero.y, point.x, point.y) < TUNING.interactRadius - 14) {
      return { kind: 'sign', sign, prompt: 'E — read the signpost' };
    }
  }
  return null;
}

function performInteraction(state, interaction) {
  if (!interaction) return;
  if (interaction.kind === 'anchor') anchorIsle(state, interaction.isle);
  else if (interaction.kind === 'npc') startDialogue(state, interaction.npc);
  else if (interaction.kind === 'sign') {
    state.toast = { text: interaction.sign.text, until: state.time + 5.2 };
    state.events.push({ type: 'click' });
  }
}

function anchorIsle(state, isle) {
  const point = anchorPoint(isle);
  state.quest.anchored[isle.id] = true;
  state.quest.anchorIndex++;
  state.cam.shake = 0.55;
  spawnParticles(state, point.x, point.y, 90, { colour: '#ffd27a', speed: 150, size: 6, life: 1.9, rise: 90 });
  spawnParticles(state, point.x, point.y, 46, { colour: '#7fe3d0', speed: 95, size: 5, life: 2.4, rise: 130 });
  state.events.push({ type: 'anchor', isle: isle.id });
  const done = anchorsDone(state);
  if (done >= 5) {
    state.quest.stage = 'done';
    state.banner = { title: isle.name.toUpperCase(), sub: 'The chart holds — every sky-route anchored', until: state.time + 4.6 };
    state.completeAt = state.time + 2.4;
  } else {
    const next = isleById(ANCHOR_ORDER[state.quest.anchorIndex]);
    state.banner = {
      title: `${isle.name.toUpperCase()} ANCHORED`,
      sub: `${done} of 5 — next, ${next.name}. Follow the amber beam or press M.`,
      until: state.time + 4.2,
    };
  }
}

function startDialogue(state, npc) {
  state.mode = 'dialogue';
  state.dialogue = { npc, line: 0 };
  state.events.push({ type: 'blip' });
}

function advanceDialogue(state) {
  const dialogue = state.dialogue;
  if (!dialogue) return;
  dialogue.line++;
  state.events.push({ type: 'blip' });
  if (dialogue.line >= dialogue.npc.lines.length) {
    const npc = dialogue.npc;
    state.dialogue = null;
    state.mode = 'play';
    state.quest.talkedTo[npc.id] = true;
    if (npc.id === 'marisol' && state.quest.stage === 'harbor') {
      state.quest.stage = 'anchor';
      state.banner = {
        title: 'THE DRIFTING CHART',
        sub: 'Anchor Ternwick Meadow — bridge north-west, or sail the open cloud.',
        until: state.time + 4.6,
      };
      state.events.push({ type: 'discovery' });
    }
  }
}

// Per-frame world checks: discovery banners and fragment pickups.
function updateQuests(state) {
  const hero = state.hero;
  for (const isle of ISLES) {
    if (!state.quest.discovered[isle.id]
        && dist(hero.x, hero.y, isle.x, isle.y) < isle.r * TUNING.discoveryRadius) {
      state.quest.discovered[isle.id] = true;
      if (!state.banner || state.banner.until < state.time) {
        state.banner = { title: isle.name.toUpperCase(), sub: isle.blurb, until: state.time + 4.0 };
      }
      state.events.push({ type: 'discovery', isle: isle.id });
    }
  }
  for (const fragment of FRAGMENTS) {
    if (!fragment.taken && dist(hero.x, hero.y, fragment.x, fragment.y) < TUNING.fragmentRadius) {
      fragment.taken = true;
      state.quest.fragmentsFound++;
      spawnParticles(state, fragment.x, fragment.y, 22, { colour: '#ffe9b0', speed: 70, size: 4.5, life: 1.2, rise: 70 });
      state.toast = {
        text: `Star-chart fragment ${state.quest.fragmentsFound} of ${FRAGMENTS.length} — a corner of the old sky, recovered.`,
        until: state.time + 3.4,
      };
      state.events.push({ type: 'fragment' });
    }
  }
}

function resetFragments() {
  for (const fragment of FRAGMENTS) fragment.taken = false;
}
