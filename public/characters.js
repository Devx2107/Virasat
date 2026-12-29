// 6 handcrafted pixel-art family characters (young boy, young girl, uncle, aunty, dada, dadi)
// Used both in the Choose Your Character dialog and live on the walking courtyard canvas.

export const CHAR_KEY = 'virasat_character';

export const CHARACTERS = [
  {
    id: 'boy',
    name: 'Young Boy',
    tag: 'Beta · Explorer',
    skin: '#cf9e74',
    skinShade: '#b28157',
    hair: '#2b211c',
    outfit: '#3d8f82',
    outfitDark: '#2a635a',
    accent: '#ffd278',
    pants: '#34414f',
    style: 'boy',
  },
  {
    id: 'girl',
    name: 'Young Girl',
    tag: 'Beti · Storyteller',
    skin: '#d4a379',
    skinShade: '#b5845d',
    hair: '#2a1f1b',
    outfit: '#d66855',
    outfitDark: '#9e4334',
    accent: '#f7c54f',
    pants: '#4b3b55',
    style: 'girl',
  },
  {
    id: 'uncle',
    name: 'Uncle',
    tag: 'Chachu · Papa',
    skin: '#c69368',
    skinShade: '#a6764f',
    hair: '#2e2521',
    outfit: '#8c6e46',
    outfitDark: '#614a2e',
    accent: '#e8c47a',
    pants: '#363b45',
    style: 'uncle',
  },
  {
    id: 'aunty',
    name: 'Aunty',
    tag: 'Mausi · Maa',
    skin: '#cd9b72',
    skinShade: '#ad7d56',
    hair: '#2c221e',
    outfit: '#8b4e73',
    outfitDark: '#60324e',
    accent: '#f0b84e',
    pants: '#4c2b40',
    style: 'aunty',
  },
  {
    id: 'dada',
    name: 'Dada Ji',
    tag: 'Grandfather',
    skin: '#c99971',
    skinShade: '#ab7e58',
    hair: '#dedad2',
    outfit: '#e6dcc8',
    outfitDark: '#b8aa90',
    accent: '#8a6f4d',
    pants: '#585046',
    style: 'dada',
  },
  {
    id: 'dadi',
    name: 'Dadi Ji',
    tag: 'Grandmother',
    skin: '#cfa079',
    skinShade: '#b2835c',
    hair: '#e6e4df',
    outfit: '#f2e8d8',
    outfitDark: '#c9b89c',
    accent: '#9c2d34',
    pants: '#7d262b',
    style: 'dadi',
  },
];

export const CHARACTER_MAP = Object.fromEntries(CHARACTERS.map(c => [c.id, c]));

export function getSelectedCharacter() {
  try {
    const saved = localStorage.getItem(CHAR_KEY);
    return CHARACTER_MAP[saved] ? saved : 'boy';
  } catch {
    return 'boy';
  }
}

export function setSelectedCharacter(id) {
  const next = CHARACTER_MAP[id] ? id : 'boy';
  try { localStorage.setItem(CHAR_KEY, next); } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('virasat:character-change', { detail: next }));
  }
  return next;
}

const PORTRAIT_BG = {
  twilight: '#232c4a',
  '1940s': '#242424',
  afternoon: '#f2dfc0',
};

