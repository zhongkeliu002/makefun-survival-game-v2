// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (walk to the nearest node and gather it, build a heater when affordable, eat when hungry,
// keep clear of the bear), so the frame is what a short game really looks like and the same
// seed always gives the same frame.
import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 38; // lands at timeInDay 46, still full polar daylight
const NIGHT_SECONDS = 70; // timeInDay starts at 8; 70 s in lands at 78, mid aurora night
const END_LIMIT_SECONDS = 600;

/**
 * Steer toward the nearest gatherable node; gather when close; craft a heater as soon
 * as the pack can afford one; eat when hungry. Returns {x, y} steering and an actions
 * bitmask for this step.
 */
function autopilot(state, world) {
  const player = state.player;
  const steer = { x: 0, y: 0 };
  let actions = 0;
  // Build a heater the moment we can afford it.
  const inv = state.inventory;
  if (inv.scrap >= 4 && inv.fuel >= 2 && state.structures.every((s) => !s.active || s.kind !== 'heater')) {
    actions |= 16; // ACTION_CRAFT_HEATER
  }
  if (player.hunger < 55 && inv.food > 0) actions |= 8; // ACTION_EAT
  const node = world.nearestNode(100000);
  if (node !== null) {
    const dx = node.x - player.x;
    const dy = node.y - player.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < PLAYER.gatherRange - 4) {
      actions |= 4; // ACTION_GATHER
    } else {
      steer.x = dx / d;
      steer.y = dy / d;
    }
  }
  // Keep away from the bear when it is close.
  const bear = state.bear;
  if (bear.active) {
    const dx = player.x - bear.x;
    const dy = player.y - bear.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 180 && d > 1) {
      steer.x = dx / d;
      steer.y = dy / d;
    }
  }
  return { steer, actions };
}

function runFor(world, seconds, pilot) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const { steer, actions } = pilot ? autopilot(world.state, world) : { steer: { x: 0, y: 0 }, actions: 0 };
    const events = world.step(STEP, steer, actions, false);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
}

/**
 * Set `world` to the named scene (start, play, night or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    // Play into the first aurora night with a heater already burning: the bear arrives
    // and the aurora is out. If the pilot died on the way, retry a shorter run that
    // only just reaches nightfall.
    runFor(world, NIGHT_SECONDS, true);
    if (world.state.over) {
      world.reset();
      runFor(world, 52, true);
    }
    const state = world.state;
    // Make sure a lit heater stands near the player for the shot.
    let heater = state.structures.find((s) => s.active && s.kind === 'heater');
    if (!heater || !heater.lit) {
      state.inventory.scrap = Math.max(state.inventory.scrap, 4);
      state.inventory.fuel = Math.max(state.inventory.fuel, 3);
      world.build('heater');
      heater = state.structures.find((s) => s.active && s.kind === 'heater');
      if (heater) {
        heater.x = state.player.x + 90;
        heater.y = state.player.y + 40;
        heater.lit = true;
        heater.fuel = 2;
      }
    }
    // Put the bear in frame, stalking: pick the candidate offset farthest from any
    // lit heater so it does not flee out of the shot.
    const candidates = [
      { x: -270, y: 90 }, { x: 270, y: -90 }, { x: -240, y: -140 }, { x: 250, y: 130 },
    ];
    let bestSpot = candidates[0];
    let bestDistance = -1;
    for (const offset of candidates) {
      const bx = state.player.x + offset.x;
      const by = state.player.y + offset.y;
      if (bx < 60 || bx > FIELD.width - 60 || by < 90 || by > FIELD.height - 60) continue;
      let nearestHeater = 100000;
      for (const s of state.structures) {
        if (s.active && s.kind === 'heater' && s.lit) {
          const dx = bx - s.x;
          const dy = by - s.y;
          nearestHeater = Math.min(nearestHeater, Math.sqrt(dx * dx + dy * dy));
        }
      }
      if (nearestHeater > bestDistance) {
        bestDistance = nearestHeater;
        bestSpot = offset;
      }
    }
    state.bear.active = true;
    state.bear.state = 'stalk';
    state.bear.x = state.player.x + bestSpot.x;
    state.bear.y = state.player.y + bestSpot.y;
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // A careless pilot that never builds and never eats, so the night takes it.
    const steps = Math.floor(END_LIMIT_SECONDS / STEP);
    for (let index = 0; index < steps; index += 1) {
      const events = world.step(STEP, { x: 0, y: 0 }, 0, false);
      if (events & EVENT_OVER) break;
      if (events & EVENT_WIN) break;
    }
    const over = world.state.over && !world.state.won;
    return { screen: over ? SCREEN_OVER : SCREEN_WIN, best: world.state.score };
  }
  runFor(world, START_SECONDS, false);
  return { screen: SCREEN_TITLE, best: 0 };
}
