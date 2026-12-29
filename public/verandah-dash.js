import { initShell } from './shell.js';

const W = 1376;
const H = 768;
const STEP = 1 / 60;
const ASSET_BASE = '/assets/verandah-dash/';

const CFG = {
  baseSpeed: 34,
  maxSpeed: 62,
  laneSwitchDuration: 0.14,
  jumpDuration: 0.58,
  slideDuration: 0.55,
  viewDistance: 108,
  cameraDist: 16,
  playerWorldZ: 12,
  horizonYRatio: 0.6,
  topRoadWidthRatio: 0.2,
  bottomRoadWidthRatio: 0.86,
  startingLives: 3,
  targetDistance: 3000,
  chapterLength: 1000,
  postcardBasePoints: 25,
  comboWindowSec: 2.8,
  maxCombo: 5,
  invulnDuration: 1.4,
  diyaDuration: 6.0,
  mangoDashDuration: 4.0,
  mangoDashSpeedMult: 1.32,
  launchCountdownSec: 1.65,
  swipeThresholdPx: 20,
  inputBufferSec: 0.16,
  assistSpeedScale: 0.87,
  assistHitboxScale: 0.78,
  assistMagnetRadiusBonus: 0.35,
  musicVolume: 0.22,
};

const THEME = {
  bgDeep: '#20152d',
  laneBlueBase: '#d4e6f2',
  laneBlueAlt: '#3b6d9c',
  laneBlueDark: '#1f4268',
  laneBrickBase: '#c46446',
  laneBrickAlt: '#9e452f',
  laneEarthBase: '#c79c5e',
  laneEarthAlt: '#a77b43',
  curbLight: '#edd4b2',
  curbMid: '#c99f77',
  curbDark: '#7a4d36',
  fontDisplay: '"IBM Plex Mono", ui-monospace, monospace',
};

const CHAPTERS = [
  { level: 1, name: 'Golden Dusk' },
  { level: 2, name: 'Rose Lanterns' },
  { level: 3, name: 'Starlit Gate' },
];

const STORAGE = {
  bestScore: 'verandah_dash_best_score',
  bestDistance: 'verandah_dash_best_distance',
  bestCombo: 'verandah_dash_best_combo',
  assist: 'verandah_dash_assist',
};

const ASSETS = {
  courtyard_backdrop: 'courtyard_backdrop.png',
  grand_haveli_gate: 'grand_haveli_gate.png',
  heart_diya_icon: 'heart_diya_icon.png',
  postcard_hud_icon: 'postcard_hud_icon.png',
  dadi_runner_idle: 'dadi_runner_idle.png',
  dadi_runner_run: 'dadi_runner_run.png',
  dadi_runner_jump: 'dadi_runner_jump.png',
  dadi_runner_ground_slide: 'dadi_runner_ground_slide.png',
  dadi_runner_hurt: 'dadi_runner_hurt.png',
  terracotta_pots_idle: 'terracotta_pots_idle.png',
  woven_charpai_idle: 'woven_charpai_idle.png',
  laundry_clothesline_idle: 'laundry_clothesline_idle.png',
  brass_mango_cart_idle: 'brass_mango_cart_idle.png',
  golden_postcard_idle: 'golden_postcard_idle.png',
  ripe_mango_pickup_idle: 'ripe_mango_pickup_idle.png',
  verandah_lantern_idle: 'verandah_lantern_idle.png',
  marigold_garland_idle: 'marigold_garland_idle.png',
};

const $ = id => document.getElementById(id);

const shell = initShell({
  pageId: 'verandah-dash',
  isDemo: true,
  onSoundChange(off) {
    soundOff = off;
    syncBgm();
  },
});

let soundOff = shell.isSoundOff();
let assistOn = false;
try { assistOn = localStorage.getItem(STORAGE.assist) === 'true'; } catch {}

function readBest() {
  try {
    return {
      bestScore: Number(localStorage.getItem(STORAGE.bestScore) || '0') || 0,
      bestDistance: Number(localStorage.getItem(STORAGE.bestDistance) || '0') || 0,
      bestCombo: Number(localStorage.getItem(STORAGE.bestCombo) || '0') || 0,
    };
  } catch {
    return { bestScore: 0, bestDistance: 0, bestCombo: 0 };
  }
}
function saveBest(rec) {
  try {
    localStorage.setItem(STORAGE.bestScore, String(Math.floor(rec.bestScore)));
    localStorage.setItem(STORAGE.bestDistance, String(Math.floor(rec.bestDistance)));
    localStorage.setItem(STORAGE.bestCombo, String(Math.floor(rec.bestCombo)));
  } catch {}
}

class SpriteRenderer {
  constructor(configs) {
    this.configs = configs;
  }
  resolveAction(preferred) {
    if (this.configs[preferred]) return preferred;
    return this.configs.idle ? 'idle' : Object.keys(this.configs)[0];
  }
  step(state, dt) {
    const key = this.resolveAction(state.action);
    const cfg = this.configs[key];
    if (!cfg) return state;
    const next = key === state.action ? { ...state } : { action: key, frame: 0, timer: 0 };
    next.timer += dt;
    const dur = 1 / Math.max(1, cfg.fps);
    if (next.timer >= dur) {
      const adv = Math.floor(next.timer / dur);
      next.timer %= dur;
      const raw = next.frame + adv;
      next.frame = cfg.loop === false && raw >= cfg.totalFrames
        ? cfg.totalFrames - 1
        : raw % Math.max(1, cfg.totalFrames);
    }
    return next;
  }
  draw(ctx, state, x, y, width, height, images) {
    const key = this.resolveAction(state.action);
    const cfg = this.configs[key];
    if (!cfg) return;
    const img = images[cfg.asset];
    if (!img || !img.complete || !img.naturalWidth) return;
    const perRow = Math.max(1, Math.floor(img.naturalWidth / cfg.fw));
    const idx = state.frame % Math.max(1, cfg.totalFrames);
    const cx = (idx % perRow) * cfg.fw;
    const cy = Math.floor(idx / perRow) * cfg.fh;
    const b = cfg.box;
    const scale = Math.min(width / Math.max(1, b.w), height / Math.max(1, b.h));
    const dw = b.w * scale;
    const dh = b.h * scale;
    const dx = x + (width - dw) / 2;
    const dy = cfg.anchor === 'grounded' ? y + height - dh : y + (height - dh) / 2;
    ctx.drawImage(img, cx + b.x, cy + b.y, b.w, b.h, dx, dy, dw, dh);
  }
}

const renderers = {
  dadi: new SpriteRenderer({
    idle: { asset: 'dadi_runner_idle', totalFrames: 16, fw: 512, fh: 512, fps: 8, loop: true, box: { x: 160, y: 40, w: 202, h: 411 }, anchor: 'grounded' },
    run: { asset: 'dadi_runner_run', totalFrames: 16, fw: 512, fh: 512, fps: 18, loop: true, box: { x: 139, y: 53, w: 228, h: 419 }, anchor: 'grounded' },
    jump: { asset: 'dadi_runner_jump', totalFrames: 16, fw: 512, fh: 512, fps: 18, loop: false, box: { x: 129, y: 45, w: 247, h: 427 }, anchor: 'grounded' },
    ground_slide: { asset: 'dadi_runner_ground_slide', totalFrames: 16, fw: 512, fh: 512, fps: 20, loop: true, box: { x: 112, y: 40, w: 295, h: 422 }, anchor: 'grounded' },
    hurt: { asset: 'dadi_runner_hurt', totalFrames: 16, fw: 512, fh: 512, fps: 12, loop: false, box: { x: 100, y: 40, w: 297, h: 398 }, anchor: 'grounded' },
  }),
  pots: new SpriteRenderer({ idle: { asset: 'terracotta_pots_idle', totalFrames: 16, fw: 512, fh: 512, fps: 10, loop: true, box: { x: 40, y: 281, w: 432, h: 188 }, anchor: 'grounded' } }),
  charpai: new SpriteRenderer({ idle: { asset: 'woven_charpai_idle', totalFrames: 16, fw: 512, fh: 512, fps: 10, loop: true, box: { x: 46, y: 178, w: 426, h: 291 }, anchor: 'grounded' } }),
  clothesline: new SpriteRenderer({ idle: { asset: 'laundry_clothesline_idle', totalFrames: 16, fw: 512, fh: 512, fps: 10, loop: true, box: { x: 53, y: 68, w: 419, h: 401 }, anchor: 'grounded' } }),
  cart: new SpriteRenderer({ idle: { asset: 'brass_mango_cart_idle', totalFrames: 16, fw: 512, fh: 512, fps: 10, loop: true, box: { x: 40, y: 50, w: 410, h: 418 }, anchor: 'grounded' } }),
  postcard: new SpriteRenderer({ idle: { asset: 'golden_postcard_idle', totalFrames: 16, fw: 512, fh: 512, fps: 10, loop: true, box: { x: 41, y: 146, w: 431, h: 324 }, anchor: 'center' } }),
  mango: new SpriteRenderer({ idle: { asset: 'ripe_mango_pickup_idle', totalFrames: 16, fw: 512, fh: 512, fps: 10, loop: true, box: { x: 70, y: 38, w: 385, h: 432 }, anchor: 'center' } }),
  lantern: new SpriteRenderer({ idle: { asset: 'verandah_lantern_idle', totalFrames: 16, fw: 512, fh: 512, fps: 10, loop: true, box: { x: 161, y: 38, w: 188, h: 431 }, anchor: 'center' } }),
  garland: new SpriteRenderer({ idle: { asset: 'marigold_garland_idle', totalFrames: 16, fw: 512, fh: 512, fps: 10, loop: true, box: { x: 41, y: 294, w: 431, h: 175 }, anchor: 'center' } }),
};

