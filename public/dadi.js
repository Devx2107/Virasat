// Persistent Dadi Ji pixel-art guide chatbot (half-body + face portrait)
// Idle: gently looks at cursor & blinks. Open: holds Namaste pose with sparkles.
// Includes hidden Easter eggs (5-tap blessing + secret Hindi/family keywords).
import { phosphorIcon } from './icons.js';

const DADI_W = 64;
const DADI_H = 64;
const BLESSED_KEY = 'virasat_dadi_blessed';
const PARTY_KEY = 'virasat_disco_party';
const GOLDEN_KEY = 'virasat_golden_dadi';

const DADI_PALETTES = {
  twilight: {
    bg: '#232c4a',
    bgGlow: '#394670',
    rim: '#f4ae38',
    skin: '#cfa079',
    skinShade: '#b5845d',
    skinLight: '#dfb692',
    cheek: '#d48272',
    hair: '#e6e4df',
    hairShade: '#b9b6af',
    hairDark: '#8c8982',
    gajra: '#fff8e8',
    bindi: '#b9362c',
    glasses: '#e5b24d',
    lens: 'rgba(235, 244, 255, 0.24)',
    saree: '#f2e8d8',
    sareeShade: '#d8c9b0',
    border: '#8f2930',
    borderGold: '#e7ad44',
    gold: '#ffd278',
    sparkle: '#ffe08a',
  },
  '1940s': {
    bg: '#262626',
    bgGlow: '#3c3c3c',
    rim: '#e0e0e0',
    skin: '#b8b8b8',
    skinShade: '#969696',
    skinLight: '#cfcfcf',
    cheek: '#a3a3a3',
    hair: '#e8e8e8',
    hairShade: '#bdbdbd',
    hairDark: '#8c8c8c',
    gajra: '#f7f7f7',
    bindi: '#4a4a4a',
    glasses: '#dcdcdc',
    lens: 'rgba(255, 255, 255, 0.22)',
    saree: '#f0f0f0',
    sareeShade: '#cfcfcf',
    border: '#505050',
    borderGold: '#d8d8d8',
    gold: '#efefef',
    sparkle: '#ffffff',
  },
  afternoon: {
    bg: '#f2dfc0',
    bgGlow: '#faeed9',
    rim: '#d98a18',
    skin: '#cf9e74',
    skinShade: '#b48158',
    skinLight: '#e0b792',
    cheek: '#d47f6e',
    hair: '#e6e2da',
    hairShade: '#bdb8ae',
    hairDark: '#948f85',
    gajra: '#fffdf7',
    bindi: '#b83227',
    glasses: '#b87f1e',
    lens: 'rgba(255, 255, 255, 0.38)',
    saree: '#faf2e4',
    sareeShade: '#dfd0b8',
    border: '#8d2a2d',
    borderGold: '#d58c1f',
    gold: '#d98a18',
    sparkle: '#f09c24',
  },
};

function readBlessed() {
  try { return localStorage.getItem(BLESSED_KEY) === 'true'; } catch { return false; }
}
function markBlessed() {
  try { localStorage.setItem(BLESSED_KEY, 'true'); } catch {}
}
function readParty() {
  try { return localStorage.getItem(PARTY_KEY) === 'true'; } catch { return false; }
}
function writeParty(on) {
  try {
    if (on) localStorage.setItem(PARTY_KEY, 'true');
    else localStorage.removeItem(PARTY_KEY);
  } catch {}
}
function readGolden() {
  try { return localStorage.getItem(GOLDEN_KEY) === 'true'; } catch { return false; }
}
function markGolden(on = true) {
  try {
    if (on) localStorage.setItem(GOLDEN_KEY, 'true');
    else localStorage.removeItem(GOLDEN_KEY);
  } catch {}
}