export function drawCharacterPortrait(ctx, charId, tick = 0, era = 'twilight') {
  const c = CHARACTER_MAP[charId] || CHARACTER_MAP.boy;
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = PORTRAIT_BG[era] || PORTRAIT_BG.twilight;
  ctx.fillRect(0, 0, 32, 32);

  const bob = Math.sin(tick * 0.08) > 0.6 ? 1 : 0;
  const blink = tick % 58 === 0 || tick % 58 === 1;

  // Shoulders / torso
  ctx.fillStyle = c.outfitDark;
  ctx.fillRect(6, 22 + bob, 20, 10);
  ctx.fillStyle = c.outfit;
  ctx.fillRect(7, 21 + bob, 18, 11);
  // Scarf / pallu / shawl / collar accent
  if (c.style === 'dadi' || c.style === 'aunty') {
    ctx.fillStyle = c.accent;
    for (let i = 0; i < 10; i++) ctx.fillRect(7 + Math.floor(i * 0.7), 21 + bob + i, 5, 2);
  } else if (c.style === 'dada') {
    ctx.fillStyle = c.accent;
    ctx.fillRect(7, 21 + bob, 5, 11);
    ctx.fillRect(20, 21 + bob, 5, 11);
  } else if (c.style === 'girl') {
    ctx.fillStyle = c.accent;
    ctx.fillRect(10, 21 + bob, 12, 2);
  } else {
    ctx.fillStyle = c.accent;
    ctx.fillRect(14, 21 + bob, 4, 5);
  }

  // Neck
  ctx.fillStyle = c.skinShade;
  ctx.fillRect(13, 18 + bob, 6, 4);

  // Back hair / braids / bun
  if (c.style === 'girl') {
    ctx.fillStyle = c.hair;
    ctx.fillRect(7, 13 + bob, 3, 10);
    ctx.fillRect(22, 13 + bob, 3, 10);
    ctx.fillStyle = c.accent; // ribbons
    ctx.fillRect(7, 18 + bob, 3, 2);
    ctx.fillRect(22, 18 + bob, 3, 2);
  } else if (c.style === 'dadi' || c.style === 'aunty') {
    ctx.fillStyle = c.hair;
    ctx.fillRect(11, 3 + bob, 10, 5);
    if (c.style === 'dadi') {
      ctx.fillStyle = '#fff8e8'; // gajra
      ctx.fillRect(19, 5 + bob, 2, 2);
    }
  }

  // Head
  ctx.fillStyle = c.skinShade;
  ctx.fillRect(10, 8 + bob, 12, 11);
  ctx.fillStyle = c.skin;
  ctx.fillRect(11, 7 + bob, 10, 11);

  // Hair on top
  ctx.fillStyle = c.hair;
  ctx.fillRect(10, 6 + bob, 12, 4);
  if (c.style === 'boy') {
    ctx.fillRect(11, 4 + bob, 4, 2);
    ctx.fillRect(17, 5 + bob, 3, 2);
  } else {
    ctx.fillRect(9, 8 + bob, 2, 5);
    ctx.fillRect(21, 8 + bob, 2, 5);
  }

  // Bindi for girl / aunty / dadi
  if (c.style === 'aunty' || c.style === 'dadi') {
    ctx.fillStyle = '#b9362c';
    ctx.fillRect(15, 10 + bob, 2, 2);
  } else if (c.style === 'girl') {
    ctx.fillStyle = '#d64541';
    ctx.fillRect(15, 10 + bob, 1, 1);
  }

  // Eyes
  if (blink) {
    ctx.fillStyle = '#2d1e16';
    ctx.fillRect(12, 13 + bob, 2, 1);
    ctx.fillRect(18, 13 + bob, 2, 1);
  } else {
    ctx.fillStyle = '#241812';
    ctx.fillRect(12, 12 + bob, 2, 2);
    ctx.fillRect(18, 12 + bob, 2, 2);
  }

  // Spectacles for uncle / dada / dadi
  if (c.style === 'uncle' || c.style === 'dada' || c.style === 'dadi') {
    ctx.fillStyle = c.style === 'dadi' ? '#e5b24d' : '#6c6257';
    ctx.fillRect(11, 11 + bob, 4, 1);
    ctx.fillRect(11, 14 + bob, 4, 1);
    ctx.fillRect(17, 11 + bob, 4, 1);
    ctx.fillRect(17, 14 + bob, 4, 1);
    ctx.fillRect(15, 12 + bob, 2, 1);
  }

  // Moustache for uncle / dada
  if (c.style === 'uncle' || c.style === 'dada') {
    ctx.fillStyle = c.style === 'dada' ? '#e6e3dc' : '#2e241f';
    ctx.fillRect(13, 15 + bob, 6, 2);
  }

  // Smile
  ctx.fillStyle = '#8b4338';
  ctx.fillRect(14, 17 + bob, 4, 1);
}

/**
 * Draws a distinct walking pixel character inside the courtyard canvas.
 */
