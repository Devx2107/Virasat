import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

function makeMockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy({}, {
    get(_target, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => grad;
      if (prop === 'globalAlpha') return 1;
      return noop;
    },
    set() { return true; },
  });
}

test('createWorld ignores WASD/Arrow keys while #nav-menu-drawer is open even if focus is on document.body', async () => {
  const windowListeners = new Map();
  let navDrawerHidden = false;
  let dialogOpen = false;
  let rafCallback = null;

  const prevGlobals = {
    window: globalThis.window,
    document: globalThis.document,
    matchMedia: globalThis.matchMedia,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    performance: globalThis.performance,
  };

  const mockBody = {
    tagName: 'BODY',
    closest: () => null,
  };

  const navDrawerEl = {
    id: 'nav-menu-drawer',
    get hidden() { return navDrawerHidden; },
    hasAttribute: attr => attr === 'data-drawer',
    closest: sel => (sel.includes('[data-drawer]') ? navDrawerEl : null),
  };

  globalThis.window = {
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
  };
  globalThis.document = {
    body: mockBody,
    createElement: () => ({ width: 0, height: 0, getContext: () => makeMockCtx() }),
    getElementById: id => (id === 'nav-menu-drawer' ? navDrawerEl : null),
    querySelector: sel => {
      if (sel.includes('#nav-menu-drawer:not([hidden])') && !navDrawerHidden) return navDrawerEl;
      if (sel.includes('[data-drawer]:not([hidden])') && !navDrawerHidden) return navDrawerEl;
      if (sel.includes('dialog[open]') && dialogOpen) return { open: true };
      return null;
    },
  };
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.requestAnimationFrame = cb => {
    rafCallback = cb;
    return 1;
  };

  try {
    const { createWorld } = await import(`../public/world.js?bust=${Date.now()}`);
    const canvas = { getContext: () => makeMockCtx() };
    const moves = [];
    const player = createWorld(
      canvas,
      () => ({ mode: 'explore', scene: 'courtyard', era: 'twilight', saved: [], draft: [], peers: [], destinations: [] }),
      () => {},
      () => {},
      pos => moves.push(pos),
      () => {},
      () => true
    );

    const startX = player.x;
    const startY = player.y;

    // Simulate #nav-menu-drawer open while focus has blurred to document.body
    navDrawerHidden = false;
    const keydownHandlers = windowListeners.get('keydown') || [];
    let prevented = false;
    for (const fn of keydownHandlers) {
      fn({
        key: 'ArrowRight',
        target: mockBody,
        preventDefault() { prevented = true; },
      });
    }

    // Advance two render frames to verify player did not move
    rafCallback?.(100);
    rafCallback?.(250);

    assert.equal(prevented, false, 'should not capture ArrowRight while #nav-menu-drawer is open');
    assert.equal(player.x, startX, 'player.x must not move while #nav-menu-drawer is open');
    assert.equal(player.y, startY, 'player.y must not move while #nav-menu-drawer is open');
    assert.equal(moves.length, 0, 'onMove must not emit while #nav-menu-drawer is open');
  } finally {
    globalThis.window = prevGlobals.window;
    globalThis.document = prevGlobals.document;
    globalThis.matchMedia = prevGlobals.matchMedia;
    globalThis.requestAnimationFrame = prevGlobals.requestAnimationFrame;
  }
});

test('app.js E shortcut also guards against open #nav-menu-drawer or modal dialog regardless of focus target', async () => {
  const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  const eHandlerMatch = appJs.match(/window\.addEventListener\('keydown',\s*event\s*=>\s*\{[\s\S]*?triggerInspectNearest\(\);[\s\S]*?\}\);/);
  assert.ok(eHandlerMatch, 'missing E key handler in app.js');
  const handlerSrc = eHandlerMatch[0];
  assert.ok(
    handlerSrc.includes('nav-menu-drawer') || handlerSrc.includes('api-dialog') || handlerSrc.includes('[data-drawer]:not([hidden])'),
    'app.js E key handler must check open #nav-menu-drawer / dialog state even when event.target is document.body'
  );
});