// --- Procedural Web Audio SFX + BGM ---
let audioCtx = null;
function ensureAudio() {
  if (soundOff) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
function tone(freq, endFreq, dur, type = 'triangle', gain = 0.09, delay = 0) {
  const ac = ensureAudio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
  g.gain.setValueAtTime(0.001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}
const sfx = {
  click: () => tone(620, 420, 0.055, 'triangle', 0.055),
  jump: () => tone(260, 580, 0.14, 'triangle', 0.08),
  land: () => tone(150, 68, 0.09, 'sine', 0.09),
  coin: () => { tone(880, 1175, 0.08, 'sine', 0.075); tone(1320, 1568, 0.11, 'sine', 0.055, 0.05); },
  power: () => { tone(523, 523, 0.09, 'triangle', 0.08); tone(659, 659, 0.09, 'triangle', 0.08, 0.07); tone(784, 1046, 0.22, 'triangle', 0.09, 0.14); },
  shield: () => { tone(440, 880, 0.18, 'sine', 0.1); tone(660, 990, 0.16, 'triangle', 0.06, 0.04); },
  hit: () => tone(190, 55, 0.2, 'sawtooth', 0.09),
  chapter: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.08, i * 0.08)); },
  victory: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.26, 'triangle', 0.09, i * 0.11)); },
};

const bgm = new Audio(`${ASSET_BASE}bgm_twilight_dash.mp3`);
bgm.loop = true;
bgm.volume = CFG.musicVolume;
let status = 'START'; // START | PLAYING | PAUSED | GAME_OVER | VICTORY

function syncBgm() {
  if (soundOff || status !== 'PLAYING') {
    try { bgm.pause(); } catch {}
    return;
  }
  bgm.volume = CFG.musicVolume;
  bgm.play().catch(() => {});
}

// --- Load unique sprite sheets ---
const images = {};
let loadedCount = 0;
const assetEntries = Object.entries(ASSETS);
function preloadAssets() {
  const bar = $('vd-load-bar');
  const note = $('vd-load-note');
  return new Promise(resolve => {
    for (const [key, file] of assetEntries) {
      const img = new Image();
      img.onload = img.onerror = () => {
        loadedCount++;
        const pct = Math.round((loadedCount / assetEntries.length) * 100);
        if (bar) bar.style.width = `${pct}%`;
        if (note) note.textContent = `Loading courtyard assets… ${pct}%`;
        if (loadedCount >= assetEntries.length) resolve();
      };
      img.src = `${ASSET_BASE}${file}`;
      images[key] = img;
    }
  });
}

// --- Simulation helpers ---
function projectDepth(wz, lanePos, camLean) {
  const safeWz = Math.max(-CFG.cameraDist * 0.45, wz);
  const horizonY = H * CFG.horizonYRatio;
  const topW = W * CFG.topRoadWidthRatio;
  const bottomW = W * CFG.bottomRoadWidthRatio;
  const sMin = CFG.cameraDist / (CFG.cameraDist + CFG.viewDistance);
  const rawS = CFG.cameraDist / (CFG.cameraDist + safeWz);
  const t = (rawS - sMin) / (1 - sMin);
  const y = horizonY + t * (H - horizonY);
  const roadW = Math.max(2, topW + t * (bottomW - topW));
  const laneW = roadW / 3;
  const centerX = W * 0.5 - camLean * (1 - t * 0.35);
  return { x: centerX + lanePos * laneW, y, t, roadW, laneW, scale: Math.max(0.05, roadW / bottomW) };
}

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function createFireflies() {
  const cols = ['#ffe57a', '#ffbe55', '#fff5b8', '#ffd27d'];
  return Array.from({ length: 24 }, (_, i) => ({
    x: i < 16 ? W * (0.64 + Math.random() * 0.34) : W * (0.04 + Math.random() * 0.3),
    y: H * (0.2 + Math.random() * 0.56),
    vx: (Math.random() - 0.5) * 18,
    vy: (Math.random() - 0.5) * 14,
    phase: Math.random() * Math.PI * 2,
    size: 2 + Math.floor(Math.random() * 3),
    color: cols[i % cols.length],
  }));
}

function createStars() {
  return Array.from({ length: 42 }, (_, i) => ({
    x: Math.random() * W,
    y: Math.random() * (H * 0.44),
    size: i % 5 === 0 ? 3 : 2,
    phase: Math.random() * Math.PI * 2,
    speed: 1.5 + Math.random() * 2.5,
  }));
}

function createWorld(endless = false, startScore = 0) {
  const lanterns = [];
  for (let i = 0; i < 5; i++) {
    lanterns.push({ wz: 14 + i * (CFG.viewDistance / 4.8), anim: { action: 'idle', frame: i * 3, timer: 0 } });
  }
  const w = {
    distance: 0,
    scrollPhase: 0,
    speed: CFG.baseSpeed,
    lives: CFG.startingLives,
    maxLives: CFG.startingLives,
    postcards: 0,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    score: startScore,
    chapter: endless ? 3 : 1,
    endless,
    nextMilestone: CFG.chapterLength,
    countdown: CFG.launchCountdownSec,
    goTimer: 0,
    targetLane: 0,
    lanePos: 0,
    laneStart: 0,
    laneAnim: 1,
    laneTilt: 0,
    isJumping: false,
    jumpTimer: 0,
    jumpHeight: 0,
    isSliding: false,
    slideTimer: 0,
    sqX: 1,
    sqY: 1,
    invuln: 0,
    hurt: 0,
    hitstop: 0,
    shake: 0,
    diyaTimer: 0,
    diyaShield: false,
    mangoTimer: 0,
    camLean: 0,
    stride: 0,
    flashA: 0,
    flashC: '#ffd978',
    bannerText: '',
    bannerSub: '',
    bannerTimer: 0,
    playerAnim: { action: 'run', frame: 0, timer: 0 },
    obstacles: [],
    pickups: [],
    arches: [],
    lanterns,
    particles: [],
    floats: [],
    fireflies: createFireflies(),
    stars: createStars(),
    spawnCd: 22,
    lanternCd: 18,
    wavesSincePowerup: 0,
    time: 0,
    buffered: null,
  };
  for (let i = 0; i < 4; i++) {
    w.pickups.push({ kind: 'postcard', lane: 0, laneOff: 0, wz: 42 + i * 11, alt: 0, seed: i * 0.7, anim: { action: 'idle', frame: i * 2, timer: 0 } });
  }
  return w;
}

function spawnDust(w, x, y, n, color = '#edd4b2') {
  for (let i = 0; i < n; i++) {
    const a = Math.PI + (Math.random() - 0.5) * 2.2;
    const spd = 45 + Math.random() * 130;
    w.particles.push({ x: x + (Math.random() - 0.5) * 24, y: y + (Math.random() - 0.5) * 8, vx: Math.cos(a) * spd * 1.1, vy: Math.sin(a) * spd * 0.5 - 15, size: 4 + Math.random() * 6, color, life: 0.34 + Math.random() * 0.24, max: 0.58, g: 160, kind: 'dust', rot: 0, vr: 0 });
  }
}
function spawnSparkles(w, x, y, n, colors) {
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
    const spd = 70 + Math.random() * 190;
    w.particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 45, size: 4 + Math.random() * 6, color: colors[i % colors.length], life: 0.42 + Math.random() * 0.26, max: 0.68, g: 220, kind: 'spark', rot: 0, vr: 0 });
  }
}
function spawnPetals(w, n = 48) {
  const cols = ['#ff9800', '#ffb300', '#ffd54f', '#f4511e', '#ffe082'];
  for (let i = 0; i < n; i++) {
    w.particles.push({ x: Math.random() * W, y: -20 - Math.random() * 160, vx: (Math.random() - 0.5) * 90, vy: 90 + Math.random() * 170, size: 6 + Math.random() * 8, color: cols[i % cols.length], life: 2.2 + Math.random() * 1.4, max: 3.6, g: 35, kind: 'petal', rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 7 });
  }
}
function addFloat(w, x, y, text, color = '#ffe082', scale = 1) {
  w.floats.push({ x, y, vy: -78, text, color, life: 0.85, max: 0.85, scale });
}