function drawDadiPortrait(ctx, { namaste, party, golden, shadesDrop = 0, tick, lookX, lookY, era, celebrate, reducedMotion }) {
  const pal = DADI_PALETTES[era] || DADI_PALETTES.twilight;
  ctx.clearRect(0, 0, DADI_W, DADI_H);

  // Warm cameo backdrop (cycles disco hues when party mode is active!)
  const discoCols = ['#3d1952', '#17384e', '#4c1e34', '#1d4032'];
  ctx.fillStyle = party ? (reducedMotion ? discoCols[0] : discoCols[Math.floor(tick / 5) % discoCols.length]) : pal.bg;
  ctx.fillRect(0, 0, DADI_W, DADI_H);
  const glow = ctx.createRadialGradient(32, 28, 4, 32, 30, 32);
  if (party) {
    const gCols = ['rgba(255,95,210,0.45)', 'rgba(80,235,255,0.45)', 'rgba(255,215,90,0.48)', 'rgba(130,255,140,0.42)'];
    glow.addColorStop(0, reducedMotion ? gCols[0] : gCols[Math.floor(tick / 4) % gCols.length]);
  } else {
    glow.addColorStop(0, celebrate ? 'rgba(255, 210, 120, 0.52)' : pal.bgGlow);
  }
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, DADI_W, DADI_H);

  const beat = party && !reducedMotion ? Math.floor(tick / 3) % 4 : 0;
  const danceX = party && !reducedMotion ? (beat === 0 ? -2 : beat === 2 ? 2 : 0) : 0;
  const danceY = party && !reducedMotion ? (beat % 2 === 1 ? -2 : 1) : 0;
  const breathe = party ? 0 : (reducedMotion ? 0 : (Math.sin(tick * 0.06) > 0.55 ? 1 : 0));
  const bow = namaste && !party ? 1 : 0;
  const hy = breathe + bow + danceY; // gentle nod on namaste, groovy bounce on party!
  ctx.save();
  ctx.translate(danceX, 0);

  // --- Hair bun behind head + white jasmine gajra ---
  ctx.fillStyle = pal.hairShade;
  ctx.fillRect(22, 6 + hy, 20, 8);
  ctx.fillStyle = pal.hair;
  ctx.fillRect(24, 5 + hy, 16, 7);
  // Gajra flowers tucked on right side of bun
  ctx.fillStyle = pal.gajra;
  ctx.fillRect(38, 9 + hy, 3, 2);
  ctx.fillRect(40, 11 + hy, 2, 2);
  ctx.fillRect(37, 11 + hy, 2, 2);

  // --- Half-body saree torso & shoulders (y: 38..64) ---
  ctx.fillStyle = pal.sareeShade;
  ctx.fillRect(10, 44 + breathe, 44, 20);
  ctx.fillStyle = pal.saree;
  ctx.fillRect(12, 42 + breathe, 40, 22);
  // Rounded shoulders
  ctx.fillRect(15, 40 + breathe, 34, 4);
  ctx.fillRect(19, 38 + breathe, 26, 3);
  // Maroon blouse hint at collar
  ctx.fillStyle = pal.border;
  ctx.fillRect(25, 40 + breathe, 14, 7);
  ctx.fillStyle = pal.borderGold;
  ctx.fillRect(25, 40 + breathe, 14, 1);

  // Neck + warm gold chain
  ctx.fillStyle = pal.skinShade;
  ctx.fillRect(27, 34 + hy, 10, 7);
  ctx.fillStyle = pal.skin;
  ctx.fillRect(28, 34 + hy, 8, 5);
  // Tiny gold chain / mangalsutra — upgraded to royal layered Rani Haar when Golden Dadi!
  ctx.fillStyle = pal.gold;
  ctx.fillRect(26, 40 + breathe, 1, 3);
  ctx.fillRect(27, 43 + breathe, 2, 1);
  ctx.fillRect(29, 44 + breathe, 6, 1);
  ctx.fillRect(35, 43 + breathe, 2, 1);
  ctx.fillRect(37, 40 + breathe, 1, 3);
  ctx.fillRect(31, 45 + breathe, 2, 2);
  if (golden) {
    // Gleaming layered Rani Haar + ruby center pendant
    ctx.fillStyle = '#ffd85b';
    ctx.fillRect(24, 40 + breathe, 1, 5);
    ctx.fillRect(25, 45 + breathe, 2, 2);
    ctx.fillRect(27, 47 + breathe, 10, 2);
    ctx.fillRect(37, 45 + breathe, 2, 2);
    ctx.fillRect(39, 40 + breathe, 1, 5);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(31, 48 + breathe, 2, 2);
    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(28, 47 + breathe, 1, 1);
    ctx.fillRect(35, 47 + breathe, 1, 1);
  }

  // Draped maroon & gold saree pallu diagonally over left shoulder
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = pal.border;
    ctx.fillRect(13 + Math.floor(i * 0.65), 42 + breathe + i, 10, 2);
    ctx.fillStyle = pal.borderGold;
    ctx.fillRect(22 + Math.floor(i * 0.65), 42 + breathe + i, 2, 2);
    ctx.fillRect(12 + Math.floor(i * 0.65), 42 + breathe + i, 1, 2);
  }
  // Subtle saree fold highlights on right shoulder
  ctx.fillStyle = pal.sareeShade;
  ctx.fillRect(42, 46 + breathe, 2, 14);
  ctx.fillRect(46, 48 + breathe, 2, 12);

  // --- Ears & gold jhumka earrings (oversized chandbali hoops when Golden Dadi!) ---
  ctx.fillStyle = pal.skinShade;
  ctx.fillRect(17, 22 + hy, 3, 7);
  ctx.fillRect(44, 22 + hy, 3, 7);
  ctx.fillStyle = golden ? '#ffd85b' : pal.gold;
  ctx.fillRect(17, 29 + hy, 2, 2);
  ctx.fillRect(16, 31 + hy, 4, 2);
  ctx.fillRect(45, 29 + hy, 2, 2);
  ctx.fillRect(44, 31 + hy, 4, 2);
  if (golden) {
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(16, 33 + hy, 4, 1);
    ctx.fillRect(44, 33 + hy, 4, 1);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(17, 34 + hy, 2, 1);
    ctx.fillRect(45, 34 + hy, 2, 1);
  }

  // --- Face (elderly warm rounded oval) ---
  ctx.fillStyle = pal.skinShade;
  ctx.fillRect(20, 14 + hy, 24, 21);
  ctx.fillStyle = pal.skin;
  ctx.fillRect(21, 13 + hy, 22, 20);
  ctx.fillRect(23, 33 + hy, 18, 2);
  ctx.fillRect(25, 35 + hy, 14, 1);
  // Forehead warmth highlight
  ctx.fillStyle = pal.skinLight;
  ctx.fillRect(25, 16 + hy, 14, 4);
  // Gentle rosy cheeks
  ctx.fillStyle = pal.cheek;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(22, 26 + hy, 4, 3);
  ctx.fillRect(38, 26 + hy, 4, 3);
  ctx.globalAlpha = 1;

  // Soft silver hair parted at center framing forehead & temples
  ctx.fillStyle = pal.hair;
  ctx.fillRect(20, 11 + hy, 11, 5);
  ctx.fillRect(33, 11 + hy, 11, 5);
  ctx.fillRect(18, 14 + hy, 4, 10);
  ctx.fillRect(42, 14 + hy, 4, 10);
  ctx.fillRect(22, 10 + hy, 20, 2);
  // Hair parting line
  ctx.fillStyle = pal.hairDark;
  ctx.fillRect(31, 11 + hy, 2, 3);
  ctx.fillStyle = pal.hairShade;
  ctx.fillRect(18, 18 + hy, 3, 2);
  ctx.fillRect(43, 18 + hy, 3, 2);

  // Red bindi
  ctx.fillStyle = pal.bindi;
  ctx.fillRect(31, 17 + hy, 2, 2);

  // Gentle silver eyebrows
  ctx.fillStyle = pal.hairDark;
  ctx.fillRect(23, 20 + hy, 6, 1);
  ctx.fillRect(35, 20 + hy, 6, 1);

  // Eyes (blink softly when idle; crinkle warmly during Namaste or Party!)
  const blink = !reducedMotion && !namaste && !party && (tick % 56 === 0 || tick % 56 === 1);
  const pxOff = (namaste || party) ? 0 : Math.max(-1, Math.min(1, lookX));
  const pyOff = (namaste || party) ? 0 : Math.max(-1, Math.min(1, lookY));

  if (blink || namaste || party) {
    // Happy curved closed/smiling eyes during blink or warm Namaste
    ctx.fillStyle = '#3a271c';
    ctx.fillRect(24, 24 + hy, 4, 1);
    ctx.fillRect(23, 25 + hy, 1, 1);
    ctx.fillRect(28, 25 + hy, 1, 1);
    ctx.fillRect(36, 24 + hy, 4, 1);
    ctx.fillRect(35, 25 + hy, 1, 1);
    ctx.fillRect(40, 25 + hy, 1, 1);
  } else {
    // Whites
    ctx.fillStyle = '#fff9f0';
    ctx.fillRect(24, 23 + hy, 5, 3);
    ctx.fillRect(35, 23 + hy, 5, 3);
    // Pupils tracking cursor subtly
    ctx.fillStyle = '#241812';
    ctx.fillRect(26 + pxOff, 24 + hy + (pyOff > 0 ? 1 : 0), 2, 2);
    ctx.fillRect(37 + pxOff, 24 + hy + (pyOff > 0 ? 1 : 0), 2, 2);
    // Tiny eye glint
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(26 + pxOff, 24 + hy, 1, 1);
    ctx.fillRect(37 + pxOff, 24 + hy, 1, 1);
  }

  // Round gold-rimmed spectacles
  ctx.fillStyle = pal.lens;
  ctx.fillRect(23, 22 + hy, 7, 5);
  ctx.fillRect(34, 22 + hy, 7, 5);
  ctx.fillStyle = pal.glasses;
  ctx.fillRect(23, 21 + hy, 7, 1);
  ctx.fillRect(23, 27 + hy, 7, 1);
  ctx.fillRect(22, 22 + hy, 1, 5);
  ctx.fillRect(30, 22 + hy, 1, 5);
  ctx.fillRect(34, 21 + hy, 7, 1);
  ctx.fillRect(34, 27 + hy, 7, 1);
  ctx.fillRect(33, 22 + hy, 1, 5);
  ctx.fillRect(41, 22 + hy, 1, 5);
  // Bridge
  ctx.fillRect(31, 23 + hy, 2, 1);
  // Temple arms
  ctx.fillRect(20, 23 + hy, 2, 1);
  ctx.fillRect(42, 23 + hy, 2, 1);
  // Subtle glass glint
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(24, 22 + hy, 1, 1);
  ctx.fillRect(35, 22 + hy, 1, 1);

  // --- Secret DJ Shutter Shades drop down onto Dadi's glasses in Disco Party mode! ---
  if (shadesDrop > 0.01) {
    const sy = Math.round((1 - shadesDrop) * -18) + hy;
    // Frame bar
    ctx.fillStyle = '#111622';
    ctx.fillRect(21, 21 + sy, 22, 6);
    ctx.fillRect(20, 22 + sy, 2, 2);
    ctx.fillRect(42, 22 + sy, 2, 2);
    // Neon shutter slats
    const slatCol = reducedMotion ? '#57f0ff' : (Math.floor(tick / 3) % 2 === 0 ? '#57f0ff' : '#ff6ad5');
    ctx.fillStyle = slatCol;
    ctx.fillRect(22, 22 + sy, 8, 1);
    ctx.fillRect(22, 24 + sy, 8, 1);
    ctx.fillRect(34, 22 + sy, 8, 1);
    ctx.fillRect(34, 24 + sy, 8, 1);
    ctx.fillStyle = '#ffd85b';
    ctx.fillRect(22, 26 + sy, 8, 1);
    ctx.fillRect(34, 26 + sy, 8, 1);
    // Specular flash stripe
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(23, 22 + sy, 2, 1);
    ctx.fillRect(35, 22 + sy, 2, 1);
  }

  // --- Royal Golden Crown (unlocked via Konami Code ↑↑↓↓←→←→!) ---
  if (golden) {
    const cy = hy - 1;
    ctx.fillStyle = '#b9770e';
    ctx.fillRect(23, 9 + cy, 18, 4);
    ctx.fillStyle = '#ffd85b';
    ctx.fillRect(24, 10 + cy, 16, 2);
    // Three crown peaks
    ctx.fillRect(23, 5 + cy, 3, 5);
    ctx.fillRect(30, 3 + cy, 4, 7);
    ctx.fillRect(38, 5 + cy, 3, 5);
    ctx.fillStyle = '#fff5c2';
    ctx.fillRect(24, 5 + cy, 1, 2);
    ctx.fillRect(31, 3 + cy, 2, 2);
    ctx.fillRect(39, 5 + cy, 1, 2);
    // Ruby & emerald jewels
    ctx.fillStyle = '#e63946';
    ctx.fillRect(31, 9 + cy, 2, 2);
    ctx.fillStyle = '#2ecc71';
    ctx.fillRect(25, 10 + cy, 2, 1);
    ctx.fillRect(37, 10 + cy, 2, 1);
    // Sweeping shimmer glint across the royal crown peaks
    if (!reducedMotion) {
      const sp = tick % 24;
      if (sp < 6) {
        ctx.fillStyle = '#ffffff';
        const gx = sp < 2 ? 24 : sp < 4 ? 31 : 39;
        const gy = sp < 2 ? 4 : sp < 4 ? 2 : 4;
        ctx.fillRect(gx, gy + cy, 1, 3);
        ctx.fillRect(gx - 1, gy + 1 + cy, 3, 1);
      }
    }
  }

  // Soft nose + laugh lines (+ dainty gold nose ring/nath when Golden Dadi!)
  ctx.fillStyle = pal.skinShade;
  ctx.fillRect(31, 26 + hy, 2, 3);
  ctx.fillRect(25, 28 + hy, 1, 2);
  ctx.fillRect(38, 28 + hy, 1, 2);
  if (golden) {
    ctx.fillStyle = '#ffd85b';
    ctx.fillRect(33, 28 + hy, 2, 1);
    ctx.fillRect(34, 29 + hy, 1, 1);
    ctx.fillStyle = '#fff9d6';
    ctx.fillRect(34, 28 + hy, 1, 1);
  }

  // Warm gentle smile — iconic gleaming GOLD TEETH grin when Golden Dadi!
  if (golden) {
    ctx.fillStyle = '#6f2e24';
    ctx.fillRect(28, 30 + hy, 8, 3);
    ctx.fillStyle = '#ffd85b';
    ctx.fillRect(29, 31 + hy, 6, 2);
    ctx.fillStyle = '#c4830a';
    ctx.fillRect(30, 31 + hy, 1, 2);
    ctx.fillRect(33, 31 + hy, 1, 2);
    // Specular tooth highlights
    ctx.fillStyle = '#fff9c4';
    ctx.fillRect(29, 31 + hy, 1, 1);
    ctx.fillRect(31, 31 + hy, 2, 1);
    ctx.fillRect(34, 31 + hy, 1, 1);
    // Cheeky corner grin curve
    ctx.fillStyle = '#8b4338';
    ctx.fillRect(27, 30 + hy, 1, 1);
    ctx.fillRect(36, 30 + hy, 1, 1);
    // Animated tooth *bling!* starburst glint
    if (!reducedMotion && (tick % 20 < 4)) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(35, 30 + hy, 1, 3);
      ctx.fillRect(34, 31 + hy, 3, 1);
    }
  } else {
    ctx.fillStyle = '#8b4338';
    ctx.fillRect(29, 31 + hy, 6, 1);
    ctx.fillRect(28, 30 + hy, 1, 1);
    ctx.fillRect(35, 30 + hy, 1, 1);
    if (namaste || celebrate || party) {
      ctx.fillStyle = '#fff5ea';
      ctx.fillRect(30, 31 + hy, 4, 1);
    }
  }

  // --- Hands: BHANGRA DANCE when party mode is ON, or HELD NAMASTE when chat is open ---
  if (party) {
    const leftUp = beat === 0 || beat === 1 || beat === 3;
    const rightUp = beat === 1 || beat === 2 || beat === 3;
    const lArmY = leftUp ? 27 : 44;
    const rArmY = rightUp ? 27 : 44;
    // Left arm
    ctx.fillStyle = pal.border;
    ctx.fillRect(9, lArmY + 8, 8, 9);
    ctx.fillStyle = golden ? '#ffd85b' : pal.gold;
    ctx.fillRect(10, lArmY + (golden ? 5 : 6), 5, golden ? 3 : 2);
    ctx.fillStyle = pal.skin;
    ctx.fillRect(9, lArmY, 6, 7);
    ctx.fillRect(8, lArmY - 2, 2, 3);
    ctx.fillRect(14, lArmY - 2, 2, 3);
    if (golden) {
      // Chunky diamond & ruby gold rings on dancing left hand
      ctx.fillStyle = '#ffd85b';
      ctx.fillRect(8, lArmY + 1, 3, 2);
      ctx.fillRect(13, lArmY + 1, 3, 2);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(9, lArmY, 1, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(14, lArmY, 1, 1);
    }
    // Right arm
    ctx.fillStyle = pal.border;
    ctx.fillRect(47, rArmY + 8, 8, 9);
    ctx.fillStyle = golden ? '#ffd85b' : pal.gold;
    ctx.fillRect(49, rArmY + (golden ? 5 : 6), 5, golden ? 3 : 2);
    ctx.fillStyle = pal.skin;
    ctx.fillRect(49, rArmY, 6, 7);
    ctx.fillRect(48, rArmY - 2, 2, 3);
    ctx.fillRect(54, rArmY - 2, 2, 3);
    if (golden) {
      // Chunky emerald & diamond gold rings on dancing right hand
      ctx.fillStyle = '#ffd85b';
      ctx.fillRect(48, rArmY + 1, 3, 2);
      ctx.fillRect(53, rArmY + 1, 3, 2);
      ctx.fillStyle = '#2ecc71';
      ctx.fillRect(49, rArmY, 1, 1);
      ctx.fillStyle = '#57f0ff';
      ctx.fillRect(54, rArmY, 1, 1);
    }
  } else if (namaste) {
    const ny = breathe;
    // Sleeves / forearms coming softly inward from saree shoulders
    ctx.fillStyle = pal.border;
    ctx.fillRect(16, 48 + ny, 9, 7);
    ctx.fillRect(39, 48 + ny, 9, 7);
    ctx.fillStyle = pal.borderGold;
    ctx.fillRect(24, 48 + ny, 1, 7);
    ctx.fillRect(39, 48 + ny, 1, 7);
    // Gold bangles at wrists (stacked royal kadas when Golden Dadi!)
    ctx.fillStyle = golden ? '#ffd85b' : pal.gold;
    ctx.fillRect(golden ? 25 : 26, 49 + ny, golden ? 3 : 2, 6);
    ctx.fillRect(36, 49 + ny, golden ? 3 : 2, 6);
    if (golden) {
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(25, 50 + ny, 1, 4);
      ctx.fillRect(38, 50 + ny, 1, 4);
    }
    // Palms pressed together in classic Namaste!
    ctx.fillStyle = pal.skinShade;
    ctx.fillRect(28, 43 + ny, 8, 13);
    ctx.fillStyle = pal.skin;
    ctx.fillRect(29, 41 + ny, 6, 14);
    ctx.fillRect(30, 39 + ny, 4, 3);
    ctx.fillRect(31, 37 + ny, 2, 2); // fingertips pointing softly up
    // Center seam between joined palms
    ctx.fillStyle = pal.skinShade;
    ctx.fillRect(31, 39 + ny, 1, 15);
    ctx.fillStyle = pal.skinLight;
    ctx.fillRect(29, 43 + ny, 1, 7);
    ctx.fillRect(34, 43 + ny, 1, 7);
    // Jeweled gold rings gleaming along Namaste fingers when Golden Dadi!
    if (golden) {
      ctx.fillStyle = '#ffd85b';
      ctx.fillRect(28, 43 + ny, 3, 2);
      ctx.fillRect(33, 45 + ny, 3, 2);
      ctx.fillRect(29, 47 + ny, 2, 2);
      ctx.fillStyle = '#e63946'; // ruby ring
      ctx.fillRect(29, 43 + ny, 1, 1);
      ctx.fillStyle = '#2ecc71'; // emerald ring
      ctx.fillRect(34, 45 + ny, 1, 1);
      ctx.fillStyle = '#ffffff'; // solitaire diamond ring
      ctx.fillRect(29, 47 + ny, 1, 1);
      if (!reducedMotion && (tick % 16 < 4)) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(28, 42 + ny, 1, 3);
        ctx.fillRect(27, 43 + ny, 3, 1);
      }
    }

    // Subtle twinkling golden sparkles around Namaste hands
    if (!reducedMotion) {
      const sp = [
        [22, 40, 0],
        [42, 41, 14],
        [19, 49, 28],
        [45, 48, 8],
        [32, 35, 19],
      ];
      sp.forEach(([sx, sy, off]) => {
        const phase = (tick + off) % 36;
        if (phase < 16) {
          ctx.fillStyle = pal.sparkle;
          const dy = Math.floor(phase / 6);
          ctx.fillRect(sx, sy - dy, 2, 2);
          if (phase < 8) {
            ctx.fillRect(sx - 1, sy - dy, 1, 1);
            ctx.fillRect(sx + 2, sy - dy, 1, 1);
          }
        }
      });
    }
  }

  // --- Disco Confetti inside portrait during party mode ---
  if (party && !reducedMotion) {
    const confetti = [
      [6, 3, '#ff6ad5'],
      [18, 9, '#57f0ff'],
      [30, 18, '#ffd85b'],
      [44, 5, '#7eff9b'],
      [56, 14, '#ff7b54'],
      [12, 24, '#c084fc'],
      [50, 28, '#57f0ff'],
    ];
    confetti.forEach(([cx, off, col]) => {
      const py = ((tick * 2.1 + off * 3.5) % 68) - 4;
      const sway = Math.round(Math.sin(tick * 0.25 + off) * 3);
      ctx.fillStyle = col;
      ctx.fillRect(cx + sway, Math.round(py), 3, 2);
    });
  }

  // --- Secret Easter Egg Celebration: Golden Halo + Falling Marigolds ---
  if (celebrate) {
    ctx.strokeStyle = 'rgba(255, 214, 112, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(32, 22 + hy, 18, 19, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (!reducedMotion) {
      const petals = [
        [8, 0, '#ff9c2a'],
        [18, 11, '#ffd256'],
        [28, 22, '#f07124'],
        [40, 7, '#ffc43d'],
        [52, 18, '#ff8e26'],
        [13, 30, '#ffd86b'],
        [47, 34, '#f26d21'],
      ];
      petals.forEach(([px, off, color]) => {
        const py = ((tick * 1.6 + off * 4) % 68) - 4;
        const sway = Math.round(Math.sin(tick * 0.14 + off) * 3);
        ctx.fillStyle = color;
        ctx.fillRect(px + sway, Math.round(py), 3, 2);
        ctx.fillStyle = '#ffe9a3';
        ctx.fillRect(px + sway + 1, Math.round(py), 1, 1);
      });
    }
  }
  ctx.restore();
}