export function drawWorldCharacter(ctx, x, y, t, moving, facing, charId, label = '', disco = false, blockFn, shadowFn, tagFn) {
  const c = CHARACTER_MAP[charId] || CHARACTER_MAP.boy;
  const bounce = disco && t ? Math.round(Math.abs(Math.sin(t / 210)) * 4) : 0;
  const step = moving && Math.sin(t / 78) > 0.1 ? 2 : (disco && t && Math.sin(t / 210) > 0 ? 1 : 0);
  const armWave = disco && t ? Math.round(Math.sin(t / 180 + x * 0.1) * 4) : 0;
  const by = y - bounce;

  shadowFn(ctx, x + 1, y, 8);
  // Legs / lower saree
  if (c.style === 'dadi' || c.style === 'aunty') {
    blockFn(ctx, x - 5, by - 8, 10, 7, c.pants);
    blockFn(ctx, x - 4, by - 2, 3, 2, '#3a2c26');
    blockFn(ctx, x + 1, by - 2, 3, 2, '#3a2c26');
  } else {
    blockFn(ctx, x - 4, by - 8, 4, 7 - step, c.pants);
    blockFn(ctx, x + 1, by - 8, 4, 5 + step, c.pants);
    blockFn(ctx, x - 5, by - 2 - step, 5, 2, '#34332e');
    blockFn(ctx, x + 1, by - 2 + step, 5, 2, '#34332e');
  }
  // Torso
  blockFn(ctx, x - 6, by - 17, 12, 10, c.outfitDark);
  blockFn(ctx, x - 5, by - 16, 10, 9, c.outfit);
  // Accent sash / pallu / shawl
  if (c.style === 'dadi' || c.style === 'aunty') {
    blockFn(ctx, x - 5, by - 16, 3, 9, c.accent);
    blockFn(ctx, x - 2, by - 13, 3, 6, c.accent);
  } else if (c.style === 'dada') {
    blockFn(ctx, x - 5, by - 16, 3, 9, c.accent);
    blockFn(ctx, x + 2, by - 16, 3, 9, c.accent);
  } else {
    blockFn(ctx, x - 4, by - 16, 3, 3, c.accent);
  }
  // Arms
  blockFn(ctx, x - 7, by - 15 + step - armWave, 3, 6, c.skinShade);
  blockFn(ctx, x + 5, by - 15 - step + armWave, 3, 6, c.skin);
  // Head
  blockFn(ctx, x - 4, by - 26, 8, 10, '#564034');
  blockFn(ctx, x - 3, by - 24, 7, 7, c.skin);
  blockFn(ctx, x - 4, by - 26, 8, 3, c.hair);
  blockFn(ctx, x - 5, by - 25, 2, 5, c.hair);
  if (c.style === 'girl') {
    blockFn(ctx, x - 6, by - 21, 2, 5, c.hair);
    blockFn(ctx, x + 4, by - 21, 2, 5, c.hair);
    blockFn(ctx, x - 6, by - 17, 2, 1, c.accent);
    blockFn(ctx, x + 4, by - 17, 2, 1, c.accent);
  } else if (c.style === 'dadi' || c.style === 'aunty') {
    blockFn(ctx, x - 3, by - 28, 6, 3, c.hair);
    if (c.style === 'dadi') blockFn(ctx, x + 2, by - 27, 2, 1, '#fff8e8');
  }
  if (facing !== 'up') {
    blockFn(ctx, x + (facing === 'left' ? -3 : 2), by - 21, 1, 1, '#2d201a');
    if (c.style === 'uncle' || c.style === 'dada') {
      blockFn(ctx, x - 2, by - 19, 4, 1, c.style === 'dada' ? '#e6e3dc' : '#2e241f');
    }
    if (c.style === 'dadi' || c.style === 'aunty') {
      blockFn(ctx, x, by - 22, 1, 1, '#b9362c');
    }
  } else {
    blockFn(ctx, x - 4, by - 25, 8, 7, c.hair);
  }
  // Tiny royal crown for the player avatar whenever Golden Dadi is unlocked!
  if (!label) {
    let hasGolden = false;
    try { hasGolden = localStorage.getItem('virasat_golden_dadi') === 'true'; } catch {}
    if (hasGolden) {
      const cy = c.style === 'dadi' || c.style === 'aunty' ? by - 31 : by - 29;
      blockFn(ctx, x - 4, cy, 8, 3, '#b9770e');
      blockFn(ctx, x - 3, cy + 1, 6, 1, '#ffd85b');
      blockFn(ctx, x - 4, cy - 2, 2, 2, '#ffd85b');
      blockFn(ctx, x - 1, cy - 3, 2, 3, '#ffd85b');
      blockFn(ctx, x + 2, cy - 2, 2, 2, '#ffd85b');
      blockFn(ctx, x - 1, cy + 1, 1, 1, '#e63946');
    }
  }
  if (label) {
    const discoColors = ['#ff6ad5', '#57f0ff', '#ffd85b', '#7eff9b', '#b88cff'];
    tagFn(ctx, label, x, by - 31, disco && t ? discoColors[Math.floor(t / 260) % discoColors.length] : '#f3e6c7', disco && t ? '#1b1428' : '#8b8064');
  }
}