function spawnWave(w) {
  const spawnZ = CFG.viewDistance - 2;
  const ch = w.endless ? Math.min(3, 1 + Math.floor(w.distance / 800)) : w.chapter;
  const lanes = [-1, 0, 1];
  for (let i = 2; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }
  const [safe, second, third] = lanes;
  const pickLow = () => (Math.random() < 0.55 ? 'pots' : 'charpai');
  const pickPass = () => (Math.random() < 0.62 ? pickLow() : 'clothesline');
  const addObs = (kind, lane) => w.obstacles.push({ kind, lane, wz: spawnZ, hit: false, smashed: false, svx: 0, svy: 0, spin: 0, anim: { action: 'idle', frame: Math.floor(Math.random() * 16), timer: 0 } });
  const addCard = (lane, zOff, alt = 0) => w.pickups.push({ kind: 'postcard', lane, laneOff: 0, wz: spawnZ + zOff, alt, seed: Math.random() * Math.PI * 2, anim: { action: 'idle', frame: Math.floor(Math.random() * 16), timer: 0 } });

  const roll = Math.random();
  let guideLane = safe;
  let arc = 'flat';
  if (ch === 1 && w.distance < 350) {
    if (roll < 0.35) { addObs(pickLow(), safe); arc = 'jump'; }
    else if (roll < 0.65) { addObs('clothesline', safe); arc = 'slide'; }
    else addObs('cart', second);
  } else if (roll < 0.25) {
    addObs('cart', second); addObs('cart', third);
  } else if (roll < 0.5) {
    addObs(pickLow(), safe); addObs('cart', second);
    if (ch >= 2 && Math.random() < 0.6) addObs(Math.random() < 0.5 ? 'pots' : 'clothesline', third);
    arc = 'jump';
  } else if (roll < 0.72) {
    addObs('clothesline', safe); addObs(Math.random() < 0.5 ? 'cart' : pickLow(), second);
    if (ch >= 3 && Math.random() < 0.5) addObs('charpai', third);
    arc = 'slide';
  } else if (roll < 0.88) {
    addObs('pots', second); addObs('charpai', third);
    if (Math.random() < 0.5) { guideLane = second; arc = 'jump'; }
  } else {
    addObs(pickPass(), second); addObs(ch >= 2 ? 'cart' : pickLow(), third);
  }

  if (arc === 'jump') {
    addCard(guideLane, -11, 0.22); addCard(guideLane, -4.5, 0.76); addCard(guideLane, 0, 0.96); addCard(guideLane, 4.5, 0.76); addCard(guideLane, 11, 0.22);
  } else if (arc === 'slide') {
    for (let i = -2; i <= 2; i++) addCard(guideLane, i * 6.5, 0.02);
  } else {
    const cnt = 3 + (Math.random() < 0.5 ? 2 : 0);
    for (let i = 0; i < cnt; i++) addCard(guideLane, -8 + i * 7.2, 0.08);
  }

  w.wavesSincePowerup++;
  if (w.wavesSincePowerup >= 5 && (w.wavesSincePowerup >= 8 || Math.random() < 0.42)) {
    w.wavesSincePowerup = 0;
    const pKind = (w.lives < w.maxLives && !w.diyaShield) ? (Math.random() < 0.65 ? 'diya' : 'mango') : (Math.random() < 0.52 ? 'diya' : 'mango');
    w.pickups.push({ kind: pKind, lane: safe, laneOff: 0, wz: spawnZ + (arc === 'jump' ? 18 : 16), alt: pKind === 'diya' ? 0.28 : 0.22, seed: Math.random() * Math.PI * 2, anim: { action: 'idle', frame: 0, timer: 0 } });
  }
  w.spawnCd = Math.max(24, 34 - ch * 2.5) + Math.random() * 14;
}

