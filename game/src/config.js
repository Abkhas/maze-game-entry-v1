// Every constant The Cartographer's Vault draws or plays with: the fixed 1024x640 stage,
// the ink-and-parchment palette, the five wing sizes, the tool rack and the rank ladder.

export const STAGE = { width: 1024, height: 640 };

// The stage is split into a top bar, two rails, the maze frame, the tool hotbar and the spec strip.
export const LAYOUT = {
  topBarHeight: 46,
  railWidth: 148,
  hotbarHeight: 36,
  footerHeight: 46,
  gutter: 8,
};

export const MAZE_FRAME = {
  x: LAYOUT.railWidth + LAYOUT.gutter,
  y: LAYOUT.topBarHeight + LAYOUT.gutter,
  width: STAGE.width - (LAYOUT.railWidth + LAYOUT.gutter) * 2,
  height: STAGE.height - LAYOUT.topBarHeight - LAYOUT.hotbarHeight - LAYOUT.footerHeight - LAYOUT.gutter,
};

export const PALETTE = {
  parchment: '#f1e4c3',
  parchmentLight: '#f7ecd2',
  parchmentDeep: '#e6d4aa',
  parchmentShade: '#d8c294',
  ink: '#1d2840',
  inkSoft: '#3d4a68',
  inkFaint: '#8b93a8',
  gold: '#d6a11d',
  goldDeep: '#a87a12',
  goldGlow: '#ffdf7e',
  brass: '#9c7728',
  brassLight: '#d8b45e',
  red: '#a12a1d',
  redBright: '#d9482f',
  redFade: 'rgba(161, 42, 29, 0.22)',
  fog: '#3f3a2c',
  fogDeep: '#272419',
  fogLine: '#5b5340',
  chalk: '#faf3df',
  green: '#3e6b44',
  paperWhite: '#fcf6e6',
  shadow: 'rgba(40, 30, 10, 0.28)',
};

export const FONTS = {
  display: (px) => `700 ${px}px Georgia, 'Times New Roman', serif`,
  body: (px, weight = 400) => `${weight} ${px}px Georgia, 'Times New Roman', serif`,
  mono: (px, weight = 700) => `${weight} ${px}px 'Courier New', Courier, monospace`,
  sans: (px, weight = 600) => `${weight} ${px}px 'Trebuchet MS', 'Segoe UI', sans-serif`,
};

// Floor by floor the vault opens wider: cells across, cells down.
export const WING_SIZES = [
  [13, 9],
  [15, 9],
  [17, 11],
  [19, 13],
  [21, 13],
];

export const WING_NAMES = [
  'THE ANTECHAMBER',
  'THE INK GALLERY',
  'THE LEDGER WING',
  'THE SEALED STACKS',
  'THE DEEP VAULT',
];

export const SECONDS_PER_STEP = 0.6;
export const WRONG_TURN_PENALTY = 10;

// The floors have their own footing. Sand drags: a step costs more and Vess wades slower.
// Wax is slick: a step costs less, Vess strides every move, and a wrong turn is brittle.
// The first two wings are the plain vault, and the Deep Vault's footing is its own.
export const WING_FEEL = {
  3: { secondsPerStep: 0.75, keeperStride: 3, wrongTurnPenalty: 10, footing: 'SANDKEEP · HEAVY SAND', floorLook: 'sand' },
  4: { secondsPerStep: 0.5, keeperStride: 1, wrongTurnPenalty: 13, footing: 'WAXKEEP · SLICK FLOOR', floorLook: 'wax' },
};
export const REVEAL_RADIUS = 1;
export const LANTERN_RADIUS = 2;
export const LANTERN_SECONDS = 18;
export const WARNING_SECONDS = 2.6;

// Every tool's exact price, written as what one use spends. The hotbar prints these beside
// the live count and the tier, so a use is never a surprise.
export const TOOLS = [
  { id: 'key', name: 'KEY', cost: 'PRICE 1 BRASS KEY' },
  { id: 'compass', name: 'COMPASS', cost: 'PRICE 1 USE · 1 DOOR' },
  { id: 'chalk', name: 'CHALK', cost: 'PRICE 1 MARK' },
  { id: 'string', name: 'STRING', cost: 'PRICE 1 RETRACE' },
  { id: 'lantern', name: 'LANTERN', cost: 'PRICE 1 LIGHT · 18s' },
];

export const RANK_LADDER = [
  { id: 'S', title: 'MASTER CARTOGRAPHER' },
  { id: 'A', title: 'VAULT SURVEYOR' },
  { id: 'B', title: 'FIELD SCRIBE' },
  { id: 'C', title: 'APPRENTICE' },
  { id: 'D', title: 'DRAFTER' },
  { id: 'E', title: 'LOST IN THE STACKS' },
];

// Rank S when the run meets par, then a step for each further quarter of par.
export function rankFor(seconds, parSeconds) {
  if (seconds <= parSeconds) return RANK_LADDER[0];
  const over = (seconds - parSeconds) / parSeconds;
  const index = Math.min(RANK_LADDER.length - 1, 1 + Math.floor(over / 0.25));
  return RANK_LADDER[index];
}

export function formatClock(seconds) {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