export function initCharacterPicker({ getEra } = {}) {
  if (typeof document === 'undefined' || document.getElementById('char-picker-btn')) return;
  const topControls = document.querySelector('.top-controls');
  if (!topControls) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'char-picker-btn';
  btn.className = 'emoji-toggle char-picker-btn';
  btn.title = 'Choose your character';
  btn.setAttribute('aria-label', 'Choose your character');
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-controls', 'char-picker-dialog');
  btn.innerHTML = '<canvas id="char-picker-btn-canvas" width="32" height="32" aria-hidden="true"></canvas>';
  const eggBtn = document.getElementById('dadi-party-btn');
  if (eggBtn && eggBtn.parentNode === topControls) eggBtn.after(btn);
  else topControls.appendChild(btn);

  const dialog = document.createElement('dialog');
  dialog.id = 'char-picker-dialog';
  dialog.className = 'char-picker-dialog';
  dialog.setAttribute('aria-labelledby', 'char-picker-title');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="char-picker-title">Choose your character</h2>
      <button type="button" id="char-picker-close" class="outline" aria-label="Close">×</button>
    </div>
    <p class="sp-hint" style="margin:0 0 14px">Pick who walks through the courtyards. You can switch anytime.</p>
    <div class="char-grid" id="char-picker-grid"></div>
  `;
  document.body.appendChild(dialog);

  const grid = dialog.querySelector('#char-picker-grid');
  const cardCanvases = new Map();

  for (const ch of CHARACTERS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'char-card';
    card.dataset.charId = ch.id;
    card.innerHTML = `<canvas width="32" height="32" aria-hidden="true"></canvas><strong>${ch.name}</strong><small>${ch.tag}</small>`;
    const cv = card.querySelector('canvas');
    const cctx = cv.getContext('2d');
    cctx.imageSmoothingEnabled = false;
    cardCanvases.set(ch.id, cctx);
    card.addEventListener('click', () => {
      setSelectedCharacter(ch.id);
      syncSelected();
      dialog.close();
    });
    grid.appendChild(card);
  }

  const btnCanvas = btn.querySelector('canvas');
  const btnCtx = btnCanvas.getContext('2d');
  btnCtx.imageSmoothingEnabled = false;

  function syncSelected() {
    const active = getSelectedCharacter();
    grid.querySelectorAll('.char-card').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.charId === active));
    });
    btn.title = `Character: ${CHARACTER_MAP[active]?.name || 'Boy'} (click to change)`;
  }

  btn.addEventListener('click', () => {
    syncSelected();
    if (!dialog.open) dialog.showModal();
  });
  dialog.querySelector('#char-picker-close')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close();
  });
  window.addEventListener('virasat:character-change', syncSelected);
  syncSelected();

  let tick = 0;
  let last = 0;
  function loop(ts) {
    if (ts - last >= 110) {
      last = ts;
      tick++;
      const era = typeof getEra === 'function' ? getEra() : 'twilight';
      drawCharacterPortrait(btnCtx, getSelectedCharacter(), tick, era);
      if (dialog.open) {
        for (const [id, cctx] of cardCanvases.entries()) {
          drawCharacterPortrait(cctx, id, tick, era);
        }
      }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