// --- Rendering ---
function drawShadow(ctx, x, y, rx, ry, a = 0.5) {
  if (rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.fillStyle = `rgba(22, 11, 28, ${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBrassDiya(ctx, cx, cy, size, time, seed) {
  const pulse = 0.85 + Math.sin(time * 7 + seed) * 0.15;
  const p = Math.max(1, size / 16);
  ctx.save();
  ctx.translate(cx, cy);
  const g = ctx.createRadialGradient(0, -p * 2, p, 0, 0, size * 0.95 * pulse);
  g.addColorStop(0, 'rgba(255, 232, 120, 0.72)');
  g.addColorStop(0.5, 'rgba(245, 166, 35, 0.34)');
  g.addColorStop(1, 'rgba(245, 166, 35, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, size * 0.95 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255, 224, 118, ${0.45 + 0.35 * pulse})`;
  ctx.lineWidth = Math.max(1.5, p * 0.9);
  ctx.beginPath(); ctx.arc(0, 0, size * 0.56 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#24140a'; ctx.fillRect(-p * 6, p * 0.5, p * 12, p * 3.5); ctx.fillRect(-p * 5, p * 3.5, p * 10, p * 1.5); ctx.fillRect(-p * 3.5, p * 5, p * 7, p * 1.5);
  ctx.fillStyle = '#9c621c'; ctx.fillRect(-p * 5.2, p * 1.2, p * 10.4, p * 2.5);
  ctx.fillStyle = '#d99b38'; ctx.fillRect(-p * 4.8, p * 1.0, p * 9.6, p * 1.4); ctx.fillRect(-p * 3, p * 4.2, p * 6, p * 1.2);
  ctx.fillStyle = '#ffe082'; ctx.fillRect(-p * 4.5, p * 0.7, p * 3.5, p * 0.9); ctx.fillRect(p * 1.2, p * 0.7, p * 3.2, p * 0.9);
  const sway = Math.sin(time * 14 + seed) * p * 0.9;
  const fh = p * (6.2 + Math.sin(time * 19 + seed) * 0.9);
  ctx.fillStyle = '#ff6b00'; ctx.fillRect(-p * 2.2 + sway * 0.25, -fh * 0.55, p * 4.4, fh * 0.72);
  ctx.fillStyle = '#ffb300'; ctx.fillRect(-p * 1.5 + sway * 0.3, -fh * 0.48, p * 3.0, fh * 0.6);
  ctx.fillStyle = '#fff59d'; ctx.fillRect(-p * 0.8 + sway * 0.2, -fh * 0.25, p * 1.6, fh * 0.38);
  ctx.restore();
}

function drawLanes(ctx, w) {
  const tileLen = CFG.viewDistance / 16;
  const far = projectDepth(CFG.viewDistance, 0, w.camLean);
  const near = projectDepth(0, 0, w.camLean);
  const spFar = far.laneW * 0.22;
  const spNear = near.laneW * 0.24;

  ctx.fillStyle = THEME.curbDark;
  ctx.beginPath();
  ctx.moveTo(far.x - far.roadW * 0.5 - spFar, far.y); ctx.lineTo(far.x + far.roadW * 0.5 + spFar, far.y);
  ctx.lineTo(near.x + near.roadW * 0.5 + spNear, near.y); ctx.lineTo(near.x - near.roadW * 0.5 - spNear, near.y);
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = THEME.curbMid;
  ctx.beginPath();
  ctx.moveTo(far.x - far.roadW * 0.5 - spFar * 0.72, far.y); ctx.lineTo(far.x + far.roadW * 0.5 + spFar * 0.72, far.y);
  ctx.lineTo(near.x + near.roadW * 0.5 + spNear * 0.72, near.y); ctx.lineTo(near.x - near.roadW * 0.5 - spNear * 0.72, near.y);
  ctx.closePath(); ctx.fill();

  const phaseMod = ((w.scrollPhase % tileLen) + tileLen) % tileLen;
  for (let i = 27; i >= 0; i--) {
    const zBack = Math.min(CFG.viewDistance, (i + 1) * tileLen - phaseMod);
    const zFront = Math.max(0, i * tileLen - phaseMod);
    if (zBack <= zFront) continue;
    const band = Math.floor((w.scrollPhase + zFront + 0.001) / tileLen);
    const par = Math.abs(band) % 2;
    const pb = projectDepth(zBack, 0, w.camLean);
    const pf = projectDepth(zFront, 0, w.camLean);

    for (let li = 0; li < 3; li++) {
      const fl = pb.x - pb.roadW * 0.5 + li * pb.laneW;
      const fr = fl + pb.laneW;
      const nl = pf.x - pf.roadW * 0.5 + li * pf.laneW;
      const nr = nl + pf.laneW;
      ctx.fillStyle = li === 0 ? (par === 0 ? THEME.laneBlueBase : '#c0daec') : li === 1 ? (par === 0 ? THEME.laneBrickBase : THEME.laneBrickAlt) : (par === 0 ? THEME.laneEarthBase : THEME.laneEarthAlt);
      ctx.beginPath();
      ctx.moveTo(fl, pb.y - 0.5); ctx.lineTo(fr, pb.y - 0.5); ctx.lineTo(nr, pf.y + 0.7); ctx.lineTo(nl, pf.y + 0.7);
      ctx.closePath(); ctx.fill();
      const fog = Math.max(0, (1 - pf.t) * 0.34);
      if (fog > 0.01) { ctx.fillStyle = `rgba(54, 32, 66, ${fog})`; ctx.fill(); }

      const midY = (pb.y + pf.y) * 0.5;
      const midL = (fl + nl) * 0.5;
      const sliceH = Math.max(1, pf.y - pb.y);
      const laneW = (fr - fl + nr - nl) * 0.5;
      if (li === 0) {
        ctx.strokeStyle = 'rgba(31, 66, 104, 0.48)'; ctx.lineWidth = Math.max(1, pf.scale * 2.4);
        ctx.beginPath(); ctx.moveTo(fl, pb.y); ctx.lineTo(fr, pb.y); ctx.stroke();
        for (let k = 0; k < 2; k++) {
          const cx = midL + laneW * (k === 0 ? 0.28 : 0.72);
          const dW = laneW * 0.12, dH = sliceH * 0.32;
          ctx.fillStyle = par === 0 ? THEME.laneBlueAlt : THEME.laneBlueDark;
          ctx.beginPath(); ctx.moveTo(cx, midY - dH); ctx.lineTo(cx + dW, midY); ctx.lineTo(cx, midY + dH); ctx.lineTo(cx - dW, midY); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#edf6fc'; ctx.fillRect(cx - dW * 0.25, midY - dH * 0.25, Math.max(1.5, dW * 0.5), Math.max(1.5, dH * 0.5));
        }
      } else if (li === 1) {
        ctx.strokeStyle = 'rgba(84, 34, 24, 0.44)'; ctx.lineWidth = Math.max(1, pf.scale * 2.1);
        ctx.beginPath(); ctx.moveTo(fl, pb.y); ctx.lineTo(fr, pb.y); ctx.stroke();
        for (let c = 1; c < 4; c++) {
          const frac = (c + (par === 0 ? 0 : 0.35)) / 4;
          if (frac <= 0.05 || frac >= 0.95) continue;
          ctx.beginPath(); ctx.moveTo(fl + (fr - fl) * frac, pb.y); ctx.lineTo(nl + (nr - nl) * frac, pf.y); ctx.stroke();
        }
      } else if (sliceH > 3) {
        const seed = Math.abs(band * 7 + 3) % 5;
        ctx.fillStyle = seed % 2 === 0 ? 'rgba(235, 210, 152, 0.45)' : 'rgba(130, 88, 42, 0.32)';
        ctx.fillRect(midL + laneW * (0.2 + seed * 0.14), midY - sliceH * 0.12, Math.max(2, laneW * 0.09), Math.max(2, sliceH * 0.22));
      }
    }
    if (par === 0 && pf.y - pb.y > 2.2) {
      const cw = Math.max(2, pf.laneW * 0.065);
      ctx.fillStyle = '#fff0d4'; ctx.fillRect(pf.x - pf.roadW * 0.5 - cw * 1.4, pf.y - (pf.y - pb.y) * 0.5, cw, Math.max(2, (pf.y - pb.y) * 0.35));
      ctx.fillStyle = band % 4 === 0 ? '#f59e0b' : '#437c3b'; ctx.fillRect(pf.x + pf.roadW * 0.5 + cw * 0.5, pf.y - (pf.y - pb.y) * 0.6, cw * 1.2, Math.max(2, (pf.y - pb.y) * 0.45));
    }
  }

  [-1.5, -0.5, 0.5, 1.5].forEach((d, idx) => {
    const outer = idx === 0 || idx === 3;
    ctx.strokeStyle = outer ? THEME.curbLight : 'rgba(255, 236, 198, 0.72)';
    ctx.lineWidth = outer ? 5 : 3.5;
    ctx.beginPath(); ctx.moveTo(far.x + d * far.laneW, far.y); ctx.lineTo(near.x + d * near.laneW, near.y); ctx.stroke();
  });

  if (w.mangoTimer > 0) {
    const pf = projectDepth(CFG.viewDistance * 0.55, w.lanePos, w.camLean);
    const pn = projectDepth(0, w.lanePos, w.camLean);
    ctx.fillStyle = 'rgba(255, 212, 74, 0.16)';
    ctx.beginPath();
    ctx.moveTo(pf.x - pf.laneW * 0.5, pf.y); ctx.lineTo(pf.x + pf.laneW * 0.5, pf.y);
    ctx.lineTo(pn.x + pn.laneW * 0.5, pn.y); ctx.lineTo(pn.x - pn.laneW * 0.5, pn.y);
    ctx.closePath(); ctx.fill();
  }
}

function render(ctx, w) {
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  if (w.shake > 0.2) ctx.translate(Math.round((Math.random() - 0.5) * w.shake * 2), Math.round((Math.random() - 0.5) * w.shake * 1.6));

  const bg = images.courtyard_backdrop;
  if (bg && bg.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, W, H);
  else { ctx.fillStyle = THEME.bgDeep; ctx.fillRect(0, 0, W, H); }

  const dusk = w.endless ? 0.55 + 0.45 * Math.sin(w.distance * 0.0012) : Math.min(1, w.distance / CFG.targetDistance);
  const horizonY = H * CFG.horizonYRatio;
  const sg = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (dusk < 0.5) {
    sg.addColorStop(0, `rgba(176, 62, 118, ${dusk * 0.22})`);
    sg.addColorStop(1, `rgba(255, 168, 92, ${dusk * 0.1})`);
  } else {
    const k = (dusk - 0.5) * 2;
    sg.addColorStop(0, `rgba(26, 22, 74, ${0.18 + k * 0.34})`);
    sg.addColorStop(1, `rgba(130, 56, 118, ${0.1 + k * 0.14})`);
  }
  ctx.fillStyle = sg; ctx.fillRect(0, 0, W, horizonY + 4);

  const starA = Math.max(0, Math.min(0.95, (dusk - 0.22) * 1.35));
  if (starA > 0.02) {
    for (const s of w.stars) {
      const tw = 0.4 + 0.6 * Math.sin(w.time * s.speed + s.phase);
      ctx.fillStyle = `rgba(255, 246, 206, ${starA * tw})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.size, s.size);
    }
  }

  const gateScale = w.endless ? 0.42 : dusk < 0.72 ? 0.36 + dusk * 0.32 : 0.59 + Math.pow((dusk - 0.72) / 0.28, 1.85) * 1.25;
  const gw = 340 * gateScale, gh = 363 * gateScale;
  const gx = W * 0.5 - w.camLean * 0.9 - gw * 0.5;
  const gy = horizonY - gh * 0.87;
  if (!w.endless && dusk > 0.7) {
    const ga = Math.min(1, (dusk - 0.7) / 0.3);
    const gg = ctx.createRadialGradient(gx + gw / 2, horizonY - gh * 0.3, gw * 0.08, gx + gw / 2, horizonY - gh * 0.3, gw * 0.78);
    gg.addColorStop(0, `rgba(255, 224, 130, ${0.42 * ga})`); gg.addColorStop(1, 'rgba(255, 180, 60, 0)');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx + gw / 2, horizonY - gh * 0.3, gw * 0.78, 0, Math.PI * 2); ctx.fill();
  }
  const gateImg = images.grand_haveli_gate;
  if (gateImg && gateImg.complete && gateImg.naturalWidth) ctx.drawImage(gateImg, gx, gy, gw, gh);

  drawLanes(ctx, w);

  const q = [];
  for (const l of w.lanterns) q.push({ wz: l.wz, draw: () => {
    const p = projectDepth(l.wz, -1.86, w.camLean);
    if (p.t < -0.02 || p.t > 1.25) return;
    const dh = Math.max(18, p.scale * 138), dw = dh * 0.436, hy = p.y - p.scale * 240;
    const r = Math.max(4, dh * 0.88);
    const g = ctx.createRadialGradient(p.x, hy + dh * 0.55, r * 0.08, p.x, hy + dh * 0.55, r);
    g.addColorStop(0, 'rgba(255, 200, 92, 0.38)'); g.addColorStop(1, 'rgba(255, 160, 40, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, hy + dh * 0.55, r, 0, Math.PI * 2); ctx.fill();
    renderers.lantern.draw(ctx, l.anim, p.x - dw * 0.5, hy, dw, dh, images);
  }});
  for (const a of w.arches) q.push({ wz: a.wz, draw: () => {
    const p = projectDepth(a.wz, 0, w.camLean);
    if (p.t < -0.05 || p.t > 1.35) return;
    const sw = p.roadW * 1.18, ph = p.laneW * 1.12, pw = Math.max(4, p.scale * 14);
    ctx.fillStyle = '#4f2c1f'; ctx.fillRect(p.x - sw / 2, p.y - ph, pw, ph); ctx.fillRect(p.x + sw / 2 - pw, p.y - ph, pw, ph);
    ctx.fillStyle = '#d99b38'; ctx.fillRect(p.x - sw / 2 + pw * 0.25, p.y - ph, pw * 0.3, ph); ctx.fillRect(p.x + sw / 2 - pw * 0.75, p.y - ph, pw * 0.3, ph);
    const gw2 = sw * 1.04, gh2 = gw2 / 2.463;
    renderers.garland.draw(ctx, a.anim, p.x - gw2 / 2, p.y - ph - gh2 * 0.28, gw2, gh2, images);
  }});
  for (const o of w.obstacles) q.push({ wz: o.wz, draw: () => {
    const p = projectDepth(o.wz, o.lane, w.camLean);
    if (p.t < -0.05 || p.t > 1.25) return;
    ctx.save();
    let ox = p.x, oy = p.y;
    if (o.smashed) { ox += o.svx; oy += o.svy; ctx.translate(ox, oy); ctx.rotate(o.spin); ctx.globalAlpha = 0.78; ox = 0; oy = 0; }
    let dw, dh, ren;
    if (o.kind === 'pots') { dw = p.laneW * 0.88; dh = dw / 2.298; ren = renderers.pots; if (!o.smashed) drawShadow(ctx, ox, oy, dw * 0.48, dh * 0.16, 0.52); }
    else if (o.kind === 'charpai') { dw = p.laneW * 0.88; dh = dw / 1.464; ren = renderers.charpai; if (!o.smashed) drawShadow(ctx, ox, oy, dw * 0.46, dh * 0.16, 0.52); }
    else if (o.kind === 'clothesline') {
      dw = p.laneW * 1.02; dh = dw / 1.045; ren = renderers.clothesline;
      if (!o.smashed) {
        drawShadow(ctx, ox - dw * 0.36, oy, dw * 0.12, dh * 0.05, 0.48);
        drawShadow(ctx, ox + dw * 0.36, oy, dw * 0.12, dh * 0.05, 0.48);
        ctx.fillStyle = 'rgba(201, 67, 61, 0.2)'; ctx.fillRect(ox - dw * 0.38, oy - Math.max(2, dh * 0.025), dw * 0.76, Math.max(3, dh * 0.045));
      }
    } else { dw = p.laneW * 0.96; dh = dw / 0.981; ren = renderers.cart; if (!o.smashed) drawShadow(ctx, ox, oy, dw * 0.46, dh * 0.14, 0.58); }
    ren.draw(ctx, o.anim, ox - dw / 2, oy - dh, dw, dh, images);
    ctx.restore();
  }});
  for (const pk of w.pickups) q.push({ wz: pk.wz, draw: () => {
    const p = projectDepth(pk.wz, pk.lane + pk.laneOff, w.camLean);
    if (p.t < -0.05 || p.t > 1.25) return;
    const bob = Math.sin(w.time * 5.2 + pk.seed) * p.scale * 9;
    const lift = pk.alt * p.laneW * 0.68 + p.scale * 34 + bob;
    drawShadow(ctx, p.x, p.y, p.laneW * (pk.kind === 'postcard' ? 0.16 : 0.22), p.laneW * 0.06, 0.34);
    const cx = p.x, cy = p.y - lift;
    if (pk.kind === 'postcard') {
      const dw = p.laneW * 0.36, dh = dw / 1.33;
      const g = ctx.createRadialGradient(cx, cy, dw * 0.08, cx, cy, dw * 0.75);
      g.addColorStop(0, 'rgba(255, 224, 110, 0.45)'); g.addColorStop(1, 'rgba(255, 200, 60, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, dw * 0.75, 0, Math.PI * 2); ctx.fill();
      renderers.postcard.draw(ctx, pk.anim, cx - dw / 2, cy - dh / 2, dw, dh, images);
    } else if (pk.kind === 'mango') {
      const dh = p.laneW * 0.46, dw = dh * 0.891;
      const g = ctx.createRadialGradient(cx, cy, dh * 0.12, cx, cy, dh * 0.78);
      g.addColorStop(0, 'rgba(255, 178, 42, 0.58)'); g.addColorStop(1, 'rgba(255, 120, 20, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, dh * 0.78, 0, Math.PI * 2); ctx.fill();
      renderers.mango.draw(ctx, pk.anim, cx - dw / 2, cy - dh / 2, dw, dh, images);
    } else {
      drawBrassDiya(ctx, cx, cy, Math.max(10, p.laneW * 0.42), w.time, pk.seed);
    }
  }});
  q.push({ wz: CFG.playerWorldZ, draw: () => {
    const p = projectDepth(CFG.playerWorldZ, w.lanePos, w.camLean);
    const jpx = w.jumpHeight * p.laneW * 0.72;
    const bob = (w.isJumping || w.isSliding) ? 0 : Math.sin(w.stride) * 5;
    const ss = Math.max(0.45, 1 - w.jumpHeight * 0.52);
    drawShadow(ctx, p.x, p.y + 4, p.laneW * 0.24 * ss, p.laneW * 0.085 * ss, 0.58 * ss);
    if (w.diyaTimer > 0) {
      const pulse = 0.85 + Math.sin(w.time * 8) * 0.15;
      const rad = Math.max(12, p.laneW * 0.36 * pulse);
      const cy = p.y - jpx - p.scale * 92;
      const g = ctx.createRadialGradient(p.x, cy, rad * 0.25, p.x, cy, rad * 1.25);
      g.addColorStop(0, 'rgba(255, 224, 120, 0.28)'); g.addColorStop(1, 'rgba(255, 178, 56, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, cy, rad * 1.25, 0, Math.PI * 2); ctx.fill();
      if (w.diyaShield) {
        ctx.save(); ctx.strokeStyle = `rgba(255, 232, 138, ${0.65 + 0.3 * pulse})`; ctx.lineWidth = 3.5;
        ctx.setLineDash([12, 8]); ctx.lineDashOffset = -w.time * 48;
        ctx.beginPath(); ctx.arc(p.x, cy, rad, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
    }
    if (w.mangoTimer > 0) {
      const rad = Math.max(12, p.laneW * 0.44), cy = p.y - jpx - p.scale * 88;
      const g = ctx.createRadialGradient(p.x, cy, rad * 0.15, p.x, cy, rad);
      g.addColorStop(0, 'rgba(255, 240, 138, 0.38)'); g.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, cy, rad, 0, Math.PI * 2); ctx.fill();
    }
    if (w.invuln > 0 && Math.floor(w.invuln * 14) % 2 === 0) return;
    const bh = 196 * p.scale * 1.18;
    const dh = bh * w.sqY * (w.isSliding ? 0.66 : 1);
    const dw = bh * 0.78 * w.sqX * (w.isSliding ? 1.18 : 1);
    ctx.save();
    ctx.translate(p.x, p.y - jpx + bob);
    ctx.rotate(w.laneTilt);
    renderers.dadi.draw(ctx, w.playerAnim, -dw / 2, -dh, dw, dh, images);
    ctx.restore();
  }});

  q.sort((a, b) => b.wz - a.wz);
  for (const e of q) e.draw();

  for (const f of w.fireflies) {
    ctx.globalAlpha = (0.25 + 0.75 * Math.abs(Math.sin(w.time * 2.4 + f.phase))) * (0.65 + dusk * 0.35);
    ctx.fillStyle = f.color; ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
  }
  ctx.globalAlpha = 1;

  if (w.mangoTimer > 0) {
    ctx.strokeStyle = 'rgba(255, 228, 120, 0.52)'; ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const s = (w.time * 14 + i * 1.9) % 1;
      const sx = W * (i % 2 === 0 ? 0.06 + (i % 3) * 0.08 : 0.76 + (i % 3) * 0.08);
      const sy = H * (0.15 + s * 0.85);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (i % 2 === 0 ? -18 : 18), sy + 52); ctx.stroke();
    }
  }

  for (const pt of w.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.translate(pt.x, pt.y);
    if (pt.kind === 'petal') { ctx.rotate(pt.rot); ctx.fillStyle = pt.color; ctx.fillRect(-pt.size * 0.7, -pt.size * 0.4, pt.size * 1.4, pt.size * 0.8); }
    else { ctx.fillStyle = pt.color; ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size); }
    ctx.restore();
  }
  for (const ft of w.floats) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ft.life / ft.max);
    ctx.font = `700 ${Math.round(22 * ft.scale)}px ${THEME.fontDisplay}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#20101e'; ctx.fillText(ft.text, ft.x + 2, ft.y + 2);
    ctx.fillStyle = ft.color; ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
  if (w.flashA > 0.01) { ctx.fillStyle = w.flashC; ctx.globalAlpha = w.flashA; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  ctx.restore();
}

// --- Simulation update ---
let world = createWorld(false, 0);
let best = readBest();
let lastNewRecord = false;
let hudTick = 0;

function applyAction(dir) {
  const w = world;
  if (status !== 'PLAYING') return false;
  const p = projectDepth(CFG.playerWorldZ, w.lanePos, w.camLean);
  if (dir === 'left' || dir === 'right') {
    const next = Math.max(-1, Math.min(1, w.targetLane + (dir === 'left' ? -1 : 1)));
    if (next !== w.targetLane) {
      w.laneStart = w.lanePos; w.targetLane = next; w.laneAnim = 0;
      w.laneTilt = dir === 'left' ? -0.1 : 0.1;
      spawnDust(w, p.x, p.y, 5, '#e8cfa6');
      sfx.click();
    }
    return true;
  }
  if (dir === 'up') {
    if (!w.isJumping) {
      w.isJumping = true; w.jumpTimer = 0; w.isSliding = false; w.slideTimer = 0;
      w.sqX = 0.84; w.sqY = 1.22;
      w.playerAnim = { action: 'jump', frame: 0, timer: 0 };
      spawnDust(w, p.x, p.y, 8, '#f0d8b0');
      sfx.jump();
      return true;
    }
    return false;
  }
  if (dir === 'down') {
    if (w.isJumping) {
      w.isJumping = false; w.jumpHeight = 0; w.isSliding = true; w.slideTimer = 0;
      w.sqX = 1.22; w.sqY = 0.78;
      w.playerAnim = { action: 'ground_slide', frame: 5, timer: 0 };
      spawnDust(w, p.x, p.y, 12, '#edd4b2');
      sfx.land();
      return true;
    }
    if (!w.isSliding) {
      w.isSliding = true; w.slideTimer = 0; w.sqX = 1.15; w.sqY = 0.84;
      w.playerAnim = { action: 'ground_slide', frame: 0, timer: 0 };
      spawnDust(w, p.x, p.y, 7, '#edd4b2');
      sfx.click();
      return true;
    }
  }
  return false;
}

function queueDir(dir) {
  if (status === 'START' && (dir === 'up' || dir === 'left' || dir === 'right')) {
    startRun(false);
    return;
  }
  if (status !== 'PLAYING') return;
  world.buffered = { dir, at: performance.now() };
}

function commitBest() {
  const cur = readBest();
  const prevScore = cur.bestScore;
  const next = {
    bestScore: Math.max(cur.bestScore, Math.floor(world.score)),
    bestDistance: Math.max(cur.bestDistance, Math.floor(world.distance)),
    bestCombo: Math.max(cur.bestCombo, world.maxCombo),
  };
  saveBest(next);
  best = next;
  lastNewRecord = Math.floor(world.score) > prevScore;
}

function setStatus(next) {
  status = next;
  $('vd-start-overlay').hidden = next !== 'START';
  $('vd-pause-overlay').hidden = next !== 'PAUSED';
  $('vd-end-overlay').hidden = next !== 'GAME_OVER' && next !== 'VICTORY';
  $('vd-pause-btn').disabled = next !== 'PLAYING' && next !== 'PAUSED';
  $('vd-pause-btn').textContent = next === 'PAUSED' ? 'Resume' : 'Pause';
  if (next === 'GAME_OVER' || next === 'VICTORY') {
    const victory = next === 'VICTORY';
    $('vd-end-title').textContent = victory ? 'Reached the Grand Haveli Gate!' : 'Courtyard rest';
    $('vd-end-sub').textContent = victory
      ? 'Every golden postcard made it home safely.'
      : 'Catch your breath over a cup of chai — then sprint again!';
    $('vd-end-score').textContent = String(Math.floor(world.score));
    $('vd-end-dist').textContent = `${Math.floor(world.distance)}m`;
    $('vd-end-cards').textContent = String(world.postcards);
    $('vd-end-combo').textContent = `×${Math.max(1, world.maxCombo)}`;
    $('vd-end-best').hidden = !lastNewRecord;
    $('vd-end-endless').hidden = !victory && !world.endless;
  }
  syncHud();
  syncBgm();
}

function syncHud() {
  const hearts = $('vd-hearts');
  if (hearts) {
    hearts.innerHTML = '';
    for (let i = 0; i < world.maxLives; i++) {
      const img = document.createElement('img');
      img.src = `${ASSET_BASE}heart_diya_icon.png`;
      img.alt = i < world.lives ? 'Lit lantern heart' : 'Dimmed heart';
      img.className = i < world.lives ? 'vd-heart' : 'vd-heart is-lost';
      hearts.appendChild(img);
    }
  }
  $('vd-chapter').textContent = world.endless
    ? 'Endless Dash'
    : `Ch ${world.chapter} · ${(CHAPTERS[world.chapter - 1] || CHAPTERS[0]).name}`;
  $('vd-dist').textContent = world.endless
    ? `${Math.floor(world.distance)}m`
    : `${Math.floor(world.distance)} / ${CFG.targetDistance}m`;
  $('vd-prog-fill').style.width = world.endless
    ? '100%'
    : `${Math.min(100, (world.distance / CFG.targetDistance) * 100).toFixed(1)}%`;
  $('vd-cards').textContent = String(world.postcards);
  $('vd-score').textContent = String(Math.floor(world.score));
  const comboEl = $('vd-combo');
  comboEl.hidden = world.combo <= 1;
  comboEl.textContent = `×${world.combo}`;
  $('vd-best').textContent = `Best ${Math.floor(best.bestScore)}`;

  const pwrEl = $('vd-powerups');
  const tags = [];
  if (world.diyaTimer > 0) tags.push(`<span class="vd-pwr diya">${world.diyaShield ? 'Shield + Magnet' : 'Magnet'} ${world.diyaTimer.toFixed(1)}s</span>`);
  if (world.mangoTimer > 0) tags.push(`<span class="vd-pwr mango">Mango 2× ${world.mangoTimer.toFixed(1)}s</span>`);
  pwrEl.innerHTML = tags.join('');

  const cd = $('vd-countdown');
  if (status === 'PLAYING' && world.countdown > 0) {
    const n = Math.ceil((world.countdown / CFG.launchCountdownSec) * 3);
    cd.textContent = String(Math.max(1, n));
    cd.hidden = false;
  } else if (status === 'PLAYING' && world.goTimer > 0) {
    cd.textContent = 'DASH!';
    cd.hidden = false;
  } else cd.hidden = true;

  const bn = $('vd-banner');
  if (status === 'PLAYING' && world.bannerTimer > 0) {
    bn.innerHTML = `<strong>${world.bannerText}</strong><span>${world.bannerSub}</span>`;
    bn.hidden = false;
  } else bn.hidden = true;
}

function startRun(endless = false, carryScore = 0) {
  ensureAudio();
  lastNewRecord = false;
  world = createWorld(endless, carryScore);
  setStatus('PLAYING');
  sfx.click();
}

function step(dt) {
  const w = world;
  w.time += dt;
  w.shake = Math.max(0, w.shake - dt * 28);
  w.flashA = Math.max(0, w.flashA - dt * 1.4);

  for (const f of w.fireflies) {
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.x < 10 || f.x > W - 10) f.vx *= -1;
    if (f.y < 10 || f.y > H * 0.85) f.vy *= -1;
  }
  for (let i = w.particles.length - 1; i >= 0; i--) {
    const pt = w.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { w.particles.splice(i, 1); continue; }
    pt.vy += pt.g * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.rot += pt.vr * dt;
  }
  for (let i = w.floats.length - 1; i >= 0; i--) {
    const ft = w.floats[i];
    ft.life -= dt; ft.y += ft.vy * dt;
    if (ft.life <= 0) w.floats.splice(i, 1);
  }
  for (const l of w.lanterns) l.anim = renderers.lantern.step(l.anim, dt);

  if (status !== 'PLAYING') {
    if (status === 'START' || status === 'VICTORY') {
      w.scrollPhase += 10 * dt;
      w.playerAnim = renderers.dadi.step(w.playerAnim.action === 'idle' ? w.playerAnim : { action: 'idle', frame: 0, timer: 0 }, dt);
      for (const p of w.pickups) p.anim = renderers.postcard.step(p.anim, dt);
    }
    return;
  }

  if (w.hitstop > 0) { w.hitstop = Math.max(0, w.hitstop - dt); return; }

  if (w.countdown > 0) {
    w.countdown = Math.max(0, w.countdown - dt);
    const elapsed = CFG.launchCountdownSec - w.countdown;
    if (elapsed > 0.5 && w.buffered) { w.countdown = 0; w.goTimer = 0.55; }
    else if (w.countdown <= 0) { w.goTimer = 0.65; sfx.click(); }
    w.playerAnim = renderers.dadi.step(w.playerAnim.action === 'idle' ? w.playerAnim : { action: 'idle', frame: 0, timer: 0 }, dt);
    syncHud();
    return;
  }
  if (w.goTimer > 0) w.goTimer = Math.max(0, w.goTimer - dt);

  if (w.buffered) {
    if (performance.now() - w.buffered.at > CFG.inputBufferSec * 1000) w.buffered = null;
    else if (applyAction(w.buffered.dir)) w.buffered = null;
  }

  const prog = w.endless ? Math.min(1, 0.35 + w.distance / 4000) : Math.min(1, w.distance / CFG.targetDistance);
  let spd = CFG.baseSpeed + (CFG.maxSpeed - CFG.baseSpeed) * prog;
  if (assistOn) spd *= CFG.assistSpeedScale;
  if (w.mangoTimer > 0) { w.mangoTimer = Math.max(0, w.mangoTimer - dt); spd *= CFG.mangoDashSpeedMult; }
  if (w.diyaTimer > 0) { w.diyaTimer = Math.max(0, w.diyaTimer - dt); if (w.diyaTimer <= 0) w.diyaShield = false; }
  if (w.invuln > 0) w.invuln = Math.max(0, w.invuln - dt);
  if (w.hurt > 0) w.hurt = Math.max(0, w.hurt - dt);
  if (w.bannerTimer > 0) w.bannerTimer = Math.max(0, w.bannerTimer - dt);
  if (w.combo > 0) { w.comboTimer -= dt; if (w.comboTimer <= 0) w.combo = 0; }

  w.speed = spd;
  const dm = spd * dt;
  w.distance += dm;
  w.scrollPhase += dm;
  w.score += dm * (w.mangoTimer > 0 ? 1.6 : 0.8);

  if (!w.endless) {
    const ch = Math.min(3, 1 + Math.floor(w.distance / CFG.chapterLength));
    if (ch > w.chapter) {
      w.chapter = ch;
      w.bannerText = `CHAPTER ${ch}`;
      w.bannerSub = (CHAPTERS[ch - 1] || CHAPTERS[2]).name.toUpperCase();
      w.bannerTimer = 2.8;
      w.flashC = '#ffd54f'; w.flashA = 0.28;
      spawnPetals(w, 56);
      sfx.chapter();
    }
    if (w.nextMilestone < CFG.targetDistance && w.distance + CFG.viewDistance * 0.9 >= w.nextMilestone) {
      w.arches.push({ wz: Math.max(20, w.nextMilestone - w.distance), label: w.nextMilestone === 1000 ? 'ROSE LANTERNS' : 'STARLIT GATE', triggered: false, anim: { action: 'idle', frame: 0, timer: 0 } });
      w.nextMilestone += CFG.chapterLength;
    }
    if (w.distance >= CFG.targetDistance) {
      w.distance = CFG.targetDistance;
      w.score += 500 + w.lives * 150;
      spawnPetals(w, 88);
      commitBest();
      setStatus('VICTORY');
      sfx.victory();
      return;
    }
  } else if (w.distance + CFG.viewDistance * 0.9 >= w.nextMilestone) {
    w.arches.push({ wz: Math.max(20, w.nextMilestone - w.distance), label: `${w.nextMilestone}m!`, triggered: false, anim: { action: 'idle', frame: 0, timer: 0 } });
    w.nextMilestone += CFG.chapterLength;
  }

  if (w.laneAnim < 1) {
    w.laneAnim = Math.min(1, w.laneAnim + dt / CFG.laneSwitchDuration);
    w.lanePos = w.laneStart + (w.targetLane - w.laneStart) * easeOutCubic(w.laneAnim);
  } else w.lanePos = w.targetLane;
  w.laneTilt *= Math.pow(0.002, dt);
  w.camLean += (w.lanePos * 42 - w.camLean) * Math.min(1, dt * 8.5);
  w.stride += spd * 0.42 * dt;

  if (w.isJumping) {
    w.jumpTimer += dt;
    const u = w.jumpTimer / CFG.jumpDuration;
    if (u >= 1) {
      w.isJumping = false; w.jumpHeight = 0; w.sqX = 1.18; w.sqY = 0.82;
      const p = projectDepth(CFG.playerWorldZ, w.lanePos, w.camLean);
      spawnDust(w, p.x, p.y, 7, '#edd4b2');
      sfx.land();
    } else w.jumpHeight = 4 * u * (1 - u);
  }
  if (w.isSliding) {
    w.slideTimer += dt;
    if (w.slideTimer >= CFG.slideDuration) { w.isSliding = false; w.slideTimer = 0; }
  }
  w.sqX += (1 - w.sqX) * Math.min(1, dt * 14);
  w.sqY += (1 - w.sqY) * Math.min(1, dt * 14);

  const act = w.hurt > 0 ? 'hurt' : w.isJumping ? 'jump' : w.isSliding ? 'ground_slide' : 'run';
  if (w.playerAnim.action !== act) w.playerAnim = { action: act, frame: 0, timer: 0 };
  w.playerAnim = renderers.dadi.step(w.playerAnim, dt);

  w.spawnCd -= dm;
  if (w.spawnCd <= 0) {
    if (!w.endless && w.distance > CFG.targetDistance - 125) w.spawnCd = 999;
    else spawnWave(w);
  }
  w.lanternCd -= dm;
  if (w.lanternCd <= 0) {
    w.lanternCd = 24;
    w.lanterns.push({ wz: CFG.viewDistance - 1, anim: { action: 'idle', frame: 0, timer: 0 } });
  }
  for (let i = w.lanterns.length - 1; i >= 0; i--) { w.lanterns[i].wz -= dm; if (w.lanterns[i].wz < -8) w.lanterns.splice(i, 1); }
  for (let i = w.arches.length - 1; i >= 0; i--) {
    const a = w.arches[i]; a.wz -= dm; a.anim = renderers.garland.step(a.anim, dt);
    if (!a.triggered && a.wz <= CFG.playerWorldZ) {
      a.triggered = true; spawnPetals(w, 44);
      if (w.endless) { w.bannerText = a.label; w.bannerSub = 'ENDLESS MILESTONE'; w.bannerTimer = 2.2; sfx.chapter(); }
    }
    if (a.wz < -10) w.arches.splice(i, 1);
  }

  const hScale = assistOn ? CFG.assistHitboxScale : 1;
  for (let i = w.obstacles.length - 1; i >= 0; i--) {
    const o = w.obstacles[i]; o.wz -= dm;
    if (o.smashed) { o.svx += (o.lane <= 0 ? -420 : 420) * dt; o.svy -= 260 * dt; o.spin += (o.lane <= 0 ? -8 : 8) * dt; if (o.wz < -14) w.obstacles.splice(i, 1); continue; }
    o.anim = renderers[o.kind].step(o.anim, dt);
    if (!o.hit && Math.abs(o.wz - CFG.playerWorldZ) < 3.6 * hScale && Math.abs(o.lane - w.lanePos) < 0.44 * hScale) {
      const clearJ = (o.kind === 'pots' || o.kind === 'charpai') && w.jumpHeight > 0.36;
      const clearS = o.kind === 'clothesline' && w.isSliding;
      if (!clearJ && !clearS) {
        const p = projectDepth(CFG.playerWorldZ, w.lanePos, w.camLean);
        if (w.mangoTimer > 0) {
          o.hit = true; o.smashed = true; w.score += 60; w.shake = Math.max(w.shake, 6);
          spawnSparkles(w, p.x, p.y - 70, 12, ['#ffd54f', '#ff9800', '#fff59d']);
          addFloat(w, p.x, p.y - 140, '+60!', '#ffd54f', 1.15);
          sfx.hit();
        } else if (w.diyaShield && w.invuln <= 0) {
          o.hit = true; o.smashed = true; w.diyaShield = false; w.invuln = 0.85; w.shake = 9;
          w.flashC = '#ffd978'; w.flashA = 0.25;
          spawnSparkles(w, p.x, p.y - 80, 18, ['#fff59d', '#ffd54f', '#f59e0b']);
          addFloat(w, p.x, p.y - 150, 'SAVED!', '#fff59d', 1.15);
          sfx.shield();
        } else if (w.invuln <= 0) {
          o.hit = true; w.lives = Math.max(0, w.lives - 1); w.combo = 0; w.invuln = CFG.invulnDuration; w.hurt = 0.42; w.hitstop = 0.06; w.shake = 14;
          w.flashC = '#c9433d'; w.flashA = 0.34;
          spawnDust(w, p.x, p.y - 40, 14, '#e0a97d');
          sfx.hit();
          for (const other of w.obstacles) if (other !== o && Math.abs(other.wz - CFG.playerWorldZ) < 16) other.hit = true;
          if (w.lives <= 0) { commitBest(); setStatus('GAME_OVER'); return; }
        }
      }
    }
    if (o.wz < -12) w.obstacles.splice(i, 1);
  }

  const magnet = w.diyaTimer > 0;
  const rBonus = assistOn ? CFG.assistMagnetRadiusBonus : 0;
  for (let i = w.pickups.length - 1; i >= 0; i--) {
    const pk = w.pickups[i]; pk.wz -= dm;
    if (pk.kind === 'postcard') pk.anim = renderers.postcard.step(pk.anim, dt);
    else if (pk.kind === 'mango') pk.anim = renderers.mango.step(pk.anim, dt);
    if (magnet && pk.kind === 'postcard' && pk.wz > CFG.playerWorldZ - 3 && pk.wz < CFG.playerWorldZ + 38) {
      pk.laneOff += (w.lanePos - (pk.lane + pk.laneOff)) * Math.min(1, dt * 11);
      pk.alt += (w.jumpHeight - pk.alt) * Math.min(1, dt * 8);
    }
    const tol = (magnet && pk.kind === 'postcard' ? 0.72 : 0.56) + rBonus;
    const altTol = pk.kind === 'postcard' ? 0.65 + rBonus * 0.4 : 0.78;
    if (Math.abs(pk.wz - CFG.playerWorldZ) < 5.2 && Math.abs(pk.lane + pk.laneOff - w.lanePos) < tol && Math.abs(pk.alt - w.jumpHeight) < altTol) {
      const p = projectDepth(CFG.playerWorldZ, w.lanePos, w.camLean);
      const py = p.y - w.jumpHeight * p.laneW * 0.72 - 125;
      if (pk.kind === 'postcard') {
        w.postcards++; w.combo = Math.min(CFG.maxCombo, w.combo + 1); w.maxCombo = Math.max(w.maxCombo, w.combo); w.comboTimer = CFG.comboWindowSec;
        const mult = w.mangoTimer > 0 ? 2 : 1;
        const pts = CFG.postcardBasePoints * w.combo * mult;
        w.score += pts;
        spawnSparkles(w, p.x, py + 45, 7, ['#fff59d', '#ffd54f', '#ff9800']);
        addFloat(w, p.x, py, mult > 1 ? `+${pts} 2×!` : (w.combo > 1 ? `+${pts} ×${w.combo}` : `+${pts}`), w.combo >= 4 ? '#ffca28' : '#fff4de', w.combo >= 4 ? 1.08 : 0.92);
        sfx.coin();
      } else if (pk.kind === 'diya') {
        w.diyaTimer = CFG.diyaDuration; w.diyaShield = true; w.score += 100; w.flashC = '#ffe082'; w.flashA = 0.2;
        spawnSparkles(w, p.x, py + 35, 16, ['#fff59d', '#ffca28', '#f59e0b']);
        addFloat(w, p.x, py - 12, 'SHIELD + MAGNET!', '#fff59d', 1.0);
        sfx.power();
      } else {
        w.mangoTimer = CFG.mangoDashDuration; w.score += 100; w.flashC = '#ffb74d'; w.flashA = 0.22;
        spawnSparkles(w, p.x, py + 35, 16, ['#ffd54f', '#fb923c', '#f97316']);
        addFloat(w, p.x, py - 12, 'MANGO DASH 2×!', '#ffd54f', 1.05);
        sfx.power();
      }
      w.pickups.splice(i, 1);
    } else if (pk.wz < -10) w.pickups.splice(i, 1);
  }

  hudTick += dt;
  if (hudTick >= 0.08) { hudTick = 0; syncHud(); }
}

// --- Boot & input wiring ---
const canvas = $('vd-canvas');
const ctx = canvas.getContext('2d');

$('vd-start-btn').addEventListener('click', () => startRun(false));
$('vd-endless-start-btn').addEventListener('click', () => startRun(true));
$('vd-resume-btn').addEventListener('click', () => setStatus('PLAYING'));
$('vd-restart-btn').addEventListener('click', () => startRun(world.endless));
$('vd-menu-btn').addEventListener('click', () => { world = createWorld(false, 0); setStatus('START'); });
$('vd-end-retry').addEventListener('click', () => startRun(world.endless));
$('vd-end-endless').addEventListener('click', () => startRun(true, Math.floor(world.score)));
$('vd-end-menu').addEventListener('click', () => { world = createWorld(false, 0); setStatus('START'); });
$('vd-pause-btn').addEventListener('click', () => {
  if (status === 'PLAYING') setStatus('PAUSED');
  else if (status === 'PAUSED') setStatus('PLAYING');
});

const assistBtn = $('vd-assist-btn');
const syncAssist = () => {
  assistBtn.setAttribute('aria-pressed', String(assistOn));
  assistBtn.textContent = assistOn ? 'Assist: ON' : 'Assist: OFF';
};
syncAssist();
assistBtn.addEventListener('click', () => {
  assistOn = !assistOn;
  try { localStorage.setItem(STORAGE.assist, String(assistOn)); } catch {}
  syncAssist();
});

document.querySelectorAll('[data-vd-dir]').forEach(btn => {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    queueDir(btn.dataset.vdDir);
  });
});

window.addEventListener('keydown', e => {
  if (e.target?.closest?.('input, textarea, select, dialog[open]') || !document.getElementById('nav-menu-drawer')?.hidden && !matchMedia('(min-width: 900px)').matches) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') { e.preventDefault(); queueDir('left'); }
  else if (k === 'arrowright' || k === 'd') { e.preventDefault(); queueDir('right'); }
  else if (k === 'arrowup' || k === 'w' || k === ' ') {
    if (status === 'PLAYING' || status === 'START') { e.preventDefault(); queueDir('up'); }
  } else if (k === 'arrowdown' || k === 's') { e.preventDefault(); queueDir('down'); }
  else if (k === 'p' || k === 'escape') {
    if (status === 'PLAYING') setStatus('PAUSED');
    else if (status === 'PAUSED') setStatus('PLAYING');
  }
});

// Swipe-anywhere support on the game stage
let sx0 = 0, sy0 = 0, spId = null, sFired = false;
const stageEl = $('vd-stage');
stageEl.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  spId = e.pointerId; sFired = false; sx0 = e.clientX; sy0 = e.clientY;
});
stageEl.addEventListener('pointermove', e => {
  if (e.pointerId !== spId || sFired || status !== 'PLAYING') return;
  const dx = e.clientX - sx0, dy = e.clientY - sy0;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < CFG.swipeThresholdPx) return;
  sFired = true;
  queueDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
});
stageEl.addEventListener('pointerup', e => { if (e.pointerId === spId) spId = null; });
stageEl.addEventListener('pointercancel', e => { if (e.pointerId === spId) spId = null; });

let lastTime = performance.now();
let acc = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    step(STEP);
    acc -= STEP;
    steps++;
  }
  render(ctx, world);
  requestAnimationFrame(loop);
}

preloadAssets().then(() => {
  $('vd-loader').hidden = true;
  syncHud();
  requestAnimationFrame(loop);
});
