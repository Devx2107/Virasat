import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const readPublic = name => readFile(new URL(`../public/${name}`, import.meta.url), 'utf8');

function extractVars(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  assert.ok(match, `Missing CSS block for ${selector}`);
  const vars = {};
  for (const [, name, val] of match[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars[name] = val.trim();
  }
  return vars;
}

function hexToRgb(hex) {
  const clean = hex.trim().replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  assert.match(full, /^[0-9a-f]{6}$/i, `Expected hex color, got ${hex}`);
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function parseColor(color) {
  const c = color.trim();
  if (c.startsWith('#')) return [...hexToRgb(c), 1];
  const m = c.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  assert.ok(m, `Unsupported color format: ${color}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}

function composite(fg, bg) {
  const a = fg[3];
  return [
    fg[0] * a + bg[0] * (1 - a),
    fg[1] * a + bg[1] * (1 - a),
    fg[2] * a + bg[2] * (1 - a),
    1,
  ];
}

function luminance([r, g, b]) {
  const lin = [r, g, b].map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fgHex, bgHex) {
  const l1 = luminance(parseColor(fgHex));
  const l2 = luminance(parseColor(bgHex));
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const REQUIRED_TOKENS = [
  '--bg', '--surface-solid', '--surface-2', '--surface-input',
  '--ink', '--ink-soft', '--muted', '--placeholder',
  '--gold-text', '--teal-ink', '--coral-ink',
  '--surface-overlay', '--overlay-ink', '--quote-ink',
];

test('All three era themes define complete tokens and meet WCAG AA >= 4.5:1 contrast', async () => {
  const shellCss = await readPublic('shell.css');
  const twilight = extractVars(shellCss, ':root');
  const sepia = { ...twilight, ...extractVars(shellCss, ':root[data-era="1940s"]') };
  const sunlit = { ...twilight, ...extractVars(shellCss, ':root[data-era="afternoon"]') };

  // Ensure Sunlit is genuinely a light theme while Twilight/1940s are dark themes
  assert.ok(luminance(parseColor(twilight['--bg'])) < 0.05, 'Twilight --bg should be dark');
  assert.ok(luminance(parseColor(sepia['--bg'])) < 0.05, '1940s --bg should be dark');
  assert.ok(luminance(parseColor(sunlit['--bg'])) > 0.8, 'Sunlit (afternoon) --bg should be bright warm ivory');
  assert.match(shellCss, /:root\[data-era="afternoon"\]\s*\{[^}]*color-scheme:\s*light/);

  for (const [name, vars] of [['twilight', twilight], ['1940s', sepia], ['afternoon', sunlit]]) {
    for (const token of REQUIRED_TOKENS) {
      assert.ok(vars[token], `${name}: missing ${token}`);
    }
    const cardBg = vars['--surface-solid'];
    const bg = vars['--bg'];
    const surface2 = vars['--surface-2'];
    const inputBg = vars['--surface-input'];
    const overlayBg = composite(parseColor(vars['--surface-overlay']), parseColor(bg));
    const overlayHex = '#' + overlayBg.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

    for (const [label, fg, against] of [
      ['--ink on card', vars['--ink'], cardBg],
      ['--ink-soft on card', vars['--ink-soft'], cardBg],
      ['--muted on card', vars['--muted'], cardBg],
      ['--muted on bg', vars['--muted'], bg],
      ['--muted on surface-2', vars['--muted'], surface2],
      ['--placeholder on input', vars['--placeholder'], inputBg],
      ['--gold-text on card', vars['--gold-text'], cardBg],
      ['--gold-text on surface-2', vars['--gold-text'], surface2],
      ['--quote-ink on card', vars['--quote-ink'], cardBg],
      ['--overlay-ink on overlay', vars['--overlay-ink'], overlayHex],
      ['--accent-ink on primary gold', vars['--accent-ink'], '#f09c24'],
      ['--teal on card', vars['--teal'], cardBg],
    ]) {
      const ratio = contrastRatio(fg, against);
      assert.ok(ratio >= 4.5, `${name}: ${label} contrast ${ratio.toFixed(2)} < 4.5`);
    }
  }
});

test('Stylesheets contain no hardcoded dark-navy surface overrides', async () => {
  const forbidden = /rgba\(\s*(?:7,\s*11,\s*25|8,\s*13,\s*29|10,\s*15,\s*34|12,\s*18,\s*38|12,\s*19,\s*40|16,\s*24,\s*52|18,\s*25,\s*52)\s*,/;
  for (const file of ['shell.css', 'style.css', 'family.css']) {
    const css = await readPublic(file);
    assert.equal(forbidden.test(css), false, `${file} still contains a hardcoded dark-navy rgba() override`);
  }
});
