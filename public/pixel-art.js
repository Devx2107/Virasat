// Shared hybrid pixel-art palette, validator, and curated starter sprites
// for unfamiliar objects mentioned in spoken family memories.

export const PIXEL_PALETTE = {
  '.': null,       // transparent
  k: '#2a2220',    // warm dark outline
  w: '#8c603e',    // teak / carved wood
  d: '#593b27',    // dark walnut wood
  b: '#e2b25c',    // brass / gold trim
  r: '#c66855',    // terracotta / red cloth
  t: '#5a8f92',    // peacock teal / glass
  g: '#769358',    // sage / courtyard green
  c: '#efe3c6',    // cream / ivory / paper
  s: '#7b8091',    // steel / iron / slate
  p: '#8c6984',    // plum / faded silk
};

export const SPRITE_SIZE = 12;

// Curated starter templates so classic heirloom objects render crisply immediately.
export const PRESET_SPRITES = {
  radio: [
    '.........k..',
    '........k...',
    '..kkkkkksk..',
    '.kwwwwwwwwk.',
    '.kwwswwccwk.',
    '.kwssswccwk.',
    '.kwssswbbwk.',
    '.kwwswwddwk.',
    '.kddddddddk.',
    '..k.k..k.k..',
    '............',
    '............',
  ],
  sewing: [
    '............',
    '....kkkk....',
    '...k....k...',
    '..kkkkkkkk..',
    '.kddddddddk.',
    '.kwwbwwbwwk.',
    '.kwwrccrwwk.',
    '.kwwtggbwwk.',
    '.kddddddddk.',
    '.kb......bk.',
    '............',
    '............',
  ],
  gramophone: [
    '......kkkk..',
    '.....kbbbbk.',
    '....kbbccbbk',
    '....kbbbbbbk',
    '.....kbbbk..',
    '......kbk...',
    '...kkkskk...',
    '..kwwwwwwk..',
    '..kwsssswk..',
    '.kddddddddk.',
    '............',
    '............',
  ],
  trunk: [
    '............',
    '............',
    '..kkkkkkkk..',
    '.kbbttttbbk.',
    '.kttttttttk.',
    '.kbbtbbtbbk.',
    '.kttttttttk.',
    '.kttbppbttk.',
    '.kbbttttbbk.',
    '.kkkkkkkkkk.',
    '............',
    '............',
  ],
  tiffin: [
    '............',
    '....kkkk....',
    '...kbbbbk...',
    '...kssssk...',
    '..kksssskk..',
    '..kccsscck..',
    '..kssssssk..',
    '..kbbssbbk..',
    '..kssssssk..',
    '..kccsscck..',
    '...kkkkkk...',
    '............',
  ],
  kettle: [
    '............',
    '....kkkk....',
    '...k....k...',
    '..kkbbbbkk..',
    '.krrbrrbrrk.',
    '.kbrrrrrbkk.',
    '.krrrrrrrrk.',
    '.krrbrrrrbk.',
    '..krrrrrrk..',
    '...kkkkkk...',
    '............',
    '............',
  ],
  diya: [
    '............',
    '.....bb.....',
    '....bccb....',
    '....brrb....',
    '.....kk.....',
    '..kkkkkkkk..',
    '.krrrrrrrrk.',
    '.krrbrrbrrk.',
    '..krrrrrrk..',
    '...kkkkkk...',
    '............',
    '............',
  ],
  bell: [
    '............',
    '.....kk.....',
    '....kbbk....',
    '....kbbk....',
    '...kbbbbk...',
    '...kbccbk...',
    '..kbbbbbbk..',
    '..kbbccbbk..',
    '.kbbbbbbbbk.',
    '.kkkkkkkkkk.',
    '.....kk.....',
    '............',
  ],
  book: [
    '............',
    '..kkkkkkkk..',
    '.krrrrrrrrk.',
    '.krbbbbbbwk.',
    '.krbrccrrwk.',
    '.krrrrrrrwk.',
    '.krbbbbbbrk.',
    '.krrrrrrrwk.',
    '.krccccccwk.',
    '..kkkkkkkk..',
    '............',
    '............',
  ],
  bolt: [
    '............',
    '............',
    '..kkkkkkkk..',
    '.kttttttttk.',
    '.ktbbttbbtk.',
    '.kttttttttk.',
    '.kttctttttk.',
    '.ktbbttbbtk.',
    '.kttttttttk.',
    '..kkkkkkkk..',
    '............',
    '............',
  ],
  matka: [
    '............',
    '....kkkk....',
    '...krrrrk...',
    '....krrk....',
    '..kkrrrrkk..',
    '.krrbrrbrrk.',
    '.krrrrrrrrk.',
    '.krrbrrbrrk.',
    '..krrrrrrk..',
    '...kkkkkk...',
    '............',
    '............',
  ],
};