function matchEasterEggOrOfflineReply(rawText) {
  const text = rawText.trim().toLowerCase();

  // Easter eggs (always work online or offline!)
  if (/\b(namaste|pranam|pranaam|aashirwad|ashirwad|bless|paon)\b/.test(text)) {
    return {
      reply: 'Jeete raho, beta! 🙏 May your home always echo with laughter, good stories, and warm tea.',
      celebrate: true,
    };
  }
  if (/\b(chai|tea|parle|biscuit|adrak)\b/.test(text)) {
    return {
      reply: 'Adrak wali chai ready hai! Sit by the courtyard fire and tell me one story before it cools.',
      celebrate: false,
    };
  }
  if (/\b(achaar|achar|pickle|mango|aam)\b/.test(text)) {
    return {
      reply: 'Shhh… the secret is mustard oil, sun on the chhat for seven mornings, and never letting anyone open the jar with a wet spoon. Try checking the Bagh room!',
      celebrate: true,
    };
  }
  if (/\b(lahore|1947|shutter|partition|fabric)\b/.test(text)) {
    return {
      reply: 'Some say the shutters in Lahore were blue, others remember faded green. We keep every voice side by side here — memory is softer than history books.',
      celebrate: false,
    };
  }
  if (/\b(laddoo|laddu|mithai|gulab|sweet)\b/.test(text)) {
    return {
      reply: 'Check the steel dabba on the third shelf behind the chana dal, beta. I kept two extra just for you.',
      celebrate: true,
    };
  }
  if (/\b(disco|party|dance|naach|nach|bhangra|boogie|dj)\b/.test(text)) {
    return {
      reply: 'Balle balle beta! Drop the disco ball — Dadi is hitting the courtyard dance floor! Tap the 🥚 or disco ball anytime to stop.',
      celebrate: true,
      toggleParty: true,
    };
  }
  if (/\b(golden off|remove crown|normal dadi|take off crown)\b/.test(text)) {
    markGolden(false);
    return {
      reply: 'Accha beta, putting the crown, gold teeth, and rings back in the steel almirah for now. Type "golden" anytime to bring the bling back!',
      celebrate: false,
      lockGolden: true,
    };
  }
  if (/\b(bling|gold teeth|teeth|tooth|rings|ring|necklace|rani haar|drip|flex)\b/.test(text)) {
    markGolden(true);
    return {
      reply: 'Heh heh! Look at the 24-karat smile, ruby-emerald rings, stacked kadas, and Rani Haar, beta — Dadi Ji never loses her shine! ✨👑',
      celebrate: true,
      unlockGolden: true,
    };
  }
  if (/\b(konami|golden|crown|secret code|up up)\b/.test(text) || /↑\s*↑\s*↓\s*↓/.test(rawText)) {
    markGolden(true);
    return {
      reply: '👑 Golden Dadi unlocked! Jeete raho, legend — check out the royal crown, gleaming gold teeth, jeweled rings, and Rani Haar (works with ↑ ↑ ↓ ↓ ← → ← → too)!',
      celebrate: true,
      unlockGolden: true,
    };
  }
  if (/\b(easter|secret|halo|magic)\b/.test(text)) {
    markBlessed();
    return {
      reply: 'Arre wah, you found Dadi’s secret! Marigolds for you, beta. Tip: try clicking my face 5 times quickly too!',
      celebrate: true,
    };
  }
  if (/\b(radio|sewing|charpai|neem|swing)\b/.test(text)) {
    return {
      reply: 'Everything in our courtyard holds someone’s voice — walk close and press E to listen without changing anyone’s version.',
      celebrate: false,
    };
  }
  if (/\b(sarvam|hackathon|who made|built)\b/.test(text)) {
    return {
      reply: 'This whole courtyard was stitched together with love and Sarvam AI — Saaras, 105B, Prism, Dictate, Embeddings, Mayura, Bulbul, and Document AI.',
      celebrate: true,
    };
  }

  // Helpful built-in Virasat guidance
  if (/\b(walk|move|control|wasd|arrow|key)\b/.test(text)) {
    return {
      reply: 'Click/tap anywhere in the courtyard or use WASD / Arrow keys to walk, beta. Step near a glowing clue and press E to listen.',
    };
  }
  if (/\b(record|voice|add|memory|save)\b/.test(text)) {
    return {
      reply: 'Tap "Record memory" below the courtyard (or open Studio) to speak in any of 10 Indian languages. You always review before saving.',
    };
  }
  if (/\b(stor|compar|disput|perspect|prism|document|scan)\b/.test(text)) {
    return {
      reply: 'Open Menu (☰) → Stories · Perspectives to read every family version side by side, filter disputed stories, compare with AI, or scan letters.',
    };
  }
  if (/\b(capsule|time|lock|seal|guardian|birthday)\b/.test(text)) {
    return {
      reply: 'Open Menu (☰) → Capsules · Time locks to seal a letter for a future date, birthday, or milestone confirmed by a Memory Guardian.',
    };
  }
  if (/\b(bonfire|gather|call|private|rewind)\b/.test(text)) {
    return {
      reply: 'Visit Menu (☰) → Gather · Bonfire. Everything starts muted with consent off — and if you start a private call, it stays tucked at bottom-right while you browse.',
    };
  }
  if (/\b(family|login|sign|account|invite|share)\b/.test(text)) {
    return {
      reply: 'Open Menu (☰) → Family space to sign in to a private real-account courtyard, or use Studio → Invite to send a one-question link.',
    };
  }
  if (/\b(theme|sunlit|1940|twilight|dark|light|still|sound|mute)\b/.test(text)) {
    return {
      reply: 'Use the Theme dropdown at the top right for Twilight, 1940s black & white film, or warm Sunlit daylight — and toggle ✨ or 🔊 beside it anytime.',
    };
  }
  if (/\b(this page|here|what can i do|where am i)\b/.test(text)) {
    const p = location.pathname;
    if (p === '/gather') return { reply: 'You’re at the bonfire! You can unmute, grant consent, try 60s Memory rewind, start a private 1:1 call (stays bottom-right!), or approve 7-day AI curation drafts.' };
    if (p === '/stories') return { reply: 'You’re in Stories & perspectives — compare accounts side by side, filter disputed stories, listen or translate in 10 languages, add your voice, or scan old letters!' };
    if (p === '/capsules') return { reply: 'You’re in Time capsules! Tap "+ Seal a capsule" to lock a letter for a future date, birthday, or milestone confirmed by a Memory Guardian.' };
    if (p === '/family') return { reply: 'This is your private real-account Family space — completely separate from the fictional demo museum.' };
    return { reply: 'You’re in the Courtyard! Walk with click/tap or WASD, press E near a clue, switch rooms from the top bar, or open Studio to record a memory.' };
  }
  if (/\b(language|hindi|tamil|bengali|marathi|telugu|punjabi|gujarati|kannada|malayalam|odia|hinglish)\b/.test(text)) {
    return { reply: 'We speak 10 Indian languages beta — Hindi, English, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, and Odia via Sarvam Saaras, Mayura, and Bulbul!' };
  }
  if (/\b(privacy|safe|private|who can see|audience|consent)\b/.test(text)) {
    return { reply: 'Nobody hears your memories unless you choose their audience. Calls always start muted with consent off, and private drafts stay only with you.' };
  }
  if (/\b(thank|thanks|shukriya|dhanyavad)\b/.test(text)) {
    return { reply: 'Khush raho, beta! Anytime you want to sit by the courtyard fire, I’m right here.', celebrate: true };
  }
  if (/\b(story|proverb|wisdom|advice|quote)\b/.test(text)) {
    const proverbs = [
      'A house becomes a home the day someone remembers where the tea tins used to be.',
      'We don’t keep memories to win arguments, beta — we keep them so every voice still has a chair.',
      'Old photographs show who stood together; old voices show why they were laughing.',
    ];
    return { reply: proverbs[Math.floor(Math.random() * proverbs.length)] };
  }
  if (/\b(hello|hi|hey|hii|yo|sup|help)\b/.test(text)) {
    return {
      reply: 'Namaste beta! Ask me what you can do on this page, how to record a memory, or try saying "chai", "achaar", or "wisdom"…',
    };
  }

  return null;
}

