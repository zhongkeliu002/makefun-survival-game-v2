// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Polar daylight is pale blue snow; aurora night is dark with ribbons of green,
// blue and violet light, stars and a moon. Canvas shapes and text only — no images.
import { CRAFT, DAY_LENGTH, DAYLIGHT, FIELD, FONT, NODE, PALETTE, STATION, WIN_DAYS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 660, top: 150, line: 32, bottom: 74 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const dayLabel = cachedLabel('Day ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }
  function plainText(value, x, y, size, color, align, baseline) {
    if (!fonts.has(-size)) fonts.set(-size, `${size}px ${FONT}`);
    context.font = fonts.get(-size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, radius, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  /** 0 = high noon, 1 = deep aurora night. */
  function nightFactor(state) {
    const t = state.timeInDay;
    if (t < DAYLIGHT - 8) return 0;
    if (t < DAYLIGHT + 8) return (t - (DAYLIGHT - 8)) / 16;
    if (t < DAY_LENGTH - 8) return 1;
    return 1 - (t - (DAY_LENGTH - 8)) / 8;
  }

  function drawSky(state, night) {
    // The snowfield covers the whole playfield, so the sky is only a base tint under
    // it; stars, moon and aurora are drawn later, over the night veil, in drawAurora.
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    if (night < 0.5) {
      gradient.addColorStop(0, PALETTE.skyDay);
      gradient.addColorStop(1, PALETTE.snowDay);
    } else {
      gradient.addColorStop(0, PALETTE.skyNight);
      gradient.addColorStop(1, PALETTE.snowNight);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawAurora(state, night) {
    // The aurora only burns in deep night, never in daylight or at dusk.
    if (night <= 0.6) return;
    const strength = (night - 0.6) / 0.4;
    // Stars scattered over the upper field.
    context.fillStyle = '#ffffff';
    for (let index = 0; index < 70; index += 1) {
      const sx = (index * 173.3) % FIELD.width;
      const sy = ((index * 97.7) % 420) + 10;
      const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(state.elapsed * 0.9 + index));
      context.globalAlpha = twinkle * strength * 0.8;
      context.fillRect(sx, sy, 2, 2);
    }
    context.globalAlpha = 1;
    // Aurora ribbons: three sine bands drifting with time, added over the dark field.
    const ribbons = [
      { color: PALETTE.aurora1, base: 110, amp: 42, speed: 0.12, phase: 0 },
      { color: PALETTE.aurora2, base: 160, amp: 55, speed: 0.09, phase: 2.1 },
      { color: PALETTE.aurora3, base: 210, amp: 36, speed: 0.15, phase: 4.2 },
    ];
    context.globalCompositeOperation = 'lighter';
    for (const ribbon of ribbons) {
      context.globalAlpha = 0.3 * strength;
      context.strokeStyle = ribbon.color;
      context.lineWidth = 26;
      context.lineCap = 'round';
      context.beginPath();
      for (let x = -20; x <= FIELD.width + 20; x += 16) {
        const y = ribbon.base
          + Math.sin(x * 0.006 + state.elapsed * ribbon.speed + ribbon.phase) * ribbon.amp
          + Math.sin(x * 0.017 - state.elapsed * ribbon.speed * 0.6) * 12;
        if (x === -20) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
  }

  function drawSnow(state, night) {
    context.fillStyle = night > 0.5 ? PALETTE.snowNight : PALETTE.snowDay;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Snow drifts.
    context.fillStyle = night > 0.5 ? PALETTE.snowNightShade : PALETTE.snowDayShade;
    for (const drift of state.drifts) {
      context.beginPath();
      context.ellipse(drift.x, drift.y, drift.rx, drift.ry, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawStation(state, night) {
    const { x, y } = STATION;
    // Shadow on the snow.
    context.fillStyle = night > 0.5 ? 'rgba(0,0,0,0.35)' : 'rgba(60,80,110,0.25)';
    context.beginPath();
    context.ellipse(x, y + 58, 96, 20, 0, 0, Math.PI * 2);
    context.fill();
    // Hut body.
    context.fillStyle = PALETTE.stationRed;
    context.fillRect(x - 78, y - 34, 156, 92);
    // Roof with snow cap.
    context.fillStyle = PALETTE.stationRoof;
    context.beginPath();
    context.moveTo(x - 90, y - 32);
    context.lineTo(x, y - 78);
    context.lineTo(x + 90, y - 32);
    context.closePath();
    context.fill();
    context.fillStyle = night > 0.5 ? PALETTE.snowNight : '#f4f8fc';
    context.beginPath();
    context.moveTo(x - 90, y - 32);
    context.lineTo(x, y - 78);
    context.lineTo(x + 90, y - 32);
    context.lineTo(x + 78, y - 26);
    context.lineTo(x, y - 62);
    context.lineTo(x - 78, y - 26);
    context.closePath();
    context.fill();
    // Door and lit windows.
    context.fillStyle = '#5b241f';
    context.fillRect(x - 14, y + 12, 28, 46);
    const windowGlow = night > 0.3 ? PALETTE.stationLight : '#ffe9b0';
    context.fillStyle = windowGlow;
    context.fillRect(x - 62, y - 12, 30, 24);
    context.fillRect(x + 32, y - 12, 30, 24);
    context.strokeStyle = '#5b241f';
    context.lineWidth = 2;
    context.strokeRect(x - 62, y - 12, 30, 24);
    context.strokeRect(x + 32, y - 12, 30, 24);
    // Antenna mast with a blinking red light.
    context.strokeStyle = '#3a3f46';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x + 62, y - 70);
    context.lineTo(x + 62, y - 128);
    context.stroke();
    const blink = Math.sin(state.elapsed * 4) > 0;
    circle(x + 62, y - 132, 6, blink ? '#ff5252' : '#7a2020');
    // Solar panel.
    context.fillStyle = '#274b63';
    context.save();
    context.translate(x - 108, y + 30);
    context.rotate(-0.35);
    context.fillRect(-26, -14, 52, 28);
    context.strokeStyle = '#8fb8d8';
    context.lineWidth = 1;
    context.strokeRect(-26, -14, 52, 28);
    context.restore();
    plainText('AURORA STATION', x, y + 78, 13, night > 0.5 ? '#cfe0ef' : '#41586e', 'center');
  }

  function drawNode(node, night) {
    const bob = Math.sin(node.x * 0.05 + node.y * 0.03) * 2;
    const x = node.x;
    const y = node.y + bob;
    if (node.kind === 'ice') {
      context.fillStyle = PALETTE.ice;
      context.beginPath();
      context.moveTo(x, y - 18);
      context.lineTo(x + 13, y + 6);
      context.lineTo(x + 5, y + 14);
      context.lineTo(x - 8, y + 12);
      context.lineTo(x - 14, y - 4);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.75)';
      context.beginPath();
      context.moveTo(x - 2, y - 14);
      context.lineTo(x + 4, y + 2);
      context.lineTo(x - 4, y + 4);
      context.closePath();
      context.fill();
    } else if (node.kind === 'fuel') {
      context.fillStyle = PALETTE.fuel;
      context.fillRect(x - 12, y - 14, 24, 28);
      context.fillStyle = '#8e2f2b';
      context.fillRect(x - 12, y - 14, 24, 5);
      context.fillRect(x - 12, y + 9, 24, 5);
      plainText('FUEL', x, y + 4, 9, '#ffffff', 'center');
    } else if (node.kind === 'scrap') {
      context.fillStyle = PALETTE.scrap;
      context.beginPath();
      context.moveTo(x - 16, y + 10);
      context.lineTo(x - 8, y - 10);
      context.lineTo(x + 4, y - 14);
      context.lineTo(x + 16, y + 2);
      context.lineTo(x + 8, y + 12);
      context.closePath();
      context.fill();
      context.strokeStyle = '#6b7683';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x - 8, y - 6);
      context.lineTo(x + 10, y + 6);
      context.stroke();
    } else {
      // food: ration crate
      context.fillStyle = '#8a6b3f';
      context.fillRect(x - 14, y - 11, 28, 22);
      context.strokeStyle = '#5e4726';
      context.lineWidth = 2;
      context.strokeRect(x - 14, y - 11, 28, 22);
      context.beginPath();
      context.moveTo(x - 14, y - 11);
      context.lineTo(x + 14, y + 11);
      context.moveTo(x + 14, y - 11);
      context.lineTo(x - 14, y + 11);
      context.stroke();
      plainText('FOOD', x, y + 36, 9, night > 0.5 ? '#e8d9b0' : '#6b5326', 'center');
    }
    // Amount pips under the node.
    for (let index = 0; index < node.amount; index += 1) {
      circle(x - 10 + index * 10, y + 22, 3, node.kind === 'ice' ? PALETTE.ice : '#ffffff');
    }
  }

  function drawStructure(structure, state, night) {
    const { x, y } = structure;
    if (structure.kind === 'heater') {
      // Warm glow on the snow.
      if (structure.lit) {
        const glow = context.createRadialGradient(x, y, 6, x, y, CRAFT.heater.glow);
        glow.addColorStop(0, 'rgba(255, 179, 71, 0.5)');
        glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(x, y, CRAFT.heater.glow, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = '#3c4148';
      context.fillRect(x - 16, y - 12, 32, 26);
      context.fillStyle = '#23272d';
      context.fillRect(x - 20, y + 12, 40, 6);
      if (structure.lit) {
        const flicker = 0.75 + Math.sin(state.elapsed * 11 + x) * 0.15 + Math.sin(state.elapsed * 23) * 0.1;
        context.fillStyle = `rgba(255, ${Math.floor(140 * flicker)}, 40, 0.95)`;
        context.beginPath();
        context.moveTo(x - 8, y + 8);
        context.quadraticCurveTo(x - 12, y - 12, x, y - 20 - flicker * 6);
        context.quadraticCurveTo(x + 12, y - 12, x + 8, y + 8);
        context.closePath();
        context.fill();
      } else {
        plainText('OUT OF FUEL', x, y - 22, 10, PALETTE.danger, 'center');
      }
      plainText('HEATER', x, y + 30, 10, night > 0.5 ? '#ffd9a0' : '#7a5a1e', 'center');
    } else if (structure.kind === 'windbreak') {
      context.fillStyle = '#e8f0f7';
      context.beginPath();
      context.moveTo(x - 52, y + 18);
      context.quadraticCurveTo(x, y - 34, x + 52, y + 18);
      context.lineTo(x + 52, y + 26);
      context.quadraticCurveTo(x, y - 18, x - 52, y + 26);
      context.closePath();
      context.fill();
      context.strokeStyle = '#b9cddd';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x - 52, y + 18);
      context.quadraticCurveTo(x, y - 34, x + 52, y + 18);
      context.stroke();
      plainText('WINDBREAK', x, y + 42, 10, night > 0.5 ? '#cfe0ef' : '#41586e', 'center');
    } else if (structure.kind === 'beacon') {
      context.strokeStyle = '#3a3f46';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(x, y + 16);
      context.lineTo(x, y - 52);
      context.stroke();
      const blink = Math.sin(state.elapsed * 5) > 0;
      circle(x, y - 58, 8, blink ? '#39e6a3' : '#1d7a52');
      if (blink) {
        const glow = context.createRadialGradient(x, y - 58, 2, x, y - 58, 60);
        glow.addColorStop(0, 'rgba(57, 230, 163, 0.55)');
        glow.addColorStop(1, 'rgba(57, 230, 163, 0)');
        context.fillStyle = glow;
        context.beginPath();
        context.arc(x, y - 58, 60, 0, Math.PI * 2);
        context.fill();
      }
      plainText('BEACON', x, y + 32, 10, night > 0.5 ? '#9fe8c8' : '#1d7a52', 'center');
    }
  }

  function drawBear(state, night) {
    const bear = state.bear;
    if (!bear.active) return;
    const { x, y } = bear;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(x, y + 22, 34, 10, 0, 0, Math.PI * 2);
    context.fill();
    const facingLeft = state.player.x < x;
    const body = night > 0.5 ? PALETTE.bear : '#ffffff';
    // Body.
    context.fillStyle = body;
    context.beginPath();
    context.ellipse(x, y, 30, 20, 0, 0, Math.PI * 2);
    context.fill();
    // Head.
    const hx = x + (facingLeft ? -30 : 30);
    circle(hx, y - 12, 15, body);
    // Ears, snout, nose.
    circle(hx - 8, y - 24, 5, body);
    circle(hx + 8, y - 24, 5, body);
    circle(hx + (facingLeft ? -12 : 12), y - 8, 7, PALETTE.bearDark);
    circle(hx + (facingLeft ? -16 : 16), y - 10, 3, '#20242a');
    // Eye.
    circle(hx + (facingLeft ? -4 : 4), y - 16, 2.5, '#20242a');
    // Legs.
    context.fillStyle = body;
    context.fillRect(x - 24, y + 10, 10, 14);
    context.fillRect(x + 14, y + 10, 10, 14);
    if (bear.state === 'stalk') {
      plainText('!', x, y - 42, 26, PALETTE.danger, 'center');
    }
  }

  function drawPlayer(state, night) {
    const player = state.player;
    const { x, y } = player;
    if (player.hurtFlash > 0 && Math.floor(player.hurtFlash * 12) % 2 === 0) return; // blink while hurt
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(x, y + 16, 16, 5, 0, 0, Math.PI * 2);
    context.fill();
    const bob = player.moving ? Math.sin(state.elapsed * 14) * 2 : 0;
    // Legs (dark snow boots).
    context.fillStyle = '#2c2f36';
    context.fillRect(x - 9, y + 8 + bob, 7, 10);
    context.fillRect(x + 2, y + 8 - bob, 7, 10);
    // Orange parka body.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.ellipse(x, y - 2, 15, 17, 0, 0, Math.PI * 2);
    context.fill();
    // Fur-trimmed hood.
    context.fillStyle = PALETTE.playerDark;
    circle(x, y - 16, 10, PALETTE.playerDark);
    context.fillStyle = '#f2e3c9';
    context.beginPath();
    context.arc(x, y - 16, 10, Math.PI * 1.05, Math.PI * 1.95);
    context.fill();
    // Face.
    context.fillStyle = '#f2c9a0';
    circle(x + player.facing * 3, y - 15, 6, '#f2c9a0');
    // Backpack.
    context.fillStyle = '#3f6d8e';
    context.fillRect(x - player.facing * 15 - 5, y - 10, 9, 14);
    // Hand-held ice axe when moving.
    if (player.moving) {
      context.strokeStyle = '#5b6470';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + player.facing * 12, y - 4);
      context.lineTo(x + player.facing * 20, y + 8);
      context.stroke();
    }
  }

  function drawSnowfall(state, night) {
    const wind = state.blizzard ? 3 : 1;
    context.fillStyle = '#ffffff';
    for (const flake of state.flakes) {
      context.globalAlpha = (night > 0.5 ? 0.75 : 0.9) * (state.blizzard ? 1 : 0.7);
      context.fillRect(flake.x, flake.y, flake.size * wind, flake.size);
    }
    context.globalAlpha = 1;
  }

  function drawBlizzard(state) {
    if (!state.blizzard) return;
    // White-out streaks and a fog that closes in around the player.
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 2;
    for (let index = 0; index < 26; index += 1) {
      const sx = ((index * 211 + state.elapsed * 260) % (FIELD.width + 200)) - 100;
      const sy = (index * 137) % FIELD.height;
      context.beginPath();
      context.moveTo(sx, sy);
      context.lineTo(sx + 60, sy + 12);
      context.stroke();
    }
    const fog = context.createRadialGradient(
      state.player.x, state.player.y, 130,
      state.player.x, state.player.y, 430,
    );
    fog.addColorStop(0, 'rgba(226, 236, 246, 0)');
    fog.addColorStop(1, 'rgba(226, 236, 246, 0.75)');
    context.fillStyle = fog;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = 'rgba(8, 14, 24, 0.8)';
    context.fillRect(FIELD.width / 2 - 110, 128, 220, 44);
    text('BLIZZARD', FIELD.width / 2, 160, 30, '#ffffff', 'center');
  }

  const veil = document.createElement('canvas');
  veil.width = FIELD.width;
  veil.height = FIELD.height;
  const veilContext = veil.getContext('2d');

  function drawNightVeil(state, night) {
    if (night <= 0) return;
    // Darkness on its own layer, with holes punched around lights: station, lit
    // heaters, the player's lamp. The veil is drawn over the field, never erasing it.
    veilContext.setTransform(1, 0, 0, 1, 0, 0);
    veilContext.clearRect(0, 0, FIELD.width, FIELD.height);
    veilContext.fillStyle = `rgba(4, 8, 20, ${0.52 * night})`;
    veilContext.fillRect(0, 0, FIELD.width, FIELD.height);
    veilContext.globalCompositeOperation = 'destination-out';
    const holes = [];
    holes.push({ x: STATION.x, y: STATION.y, r: 150 });
    holes.push({ x: state.player.x, y: state.player.y, r: 120 });
    for (const structure of state.structures) {
      if (structure.active && structure.kind === 'heater' && structure.lit) {
        holes.push({ x: structure.x, y: structure.y, r: CRAFT.heater.glow });
      }
    }
    for (const hole of holes) {
      const glow = veilContext.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
      glow.addColorStop(0, 'rgba(0,0,0,1)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      veilContext.fillStyle = glow;
      veilContext.beginPath();
      veilContext.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
      veilContext.fill();
    }
    veilContext.globalCompositeOperation = 'source-over';
    context.drawImage(veil, 0, 0);
  }

  function drawBar(x, y, width, height, fraction, color, label, value, ink) {
    context.fillStyle = 'rgba(8, 14, 24, 0.72)';
    context.fillRect(x - 2, y - 2, width + 4, height + 4);
    context.fillStyle = '#22303f';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * clamp01(fraction), height);
    plainText(label, x, y - 6, 12, ink, 'left');
    plainText(String(Math.round(value)), x + width + 8, y + height - 3, 13, ink, 'left');
  }

  function drawHud(state) {
    const player = state.player;
    const night = nightFactor(state);
    // Ink that reads on pale snow by day and on dark snow by night.
    const ink = night > 0.5 ? PALETTE.text : '#20344a';
    const inkMuted = night > 0.5 ? PALETTE.muted : '#5b7186';
    // Vital bars, top left.
    drawBar(24, 44, 220, 16, player.health / 100, PALETTE.health, 'HEALTH', player.health, ink);
    drawBar(24, 84, 220, 16, player.hunger / 100, PALETTE.hunger, 'HUNGER', player.hunger, ink);
    drawBar(24, 124, 220, 16, player.warmth / 100, PALETTE.warmth, 'WARMTH', player.warmth, ink);
    // Day and time dial, top centre.
    const dayText = `Day ${Math.min(state.day, WIN_DAYS)} / ${WIN_DAYS}`;
    text(dayText, FIELD.width / 2, 34, 26, ink, 'center', 'top');
    const isNight = state.timeInDay >= DAYLIGHT;
    const phase = isNight ? 'AURORA NIGHT' : 'POLAR DAY';
    plainText(phase, FIELD.width / 2, 62, 15, isNight ? PALETTE.aurora1 : '#5b7a99', 'center', 'top');
    // Day progress arc.
    context.strokeStyle = night > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(32,52,74,0.35)';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(FIELD.width / 2, 96, 22, Math.PI, 0);
    context.stroke();
    const progress = state.timeInDay / DAY_LENGTH;
    context.strokeStyle = isNight ? PALETTE.aurora1 : '#ffcf5c';
    context.beginPath();
    context.arc(FIELD.width / 2, 96, 22, Math.PI, Math.PI + Math.PI * progress);
    context.stroke();
    // Score, top right.
    text(scoreLabel(state.score), FIELD.width - 24, 34, 26, ink, 'right', 'top');
    plainText(`Gathered ${state.gathered}  •  Built ${state.built}`, FIELD.width - 24, 62, 14, inkMuted, 'right', 'top');
    if (state.blizzard) {
      plainText('BLIZZARD - find shelter!', FIELD.width - 24, 88, 14, night > 0.5 ? '#ffffff' : '#a02722', 'right', 'top');
    }
    // Inventory bar, bottom left.
    const inv = state.inventory;
    const slots = [
      { key: 'ice', label: 'ICE', color: PALETTE.ice, count: inv.ice },
      { key: 'fuel', label: 'FUEL', color: PALETTE.fuel, count: inv.fuel },
      { key: 'scrap', label: 'SCRAP', color: PALETTE.scrap, count: inv.scrap },
      { key: 'food', label: 'FOOD', color: PALETTE.food, count: inv.food },
    ];
    const slotW = 92;
    const slotH = 52;
    const startX = 24;
    const startY = FIELD.height - slotH - 18;
    context.fillStyle = 'rgba(8, 14, 24, 0.72)';
    context.fillRect(startX - 8, startY - 26, slotW * 4 + 24, slotH + 34);
    plainText('PACK', startX, startY - 8, 12, PALETTE.muted, 'left');
    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      const x = startX + index * slotW;
      context.fillStyle = '#1b2a3c';
      context.fillRect(x, startY, slotW - 8, slotH);
      context.fillStyle = slot.color;
      context.fillRect(x + 8, startY + 8, 12, 12);
      plainText(slot.label, x + 26, startY + 20, 12, PALETTE.text, 'left');
      text(String(slot.count), x + 10, startY + 46, 22, PALETTE.text, 'left');
    }
    // Craft hints, bottom right.
    const hints = [
      '1 Heater  4 scrap + 2 fuel',
      '2 Windbreak  5 ice + 2 scrap',
      '3 Beacon  4 scrap + 3 fuel',
      'E gather / refuel   F eat   P pause',
    ];
    context.fillStyle = 'rgba(8, 14, 24, 0.72)';
    context.fillRect(FIELD.width - 308, FIELD.height - 118, 284, 100);
    for (let index = 0; index < hints.length; index += 1) {
      plainText(hints[index], FIELD.width - 296, FIELD.height - 96 + index * 22, 13, index === 3 ? PALETTE.muted : PALETTE.text, 'left');
    }
    // Nearest-node prompt, on a dark pill so it reads on snow or in the dark.
    const node = nearestNodePrompt(state);
    if (node !== null) {
      const prompt = `E — gather ${node.kind.toUpperCase()}`;
      context.font = `14px ${FONT}`;
      const promptWidth = context.measureText(prompt).width + 20;
      context.fillStyle = 'rgba(8, 14, 24, 0.8)';
      context.fillRect(state.player.x - promptWidth / 2, state.player.y - 50, promptWidth, 22);
      plainText(prompt, state.player.x, state.player.y - 34, 14, '#ffffff', 'center');
    }
    // Message toast.
    if (state.messageTimer > 0) {
      const alpha = clamp01(state.messageTimer);
      context.globalAlpha = alpha;
      context.font = `15px ${FONT}`;
      const width = context.measureText(state.message).width + 36;
      context.fillStyle = 'rgba(8, 14, 24, 0.8)';
      context.fillRect((FIELD.width - width) / 2, 148, width, 34);
      plainText(state.message, FIELD.width / 2, 171, 15, PALETTE.text, 'center');
      context.globalAlpha = 1;
    }
  }

  function nearestNodePrompt(state) {
    let best = null;
    let bestDistance = 54;
    for (const node of state.nodes) {
      if (!node.active || node.amount <= 0) continue;
      const dx = node.x - state.player.x;
      const dy = node.y - state.player.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestDistance) {
        bestDistance = d;
        best = node;
      }
    }
    return best;
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(6, 10, 18, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 44, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      plainText(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 19, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 22, PALETTE.aurora1, 'center');
  }

  const TITLE_LINES = [
    'You are Dr. Linnea Frost, alone at Aurora Station, 78°N.',
    'Gather ice, fuel, scrap and rations. Build a heater,',
    'a snow windbreak and a rescue beacon.',
    'Survive 3 polar days until the helicopter comes.',
    'At night the aurora burns — and a polar bear hunts.',
    '',
  ];
  const PAUSED_LINES = ['The snow waits for no one. But it will wait for you.'];
  const OVER_LINES = ['', '', ''];
  const WIN_LINES = ['', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    const night = nightFactor(state);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state, night);
    drawSnow(state, night);
    drawStation(state, night);
    for (const node of state.nodes) if (node.active && node.amount > 0) drawNode(node, night);
    for (const structure of state.structures) if (structure.active) drawStructure(structure, state, night);
    drawBear(state, night);
    drawPlayer(state, night);
    drawSnowfall(state, night);
    drawNightVeil(state, night);
    drawAurora(state, night);
    drawBlizzard(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = best > 0 ? bestLabel(best) : 'WASD / arrows move  •  click to walk  •  E gather  •  F eat  •  1/2/3 build';
      drawPanel('POLAR NIGHT', TITLE_LINES, 'Press Space or click to begin', PALETTE.aurora1);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} at Aurora Station.`;
      OVER_LINES[1] = finalLabel(state.score);
      OVER_LINES[2] = bestLabel(best);
      drawPanel('The cold wins', OVER_LINES, 'Press Space or click to try again', PALETTE.danger);
    } else if (screen === SCREEN_WIN) {
      WIN_LINES[0] = `Rescued at dawn on day ${WIN_DAYS + 1} — ${state.built} structures built, ${state.gathered} gathered.`;
      WIN_LINES[1] = finalLabel(state.score);
      WIN_LINES[2] = bestLabel(best);
      drawPanel('RESCUED!', WIN_LINES, 'Press Space or click to play again', PALETTE.aurora1);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
