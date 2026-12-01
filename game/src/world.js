// The game's rules and state, with no drawing and no browser in it: a polar researcher at an
// isolated Arctic station, gathering ice, fuel, scrap and food, keeping warm and fed through
// polar days and aurora nights, building a heater, a snow windbreak and a rescue beacon, while
// blizzards roll in and a polar bear hunts after dark. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.
import {
  BEAR, BLIZZARD, CRAFT, DAY_LENGTH, DAYLIGHT, FIELD, NODE, PLAYER, STATION, VITALS, WIN_DAYS,
} from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_CRAFT = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_EAT = 32;
export const EVENT_BEAR = 64;
export const EVENT_BLIZZARD = 128;

function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const player = {
    x: STATION.x, y: STATION.y + STATION.radius + 46,
    radius: PLAYER.radius, facing: 1, moving: false,
    health: VITALS.healthMax, hunger: VITALS.hungerMax, warmth: VITALS.warmthMax,
    hurtFlash: 0, gatherCooldown: 0,
  };
  // Fixed pool of nodes, allocated once.
  const nodes = [];
  for (let index = 0; index < NODE.count; index += 1) {
    nodes.push({ kind: 'ice', x: 0, y: 0, amount: 0, respawn: 0, active: false });
  }
  // Fixed pool of built structures, allocated once.
  const structures = [];
  for (let index = 0; index < 12; index += 1) {
    structures.push({ kind: '', x: 0, y: 0, fuel: 0, lit: false, active: false });
  }
  const bear = {
    x: -100, y: -100, active: false, state: 'gone',
    attackTimer: 0, growlTimer: 0, angle: 0,
  };
  const state = {
    player, nodes, structures, bear,
    inventory: { ice: 0, fuel: 0, scrap: 0, food: 2 },
    score: 0, day: 1, timeInDay: 0, elapsed: 0,
    blizzard: false, blizzardTimer: 0, blizzardNext: 30,
    gathered: 0, built: 0, eaten: 0, bearsScared: 0,
    message: '', messageTimer: 0,
    moveTarget: null,
    flakes: [],
    drifts: [],
    over: false, won: false,
  };
  for (let index = 0; index < 90; index += 1) {
    state.flakes.push({ x: random() * FIELD.width, y: random() * FIELD.height, speed: 22 + random() * 30, size: 1 + random() * 2.2, drift: random() * 6.28 });
  }
  for (let index = 0; index < 26; index += 1) {
    state.drifts.push({ x: random() * FIELD.width, y: 60 + random() * (FIELD.height - 120), rx: 26 + random() * 60, ry: 8 + random() * 14 });
  }

  function isNight() {
    return state.timeInDay >= DAYLIGHT;
  }

  function randomNodeSpot(node) {
    // Keep nodes out of the station's footprint and off the screen edges.
    for (let tries = 0; tries < 12; tries += 1) {
      const x = 50 + random() * (FIELD.width - 100);
      const y = 70 + random() * (FIELD.height - 130);
      if (distance(x, y, STATION.x, STATION.y) > STATION.radius + 40) {
        node.x = x;
        node.y = y;
        return;
      }
    }
    node.x = 80 + random() * (FIELD.width - 160);
    node.y = 90 + random() * (FIELD.height - 180);
  }

  function reset() {
    player.x = STATION.x;
    player.y = STATION.y + STATION.radius + 46;
    player.facing = 1;
    player.moving = false;
    player.health = VITALS.healthMax;
    player.hunger = VITALS.hungerMax;
    player.warmth = VITALS.warmthMax;
    player.hurtFlash = 0;
    player.gatherCooldown = 0;
    for (let index = 0; index < nodes.length; index += 1) {
      const node = nodes[index];
      node.kind = NODE.kinds[index % NODE.kinds.length];
      node.amount = NODE.amount;
      node.respawn = 0;
      node.active = true;
      randomNodeSpot(node);
    }
    for (const structure of structures) {
      structure.active = false;
      structure.kind = '';
      structure.fuel = 0;
      structure.lit = false;
    }
    bear.active = false;
    bear.state = 'gone';
    bear.x = -100;
    bear.y = -100;
    bear.attackTimer = 0;
    state.inventory.ice = 0;
    state.inventory.fuel = 0;
    state.inventory.scrap = 0;
    state.inventory.food = 2;
    state.score = 0;
    state.day = 1;
    state.timeInDay = 8; // start mid-morning of day 1
    state.elapsed = 0;
    state.blizzard = false;
    state.blizzardTimer = 0;
    state.blizzardNext = BLIZZARD.minGap + random() * (BLIZZARD.maxGap - BLIZZARD.minGap);
    state.gathered = 0;
    state.built = 0;
    state.eaten = 0;
    state.bearsScared = 0;
    state.message = 'Day 1 — gather supplies before the aurora night.';
    state.messageTimer = 6;
    state.moveTarget = null;
    state.over = false;
    state.won = false;
  }

  function setMessage(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function nearestNode(maxRange) {
    let best = null;
    let bestDistance = maxRange;
    for (const node of nodes) {
      if (!node.active || node.amount <= 0) continue;
      const d = distance(player.x, player.y, node.x, node.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = node;
      }
    }
    return best;
  }

  function nearestHeater(maxRange) {
    let best = null;
    let bestDistance = maxRange;
    for (const structure of structures) {
      if (!structure.active || structure.kind !== 'heater') continue;
      const d = distance(player.x, player.y, structure.x, structure.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = structure;
      }
    }
    return best;
  }

  function warmthSources() {
    // Returns warmth per second gained from the best nearby heat source, and whether
    // the player is sheltered from the blizzard.
    let warmth = 0;
    let sheltered = false;
    for (const structure of structures) {
      if (!structure.active) continue;
      const d = distance(player.x, player.y, structure.x, structure.y);
      if (structure.kind === 'heater' && structure.lit && d < CRAFT.heater.glow) warmth = Math.max(warmth, VITALS.warmthNearHeater);
      if (structure.kind === 'windbreak' && d < CRAFT.windbreak.glow) {
        warmth = Math.max(warmth, VITALS.warmthNearWindbreak);
        sheltered = true;
      }
    }
    if (distance(player.x, player.y, STATION.x, STATION.y) < STATION.radius + 30) {
      warmth = Math.max(warmth, VITALS.warmthNearStation);
      sheltered = true;
    }
    return { warmth, sheltered };
  }

  function canAfford(recipe) {
    const inv = state.inventory;
    return inv.ice >= recipe.ice && inv.fuel >= recipe.fuel && inv.scrap >= recipe.scrap;
  }

  function pay(recipe) {
    const inv = state.inventory;
    inv.ice -= recipe.ice;
    inv.fuel -= recipe.fuel;
    inv.scrap -= recipe.scrap;
  }

  function freeStructure() {
    for (const structure of structures) if (!structure.active) return structure;
    return null;
  }

  function build(kind) {
    const recipe = CRAFT[kind];
    if (!canAfford(recipe)) {
      setMessage(`Need ${recipe.scrap} scrap, ${recipe.fuel} fuel, ${recipe.ice} ice for a ${recipe.name}.`, 3);
      return 0;
    }
    const slot = freeStructure();
    if (slot === null) {
      setMessage('No room to build more here.', 3);
      return 0;
    }
    pay(recipe);
    slot.active = true;
    slot.kind = kind;
    // Build just ahead of the player so it never lands on top of them.
    slot.x = clamp(player.x + player.facing * 44, 40, FIELD.width - 40);
    slot.y = clamp(player.y + 30, 80, FIELD.height - 40);
    slot.fuel = kind === 'heater' ? 2 : 0;
    slot.lit = kind === 'heater';
    state.built += 1;
    state.score += 60;
    if (kind === 'heater') setMessage('Heater built and burning — its glow keeps you warm and scares the bear.', 4);
    else if (kind === 'windbreak') setMessage('Snow windbreak built — shelter from the blizzard wind.', 4);
    else setMessage('Rescue beacon built — the helicopter will find you at dawn.', 4);
    return EVENT_CRAFT;
  }

  function gather() {
    if (player.gatherCooldown > 0) return 0;
    // Refuelling a cold heater takes priority over gathering a node.
    const heater = nearestHeater(PLAYER.gatherRange + 14);
    if (heater !== null && !heater.lit && state.inventory.fuel > 0) {
      state.inventory.fuel -= 1;
      heater.fuel += 1;
      heater.lit = true;
      player.gatherCooldown = 0.4;
      setMessage('Heater refuelled — the flame is back.', 3);
      return EVENT_GATHER;
    }
    const node = nearestNode(PLAYER.gatherRange);
    if (node === null) return 0;
    player.gatherCooldown = 0.35;
    node.amount -= 1;
    const kind = node.kind;
    state.inventory[kind] += kind === 'ice' ? 2 : 1;
    state.gathered += 1;
    state.score += 3;
    if (node.amount <= 0) {
      node.active = false;
      node.respawn = NODE.respawn;
    }
    if (kind === 'ice') setMessage('Chipped polar ice (+2). Ice builds windbreaks.', 2);
    else if (kind === 'fuel') setMessage('Salvaged a fuel drum (+1). Fuel feeds heaters and the beacon.', 2);
    else if (kind === 'scrap') setMessage('Collected scrap metal (+1). Scrap builds everything.', 2);
    else setMessage('Found a ration crate (+1 food). Press F to eat.', 2);
    return EVENT_GATHER;
  }

  function eat() {
    if (state.inventory.food <= 0) {
      setMessage('No food left — search the ration crates.', 3);
      return 0;
    }
    if (player.hunger >= VITALS.hungerMax) {
      setMessage('Already full.', 2);
      return 0;
    }
    state.inventory.food -= 1;
    player.hunger = clamp(player.hunger + VITALS.eatRestore, 0, VITALS.hungerMax);
    state.eaten += 1;
    state.score += 5;
    setMessage('Ate a ration. Warm food, cold hands.', 2);
    return EVENT_EAT;
  }

  function spawnBear() {
    bear.active = true;
    bear.state = 'roam';
    // Come in from the dark edge farthest from the player.
    const fromLeft = player.x > FIELD.width / 2;
    bear.x = fromLeft ? 30 : FIELD.width - 30;
    bear.y = 90 + random() * (FIELD.height - 180);
    bear.attackTimer = 0;
    bear.growlTimer = 0;
    setMessage('Something big is moving in the dark… a polar bear!', 4);
  }

  function updateBear(dt) {
    if (!bear.active) return 0;
    let events = 0;
    const d = distance(bear.x, bear.y, player.x, player.y);
    // A lit heater's glow drives the bear off.
    let scared = false;
    for (const structure of structures) {
      if (structure.active && structure.kind === 'heater' && structure.lit
        && distance(bear.x, bear.y, structure.x, structure.y) < BEAR.scareRange) {
        scared = true;
        break;
      }
    }
    if (scared) {
      if (bear.state !== 'flee') {
        bear.state = 'flee';
        state.bearsScared += 1;
        state.score += 15;
        setMessage('The bear backs away from the heater glow.', 3);
        events |= EVENT_BEAR;
      }
    } else if (d < BEAR.senseRange) {
      bear.state = 'stalk';
    } else if (bear.state === 'stalk') {
      bear.state = 'roam';
    }

    let speed = 0;
    let tx = bear.x;
    let ty = bear.y;
    if (bear.state === 'stalk') {
      speed = BEAR.speedStalk;
      tx = player.x;
      ty = player.y;
    } else if (bear.state === 'flee') {
      speed = BEAR.speedRoam * 1.6;
      tx = bear.x < FIELD.width / 2 ? -60 : FIELD.width + 60;
      ty = bear.y;
    } else {
      speed = BEAR.speedRoam;
      tx = player.x;
      ty = player.y;
      // Roaming bears wander in a slow arc rather than beelining for the player.
      tx = bear.x + Math.cos(bear.angle) * 100;
      ty = bear.y + Math.sin(bear.angle) * 60;
      bear.angle += dt * 0.25;
    }
    const dx = tx - bear.x;
    const dy = ty - bear.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 1) {
      bear.x += (dx / len) * speed * dt;
      bear.y += (dy / len) * speed * dt;
    }
    if (bear.state === 'flee' && (bear.x < -40 || bear.x > FIELD.width + 40)) {
      bear.active = false;
      bear.state = 'gone';
      return events;
    }
    bear.attackTimer = Math.max(0, bear.attackTimer - dt);
    bear.growlTimer = Math.max(0, bear.growlTimer - dt);
    if (bear.state === 'stalk' && d < 260 && bear.growlTimer === 0) {
      bear.growlTimer = 3;
      events |= EVENT_BEAR;
    }
    if (d < BEAR.attackRange + player.radius && bear.attackTimer === 0 && player.hurtFlash === 0) {
      bear.attackTimer = BEAR.attackCooldown;
      player.health = clamp(player.health - BEAR.damage, 0, VITALS.healthMax);
      player.hurtFlash = 0.7;
      // Knock the player away from the bear.
      const kx = player.x - bear.x;
      const ky = player.y - bear.y;
      const kl = Math.max(1, Math.sqrt(kx * kx + ky * ky));
      player.x = clamp(player.x + (kx / kl) * 46, 24, FIELD.width - 24);
      player.y = clamp(player.y + (ky / kl) * 46, 56, FIELD.height - 24);
      setMessage('The bear swipes you! Get to the heater glow!', 3);
      events |= EVENT_HIT;
    }
    return events;
  }

  /**
   * One fixed step. `steer` is {x, y} in -1..1. `actions` is the ACTION_* bit flags
   * taken this frame. `harmless` is the title screen's backdrop: time passes but nothing
   * can hurt the player and nothing scores.
   */
  function step(dt, steer, actions, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.timeInDay += dt;
    if (state.timeInDay >= DAY_LENGTH) {
      state.timeInDay -= DAY_LENGTH;
      state.day += 1;
      if (state.day > WIN_DAYS) {
        state.won = true;
        state.over = true;
        return EVENT_WIN;
      }
      state.score += 100;
      setMessage(`Day ${state.day} — rescue comes at dawn on day ${WIN_DAYS + 1}. Hold on.`, 5);
    }
    const night = isNight();

    // Blizzard scheduling.
    if (state.blizzard) {
      state.blizzardTimer -= dt;
      if (state.blizzardTimer <= 0) {
        state.blizzard = false;
        state.blizzardNext = BLIZZARD.minGap + random() * (BLIZZARD.maxGap - BLIZZARD.minGap);
        if (!harmless) setMessage('The blizzard passes. The snow settles.', 3);
      }
    } else {
      state.blizzardNext -= dt;
      if (state.blizzardNext <= 0) {
        state.blizzard = true;
        state.blizzardTimer = BLIZZARD.minLength + random() * (BLIZZARD.maxLength - BLIZZARD.minLength);
        if (!harmless) {
          setMessage('BLIZZARD! Find shelter — warmth drains fast.', 4);
          events |= EVENT_BLIZZARD;
        }
      }
    }

    // The bear only hunts after dark, and leaves at dawn.
    if (night && !bear.active && !harmless && state.timeInDay > DAYLIGHT + 2) spawnBear();
    if (!night && bear.active) {
      bear.active = false;
      bear.state = 'gone';
      if (!harmless) setMessage('Dawn breaks. The bear melts back into the white.', 3);
    }

    // Movement: keys first, click-to-move second.
    let mx = steer.x;
    let my = steer.y;
    if (mx === 0 && my === 0 && state.moveTarget !== null) {
      const dx = state.moveTarget.x - player.x;
      const dy = state.moveTarget.y - player.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len < 8) {
        state.moveTarget = null;
      } else {
        mx = dx / len;
        my = dy / len;
      }
    }
    if (mx !== 0 || my !== 0) {
      const len = Math.sqrt(mx * mx + my * my);
      player.x = clamp(player.x + (mx / len) * PLAYER.speed * dt, 24, FIELD.width - 24);
      player.y = clamp(player.y + (my / len) * PLAYER.speed * dt, 56, FIELD.height - 24);
      player.moving = true;
      if (mx !== 0) player.facing = mx > 0 ? 1 : -1;
      state.moveTarget = steer.x === 0 && steer.y === 0 ? state.moveTarget : null;
    } else {
      player.moving = false;
    }
    // The station hut is solid: push the player out of its footprint.
    const sd = distance(player.x, player.y, STATION.x, STATION.y);
    if (sd < STATION.radius + player.radius) {
      const push = (STATION.radius + player.radius - sd) || 1;
      const nx = (player.x - STATION.x) / (sd || 1);
      const ny = (player.y - STATION.y) / (sd || 1);
      player.x += nx * push;
      player.y += ny * push;
    }

    if (player.gatherCooldown > 0) player.gatherCooldown = Math.max(0, player.gatherCooldown - dt);
    if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt);
    if (state.messageTimer > 0) state.messageTimer = Math.max(0, state.messageTimer - dt);

    // Actions.
    if (!harmless) {
      if (actions & 4) events |= gather(); // ACTION_GATHER
      if (actions & 8) events |= eat(); // ACTION_EAT
      if (actions & 16) events |= build('heater');
      if (actions & 32) events |= build('windbreak');
      if (actions & 64) events |= build('beacon');
    }

    // Heaters burn fuel.
    for (const structure of structures) {
      if (!structure.active || structure.kind !== 'heater') continue;
      if (structure.lit) {
        structure.fuel -= dt / CRAFT.heater.fuelBurn;
        if (structure.fuel <= 0) {
          structure.fuel = 0;
          structure.lit = false;
          if (!harmless) setMessage('A heater burned out — refuel it with E while carrying fuel.', 4);
        }
      }
    }

    // Vitals.
    const heat = warmthSources();
    let warmthDrain = night ? VITALS.warmthDrainNight : VITALS.warmthDrainDay;
    if (state.blizzard) warmthDrain = heat.sheltered ? VITALS.warmthDrainDay : VITALS.warmthDrainBlizzard;
    player.warmth = clamp(player.warmth - warmthDrain * dt + heat.warmth * dt, 0, VITALS.warmthMax);
    player.hunger = clamp(player.hunger - VITALS.hungerDrain * dt, 0, VITALS.hungerMax);
    if (!harmless) {
      if (player.hunger <= 0) player.health -= VITALS.healthDrainStarving * dt;
      if (player.warmth <= 0) player.health -= VITALS.healthDrainFreezing * dt;
      if (player.hunger > 50 && player.warmth > 50 && player.health > 0) {
        player.health = clamp(player.health + VITALS.healthRegen * dt, 0, VITALS.healthMax);
      }
      if (player.health <= 0) {
        player.health = 0;
        state.over = true;
        return events | EVENT_OVER;
      }
    }

    // Bear.
    if (!harmless) events |= updateBear(dt);
    else if (bear.active) updateBear(dt);

    // Spent nodes regrow.
    for (const node of nodes) {
      if (!node.active) {
        node.respawn -= dt;
        if (node.respawn <= 0) {
          node.active = true;
          node.amount = NODE.amount;
          node.kind = NODE.kinds[Math.floor(random() * NODE.kinds.length)];
          randomNodeSpot(node);
        }
      }
    }

    // Snowfall drifts with the wind; faster sideways in a blizzard.
    for (const flake of state.flakes) {
      flake.y += flake.speed * dt;
      flake.x += Math.sin(state.elapsed * 0.7 + flake.drift) * 14 * dt + (state.blizzard ? 90 * dt : 0);
      if (flake.y > FIELD.height + 4) {
        flake.y = -4;
        flake.x = random() * FIELD.width;
      }
      if (flake.x > FIELD.width + 4) flake.x = -4;
    }
    return events;
  }

  reset();
  return { state, reset, step, isNight, nearestNode, gather, eat, build };
}