export function initDadi({ getEra, isReducedMotion, isSoundOff } = {}) {
  if (typeof document === 'undefined' || document.getElementById('dadi-widget')) return;

  let isOpen = false;
  let celebrateUntil = 0;
  let lookX = 0;
  let lookY = 0;
  let rapidClicks = [];
  let busy = false;
  let blessed = readBlessed();
  let golden = readGolden();
  let partyOn = readParty();
  let shadesDrop = partyOn ? 1 : 0;
  const chatHistory = [];

  // Disco ball + ambient disco light overlay (lives at body level, click ball to stop!)
  const discoStage = document.createElement('div');
  discoStage.id = 'dadi-disco-stage';
  discoStage.className = 'dadi-disco-stage';
  discoStage.setAttribute('aria-hidden', 'true');
  discoStage.innerHTML = `
    <div class="dadi-disco-lights">
      <span class="disco-beam b1"></span>
      <span class="disco-beam b2"></span>
      <span class="disco-beam b3"></span>
      <span class="disco-beam b4"></span>
      <span class="disco-beam b5"></span>
      <span class="disco-beam b6"></span>
    </div>
    <button type="button" id="dadi-disco-ball" class="dadi-disco-ball" title="Stop disco party" aria-label="Stop disco party">
      <span class="disco-chain"></span>
      <canvas id="dadi-disco-canvas" width="48" height="48"></canvas>
    </button>
    <div class="dadi-disco-sparkles">
      <span></span><span></span><span></span><span></span><span></span><span></span>
      <span></span><span></span><span></span><span></span><span></span><span></span>
    </div>
    <div class="dadi-disco-strobe"></div>
    <div class="dadi-disco-floor"></div>
    <button type="button" id="dadi-disco-marquee" class="dadi-disco-marquee" aria-label="Stop courtyard disco night">
      <span>🪩 COURTYARD DISCO NIGHT · CLICK DISCO BALL OR 🥚 TO STOP · BALLE BALLE! &nbsp;&nbsp;&nbsp; 🪩 COURTYARD DISCO NIGHT · CLICK DISCO BALL OR 🥚 TO STOP · BALLE BALLE! &nbsp;&nbsp;&nbsp;</span>
    </button>
  `;
  document.body.appendChild(discoStage);
  const discoCanvas = discoStage.querySelector('#dadi-disco-canvas');
  const discoCtx = discoCanvas?.getContext('2d');
  if (discoCtx) discoCtx.imageSmoothingEnabled = false;
  const marqueeBtn = discoStage.querySelector('#dadi-disco-marquee');

  // Full-screen marigold & glitter confetti cannon canvas
  const confettiCanvas = document.createElement('canvas');
  confettiCanvas.id = 'dadi-confetti-canvas';
  confettiCanvas.className = 'dadi-confetti-canvas';
  confettiCanvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(confettiCanvas);
  const confettiCtx = confettiCanvas.getContext('2d');
  let confettiPieces = [];
  let confettiRaf = 0;

  function fireConfettiBurst(double = false, { coins = false } = {}) {
    if ((typeof isReducedMotion === 'function' && isReducedMotion()) || !confettiCtx) return;
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
    const colors = ['#ff9c2a', '#ffd85b', '#ff6ad5', '#57f0ff', '#7eff9b', '#fff5d6', '#b88cff'];
    const count = double ? 140 : 90;
    if (confettiPieces.length > 240) confettiPieces.splice(0, confettiPieces.length - 240 + count);
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const angle = fromLeft
        ? (-Math.PI * 0.44 + Math.random() * 0.34)
        : (-Math.PI * 0.56 - Math.random() * 0.34);
      const speed = 9 + Math.random() * 11;
      confettiPieces.push({
        x: fromLeft ? 16 : confettiCanvas.width - 16,
        y: confettiCanvas.height - 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: coins ? (8 + Math.floor(Math.random() * 5)) : (5 + Math.floor(Math.random() * 6)),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        spin: Math.random() * Math.PI,
        vspin: coins ? (0.14 + Math.random() * 0.16) : 0,
        color: colors[i % colors.length],
        isCoin: Boolean(coins),
        life: 1,
      });
    }
    if (!confettiRaf) {
      const stepConfetti = () => {
        confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
        confettiPieces = confettiPieces.filter(p => p.life > 0.02 && p.y < confettiCanvas.height + 40);
        for (const p of confettiPieces) {
          p.vy += 0.26;
          p.vx *= 0.992;
          p.x += p.vx;
          p.y += p.vy;
          p.rot += p.vrot;
          p.spin += p.vspin;
          p.life -= 0.008;
          confettiCtx.save();
          confettiCtx.globalAlpha = Math.max(0, p.life);
          confettiCtx.translate(p.x, p.y);
          if (p.isCoin) {
            const wScale = Math.max(0.22, Math.abs(Math.cos(p.spin)));
            const r = p.size / 2;
            confettiCtx.fillStyle = '#b9770e';
            confettiCtx.beginPath();
            confettiCtx.ellipse(0, 0, r * wScale, r, 0, 0, Math.PI * 2);
            confettiCtx.fill();
            confettiCtx.fillStyle = '#ffd85b';
            confettiCtx.beginPath();
            confettiCtx.ellipse(0, 0, r * 0.78 * wScale, r * 0.78, 0, 0, Math.PI * 2);
            confettiCtx.fill();
            confettiCtx.fillStyle = '#fff9d6';
            confettiCtx.fillRect(-1 * wScale, -r * 0.45, Math.max(1, 2 * wScale), r * 0.42);
          } else {
            confettiCtx.rotate(p.rot);
            confettiCtx.fillStyle = p.color;
            confettiCtx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          }
          confettiCtx.restore();
        }
        if (confettiPieces.length) confettiRaf = requestAnimationFrame(stepConfetti);
        else {
          confettiRaf = 0;
          confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
        }
      };
      confettiRaf = requestAnimationFrame(stepConfetti);
    }
  }

  // Synthesized retro Dhol / Disco beat via Web Audio API (zero MP3s, respects Sound toggle!)
  let beatCtx = null;
  let beatTimer = 0;
  let beatStep = 0;
  const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];

  function playDholTick() {
    if (!partyOn) return;
    if (typeof isSoundOff === 'function' && isSoundOff()) return;
    if (!beatCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { beatCtx = new AC(); } catch { return; }
    }
    if (beatCtx.state === 'suspended') beatCtx.resume().catch(() => {});
    const now = beatCtx.currentTime;
    const step = beatStep++ % 8;

    // Warm dholki low thump ("Dha") on beats 0, 3, 4, 6
    if (step === 0 || step === 3 || step === 4 || step === 6) {
      const osc = beatCtx.createOscillator();
      const gain = beatCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(step === 0 ? 150 : 128, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(beatCtx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }
    // Crisp high slap ("Ta") on 2, 6
    if (step === 2 || step === 6) {
      const slap = beatCtx.createOscillator();
      const sg = beatCtx.createGain();
      slap.type = 'square';
      slap.frequency.setValueAtTime(340, now);
      slap.frequency.exponentialRampToValueAtTime(160, now + 0.05);
      sg.gain.setValueAtTime(0.024, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      slap.connect(sg).connect(beatCtx.destination);
      slap.start(now);
      slap.stop(now + 0.08);
    }
    // Funky retro disco bass pulse
    const bass = beatCtx.createOscillator();
    const bg = beatCtx.createGain();
    bass.type = 'sawtooth';
    bass.frequency.setValueAtTime(bassNotes[step], now);
    const flt = beatCtx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(420, now);
    bg.gain.setValueAtTime(0.02, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    bass.connect(flt).connect(bg).connect(beatCtx.destination);
    bass.start(now);
    bass.stop(now + 0.22);
  }

  function startBeat() {
    if (beatTimer) return;
    beatStep = 0;
    beatTimer = window.setInterval(playDholTick, 258); // ~116 BPM eighth-note groove
  }
  function stopBeat() {
    if (beatTimer) {
      clearInterval(beatTimer);
      beatTimer = 0;
    }
  }

  // Mount the 🥚 Easter egg toggle right to the right of the volume (#toggle-sound) button
  let partyBtn = null;
  const topControls = document.querySelector('.top-controls');
  if (topControls) {
    partyBtn = document.createElement('button');
    partyBtn.type = 'button';
    partyBtn.id = 'dadi-party-btn';
    partyBtn.className = 'emoji-toggle dadi-egg-top';
    partyBtn.setAttribute('aria-pressed', 'false');
    partyBtn.title = 'Surprise Easter egg';
    partyBtn.setAttribute('aria-label', 'Toggle disco party Easter egg');
    partyBtn.innerHTML = phosphorIcon('egg', 17);
    const soundBtn = document.getElementById('toggle-sound');
    if (soundBtn && soundBtn.parentNode === topControls) {
      soundBtn.after(partyBtn);
    } else {
      topControls.appendChild(partyBtn);
    }
  }

  const root = document.createElement('div');
  root.id = 'dadi-widget';
  root.className = 'dadi-widget';
  root.innerHTML = `
    <section id="dadi-panel" class="dadi-panel" aria-label="Chat with Dadi Ji" hidden>
      <header class="dadi-head">
        <div class="dadi-head-portrait">
          <canvas id="dadi-head-canvas" width="64" height="64" aria-hidden="true"></canvas>
        </div>
        <div class="dadi-head-meta">
          <strong>Dadi Ji <button type="button" id="dadi-golden-badge" class="dadi-golden-badge" title="Click for a royal gold blessing!"${golden ? '' : ' hidden'}>👑 Golden</button></strong>
          <small id="dadi-subtitle">${blessed ? 'Favourite grandchild · Namaste' : 'Your courtyard guide'}</small>
        </div>
        <button type="button" id="dadi-close" class="mini dadi-close" aria-label="Close chat with Dadi Ji">×</button>
      </header>
      <div id="dadi-messages" class="dadi-messages" role="log" aria-live="polite"></div>
      <div class="dadi-chips" aria-label="Quick questions">
        <button type="button" class="mini" data-dadi-q="How do I walk?">How to walk</button>
        <button type="button" class="mini" data-dadi-q="How do I record a memory?">Add memory</button>
        <button type="button" class="mini" data-dadi-q="Tell me about chai">Chai?</button>
        <button type="button" id="dadi-bling-chip" class="mini dadi-bling-chip" data-dadi-q="Show me your bling"${golden ? '' : ' hidden'}>✨ Bling</button>
      </div>
      <form id="dadi-form" class="dadi-form">
        <input id="dadi-input" type="text" maxlength="240" placeholder="Ask Dadi Ji anything…" autocomplete="off" aria-label="Message Dadi Ji">
        <button type="submit" id="dadi-send" class="primary">Ask</button>
      </form>
    </section>
    <div id="dadi-bubble" class="dadi-bubble" hidden role="status"></div>
    <div class="dadi-launcher-wrap">
      <div class="dadi-gold-orbit" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span><span></span>
      </div>
      <button type="button" id="dadi-launcher" class="dadi-launcher" aria-expanded="false" aria-controls="dadi-panel" aria-label="Talk to Dadi Ji" title="Ask Dadi Ji">
        <canvas id="dadi-canvas" width="64" height="64" aria-hidden="true"></canvas>
      </button>
    </div>
  `;
  document.body.appendChild(root);

  const panel = root.querySelector('#dadi-panel');
  const launcher = root.querySelector('#dadi-launcher');
  const closeBtn = root.querySelector('#dadi-close');
  const messagesEl = root.querySelector('#dadi-messages');
  const form = root.querySelector('#dadi-form');
  const input = root.querySelector('#dadi-input');
  const sendBtn = root.querySelector('#dadi-send');
  const bubbleEl = root.querySelector('#dadi-bubble');
  const subtitleEl = root.querySelector('#dadi-subtitle');
  const goldenBadgeEl = root.querySelector('#dadi-golden-badge');
  const blingChipEl = root.querySelector('#dadi-bling-chip');
  const discoBallBtn = discoStage.querySelector('#dadi-disco-ball');

  function syncPartyUI({ announce = false, burst = false } = {}) {
    document.body.classList.toggle('is-disco-party', partyOn);
    document.body.classList.toggle('is-golden-dadi', golden);
    root.classList.toggle('is-party', partyOn);
    root.classList.toggle('is-golden', golden);
    discoStage.classList.toggle('is-active', partyOn);
    discoStage.setAttribute('aria-hidden', String(!partyOn));
    if (partyBtn) {
      partyBtn.setAttribute('aria-pressed', String(partyOn));
      partyBtn.innerHTML = phosphorIcon(partyOn ? 'disco-ball' : 'egg', 17);
      partyBtn.title = partyOn ? 'Stop disco party' : 'Surprise Easter egg';
    }
    if (subtitleEl) {
      subtitleEl.textContent = partyOn
        ? (golden ? 'Golden Disco Dadi!' : 'Disco Dadi · Party mode!')
        : (golden ? 'Golden Dadi · Legend' : (blessed ? 'Favourite grandchild · Namaste' : 'Your courtyard guide'));
    }
    if (goldenBadgeEl) goldenBadgeEl.hidden = !golden;
    if (blingChipEl) blingChipEl.hidden = !golden;
    if (partyOn) {
      startBeat();
      if (burst) fireConfettiBurst(false);
    } else {
      stopBeat();
    }
    if (announce && !isOpen) {
      showBubble(partyOn ? 'Balle balle! Click the disco ball or 🥚 to stop!' : 'Phew! Back to chai time, beta.', 3800);
    }
  }

  function setParty(next, opts = {}) {
    const turningOn = Boolean(next) && !partyOn;
    partyOn = Boolean(next);
    writeParty(partyOn);
    syncPartyUI({ ...opts, burst: turningOn || opts.burst });
  }

  partyBtn?.addEventListener('click', () => setParty(!partyOn, { announce: true }));
  discoBallBtn?.addEventListener('click', () => setParty(false, { announce: true }));
  marqueeBtn?.addEventListener('click', () => setParty(false, { announce: true }));
  goldenBadgeEl?.addEventListener('click', () => {
    if (!golden) return;
    triggerCelebrate(4200);
    fireConfettiBurst(true, { coins: true });
    const lines = [
      '✨ Jeete raho, beta! Extra gold sparkle blessings for you!',
      '💍 See these ruby rings and gold teeth? Straight from the 1978 wedding!',
      '👑 24-karat aashirwad incoming — call your Nani too!',
    ];
    addMessage('dadi', lines[Math.floor(Math.random() * lines.length)]);
  });
  syncPartyUI({ announce: false });

  // Secret Konami Code (↑ ↑ ↓ ↓ ← → ← →) unlocks permanent GOLDEN DADI crown!
  const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright'];
  let konamiIdx = 0;
  window.addEventListener('keydown', e => {
    if (e.target?.closest?.('input,textarea,select')) return;
    const k = String(e.key || '').toLowerCase();
    if (k === KONAMI[konamiIdx]) {
      konamiIdx++;
      if (konamiIdx === KONAMI.length) {
        konamiIdx = 0;
        golden = true;
        markGolden();
        triggerCelebrate(5500);
        fireConfettiBurst(true);
        syncPartyUI({ announce: false });
        const msg = '👑 Golden Dadi unlocked! Jeete raho, legend — you found the royal crown!';
        if (isOpen) addMessage('dadi', msg);
        else showBubble(msg, 5200);
      }
    } else {
      konamiIdx = k === KONAMI[0] ? 1 : 0;
    }
  });

  const btnCanvas = root.querySelector('#dadi-canvas');
  const headCanvas = root.querySelector('#dadi-head-canvas');
  const btnCtx = btnCanvas?.getContext('2d');
  const headCtx = headCanvas?.getContext('2d');
  if (btnCtx) btnCtx.imageSmoothingEnabled = false;
  if (headCtx) headCtx.imageSmoothingEnabled = false;

  let bubbleTimer = 0;
  function showBubble(text, ms = 4200) {
    if (!bubbleEl) return;
    bubbleEl.textContent = text;
    bubbleEl.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = window.setTimeout(() => { bubbleEl.hidden = true; }, ms);
  }

  function addMessage(role, text) {
    const row = document.createElement('div');
    row.className = `dadi-msg dadi-msg-${role}`;
    row.textContent = text;
    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  addMessage('dadi', 'Namaste beta! Ask me how to explore the courtyard, save memories, or find family stories.');

  function triggerCelebrate(ms = 4200) {
    celebrateUntil = Date.now() + ms;
    root.classList.add('is-celebrating');
    window.setTimeout(() => {
      if (Date.now() >= celebrateUntil) root.classList.remove('is-celebrating');
    }, ms + 50);
  }

  function setOpen(next) {
    isOpen = Boolean(next);
    root.classList.toggle('is-open', isOpen);
    document.body.classList.toggle('has-dadi-open', isOpen);
    launcher.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      bubbleEl.hidden = true;
      panel.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('is-open')));
      setTimeout(() => input?.focus({ preventScroll: true }), 120);
    } else {
      panel.classList.remove('is-open');
      window.setTimeout(() => {
        if (!isOpen) panel.hidden = true;
      }, 320);
    }
  }

  launcher.addEventListener('click', () => {
    const now = Date.now();
    rapidClicks = rapidClicks.filter(t => now - t < 1800);
    rapidClicks.push(now);

    if (rapidClicks.length >= 5) {
      rapidClicks = [];
      blessed = true;
      markBlessed();
      if (subtitleEl) subtitleEl.textContent = 'Favourite grandchild · Blessed';
      triggerCelebrate(5200);
      const blessing = 'Arre beta, bas kar! Ek baar mein itni baatein? Jeete raho — here is a shower of marigolds!';
      if (isOpen) addMessage('dadi', blessing);
      else showBubble(blessing, 5000);
      return;
    }

    setOpen(!isOpen);
  });

  closeBtn.addEventListener('click', () => setOpen(false));

  // Subtle idle eye tracking toward cursor when chat window is closed
  document.addEventListener('mousemove', e => {
    if (isOpen || (typeof isReducedMotion === 'function' && isReducedMotion())) return;
    const rect = launcher.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    lookX = dx < -60 ? -1 : dx > 60 ? 1 : 0;
    lookY = dy > 30 ? 1 : 0;
  }, { passive: true });

  function showTyping() {
    const typing = document.createElement('div');
    typing.className = 'dadi-msg dadi-msg-dadi is-typing';
    typing.setAttribute('aria-label', 'Dadi Ji is typing');
    typing.innerHTML = '<span class="dadi-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
    messagesEl.appendChild(typing);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return typing;
  }

  function wait(ms) {
    return new Promise(resolve => window.setTimeout(resolve, ms));
  }

  async function askDadi(question) {
    const q = String(question || '').trim();
    if (!q || busy) return;
    addMessage('user', q);
    if (input) input.value = '';
    busy = true;
    sendBtn.disabled = true;

    const typing = showTyping();
    const reduced = typeof isReducedMotion === 'function' && isReducedMotion();
    const minPause = reduced ? 120 : (780 + Math.min(360, q.length * 10));
    const startedAt = Date.now();

    const finishReply = async (reply, celebrate = false, toggleParty = false, unlockGolden = false, lockGolden = false) => {
      const remaining = minPause - (Date.now() - startedAt);
      if (remaining > 0) await wait(remaining);
      typing.remove();
      if (lockGolden) {
        golden = false;
        markGolden(false);
        syncPartyUI({ announce: false });
      } else if (unlockGolden) {
        golden = true;
        markGolden(true);
        fireConfettiBurst(true, { coins: true });
        syncPartyUI({ announce: false });
      }
      if (toggleParty) setParty(true, { announce: false });
      if (celebrate) triggerCelebrate(4500);
      addMessage('dadi', reply);
      chatHistory.push({ role: 'user', content: q }, { role: 'assistant', content: reply });
      if (chatHistory.length > 10) chatHistory.splice(0, chatHistory.length - 10);
    };

    try {
      const local = matchEasterEggOrOfflineReply(q);
      if (local) {
        await finishReply(local.reply, Boolean(local.celebrate), Boolean(local.toggleParty), Boolean(local.unlockGolden), Boolean(local.lockGolden));
        return;
      }

      const r = await fetch('/api/dadi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: q,
          page: location.pathname,
          history: chatHistory.slice(-6),
        }),
      });
      const data = await r.json().catch(() => ({}));
      const reply = (r.ok && data.reply)
        ? data.reply
        : 'Beta, ask me about this page, recording memories, Stories, Capsules, Gather, or themes — or say "namaste".';
      await finishReply(reply, false);
    } catch {
      await finishReply('The courtyard signal flickered, beta. Try asking about this page, Stories, Capsules, or say "namaste".', false);
    } finally {
      busy = false;
      sendBtn.disabled = false;
    }
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    askDadi(input.value);
  });

  root.querySelectorAll('[data-dadi-q]').forEach(btn => {
    btn.addEventListener('click', () => askDadi(btn.dataset.dadiQ));
  });

  // Animation loop — Namaste held while open, Bhangra dance when party mode is ON!
  // High-detail spinning 48×48 pixel disco ball with intense bright mirror flashes!
  function drawDiscoBall(ctx, tick, reduced) {
    ctx.clearRect(0, 0, 48, 48);
    const r = 21;
    const cx = 24;
    const cy = 24;
    const facets = ['#ffffff', '#57f0ff', '#ff6ad5', '#ffe863', '#7eff9b', '#a89eff', '#ff9b52'];
    // Dark chrome base sphere
    ctx.fillStyle = '#2c3448';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    for (let y = 3; y < 45; y += 3) {
      for (let x = 3; x < 45; x += 3) {
        const dx = x + 1.5 - cx;
        const dy = y + 1.5 - cy;
        const dist = Math.hypot(dx, dy) / r;
        if (dist <= 0.96) {
          const rowShift = reduced ? 0 : Math.floor(tick * 0.9 + y * 0.2);
          const idx = Math.abs(Math.floor(x / 3) + rowShift + Math.floor(y / 3) * 3) % facets.length;
          const flash = !reduced && ((idx + tick * 2 + x + y) % 5 === 0);
          if (flash) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x - 1, y - 1, 4, 4);
          } else {
            ctx.globalAlpha = dist > 0.78 ? 0.6 : 1;
            ctx.fillStyle = facets[idx];
            ctx.fillRect(x, y, 2, 2);
            ctx.globalAlpha = 1;
          }
        }
      }
    }
    // Intense top-left starburst specular highlight
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, 10, 5, 3);
    ctx.fillRect(12, 13, 4, 4);
    if (!reduced && tick % 2 === 0) {
      ctx.fillRect(15, 7, 1, 10);
      ctx.fillRect(10, 12, 11, 1);
      // Secondary bright sparkle glint
      ctx.fillRect(31, 27, 1, 7);
      ctx.fillRect(28, 30, 7, 1);
    }
  }

  let tick = 0;
  let lastDraw = 0;
  function loop(ts) {
    const reduced = typeof isReducedMotion === 'function' ? isReducedMotion() : false;
    if (reduced || ts - lastDraw >= 90) {
      lastDraw = ts;
      tick++;
      const era = typeof getEra === 'function' ? getEra() : 'twilight';
      const celebrate = Date.now() < celebrateUntil;
      // Smoothly drop DJ shutter shades onto Dadi when party starts, lift when party ends
      const targetDrop = partyOn ? 1 : 0;
      shadesDrop = reduced ? targetDrop : (shadesDrop + (targetDrop - shadesDrop) * 0.28);
      if (Math.abs(shadesDrop - targetDrop) < 0.02) shadesDrop = targetDrop;
      const frameOpts = { namaste: isOpen, party: partyOn, golden, shadesDrop, tick, lookX, lookY, era, celebrate, reducedMotion: reduced };
      if (btnCtx) drawDadiPortrait(btnCtx, frameOpts);
      if (isOpen && headCtx) drawDadiPortrait(headCtx, frameOpts);
      if (partyOn && discoCtx) drawDiscoBall(discoCtx, tick, reduced);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
