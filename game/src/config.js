// Every tuning number and colour in one place for "Polar Night — Aurora Station Survival".
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full polar day (daylight + aurora night) in seconds. Survive 3 days for rescue. */
export const DAY_LENGTH = 100;
export const DAYLIGHT = 55; // first 55 s of each day are polar daylight
export const WIN_DAYS = 3;

export const PLAYER = {
  radius: 15,
  speed: 205,
  gatherRange: 54,
};

export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  warmthMax: 100,
  hungerDrain: 0.55, // per second
  warmthDrainDay: 0.45,
  warmthDrainNight: 1.35,
  warmthDrainBlizzard: 2.4,
  warmthNearHeater: 7,
  warmthNearWindbreak: 3.5,
  warmthNearStation: 2.2,
  healthDrainStarving: 1.4,
  healthDrainFreezing: 2.6,
  healthRegen: 1.1,
  eatRestore: 38,
};

/** Gathering nodes scattered on the snowfield. */
export const NODE = {
  kinds: ['ice', 'fuel', 'scrap', 'food'],
  count: 16,
  amount: 3, // gathers per node before it is spent
  respawn: 45, // seconds before a spent node regrows elsewhere
  radius: 17,
};

export const CRAFT = {
  heater: { ice: 0, fuel: 2, scrap: 4, key: '1', name: 'Heater', glow: 170, fuelBurn: 26 },
  windbreak: { ice: 5, fuel: 0, scrap: 2, key: '2', name: 'Snow windbreak', glow: 130 },
  beacon: { ice: 0, fuel: 3, scrap: 4, key: '3', name: 'Rescue beacon', glow: 120 },
};

export const BEAR = {
  radius: 26,
  speedRoam: 55,
  speedStalk: 118,
  attackRange: 42,
  damage: 16,
  attackCooldown: 1.4,
  scareRange: 175, // flees from a lit heater inside this range
  senseRange: 430,
};

export const BLIZZARD = {
  minGap: 26,
  maxGap: 55,
  minLength: 10,
  maxLength: 18,
};

export const STATION = { x: 640, y: 330, radius: 86 };

export const PALETTE = {
  backdrop: '#0a1220',
  snowDay: '#dfe9f2',
  snowDayShade: '#c3d4e4',
  snowNight: '#1d2f4a',
  snowNightShade: '#16263e',
  skyDay: '#a8c8e8',
  skyNight: '#060b1c',
  aurora1: '#39e6a3',
  aurora2: '#7dd8ff',
  aurora3: '#b78cff',
  stationRed: '#c0453e',
  stationRoof: '#8e2f2b',
  stationLight: '#ffd27a',
  player: '#ff7a1a',
  playerDark: '#b34d00',
  bear: '#f4f7f9',
  bearDark: '#c9d4dc',
  ice: '#7fd4ff',
  fuel: '#e5534b',
  scrap: '#9aa5b1',
  food: '#e8a33d',
  heaterGlow: '#ffb347',
  panel: '#101c2e',
  panelEdge: '#2c4258',
  text: '#eef4fa',
  muted: '#9fb2c4',
  health: '#ef5350',
  hunger: '#ffa726',
  warmth: '#4fc3f7',
  danger: '#ff5252',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'polar-night-aurora-station.best';