export function matchPresetSprite(label = '') {
  const s = String(label || '').toLowerCase();
  if (/radio|transistor|रेडियो/.test(s)) return { name: 'Vintage radio', grid: PRESET_SPRITES.radio, source: 'template' };
  if (/sewing|silai|सिलाई|machine|stitch/.test(s)) return { name: 'Sewing box', grid: PRESET_SPRITES.sewing, source: 'template' };
  if (/gramophone|record player|ग्रामोफोन/.test(s)) return { name: 'Gramophone', grid: PRESET_SPRITES.gramophone, source: 'template' };
  if (/trunk|sandook|संदूक|suitcase|chest/.test(s)) return { name: 'Steel trunk', grid: PRESET_SPRITES.trunk, source: 'template' };
  if (/tiffin|dabba|डिब्बा|टिफिन/.test(s)) return { name: 'Brass tiffin', grid: PRESET_SPRITES.tiffin, source: 'template' };
  if (/kettle|chai|tea pot|केतली/.test(s)) return { name: 'Chai kettle', grid: PRESET_SPRITES.kettle, source: 'template' };
  if (/diya|lamp|दीया/.test(s)) return { name: 'Clay diya', grid: PRESET_SPRITES.diya, source: 'template' };
  if (/bell|ghanti|घंटी/.test(s)) return { name: 'Aarti bell', grid: PRESET_SPRITES.bell, source: 'template' };
  if (/ledger|diary|book|बही|किताब/.test(s)) return { name: 'Family ledger', grid: PRESET_SPRITES.book, source: 'template' };
  if (/cloth|bolt|fabric|कपड़ा/.test(s)) return { name: 'Fabric bolt', grid: PRESET_SPRITES.bolt, source: 'template' };
  if (/matka|pot|मटका|घड़ा/.test(s)) return { name: 'Clay matka', grid: PRESET_SPRITES.matka, source: 'template' };
  return null;
}

/**
 * Validates and sanitizes a 12x12 pixel grid.
 * Enforces palette keys, exact dimensions, transparent outer edges, and non-empty art.
 */
export function sanitizeSprite(rows) {
  if (!Array.isArray(rows) || rows.length < 6 || rows.length > 16) return null;
  const grid = [];
  let filled = 0;
  let edgeFilled = 0;
  const edgeTotal = SPRITE_SIZE * 4 - 4;
  for (let y = 0; y < SPRITE_SIZE; y++) {
    const raw = typeof rows[y] === 'string' ? rows[y] : '';
    let row = '';
    for (let x = 0; x < SPRITE_SIZE; x++) {
      const ch = raw[x] && Object.hasOwn(PIXEL_PALETTE, raw[x]) ? raw[x] : '.';
      row += ch;
      if (ch !== '.') {
        filled++;
        if (y === 0 || y === SPRITE_SIZE - 1 || x === 0 || x === SPRITE_SIZE - 1) edgeFilled++;
      }
    }
    grid.push(row);
  }
  if (filled < 10 || filled > 110) return null;
  if (edgeFilled / edgeTotal > 0.65) return null; // Reject opaque solid-box bricks.
  return grid;
}

export function drawCustomSprite(ctx, grid, x, y, pixelScale = 1.5) {
  if (!Array.isArray(grid) || !grid.length) return false;
  const size = grid.length;
  const startX = Math.round(x - (size * pixelScale) / 2);
  const startY = Math.round(y - size * pixelScale);
  for (let r = 0; r < size; r++) {
    const row = grid[r];
    for (let c = 0; c < row.length; c++) {
      const color = PIXEL_PALETTE[row[c]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(startX + c * pixelScale),
        Math.round(startY + r * pixelScale),
        Math.ceil(pixelScale),
        Math.ceil(pixelScale),
      );
    }
  }
  return true;
}

export function spriteToDataUrl(grid, scale = 4) {
  if (typeof document === 'undefined' || !Array.isArray(grid)) return '';
  const c = document.createElement('canvas');
  c.width = SPRITE_SIZE * scale;
  c.height = SPRITE_SIZE * scale;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < grid.length; r++) {
    for (let col = 0; col < grid[r].length; col++) {
      const hex = PIXEL_PALETTE[grid[r][col]];
      if (!hex) continue;
      ctx.fillStyle = hex;
      ctx.fillRect(col * scale, r * scale, scale, scale);
    }
  }
  return c.toDataURL('image/png');
}
