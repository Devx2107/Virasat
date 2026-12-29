import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const readPublic = name => readFile(new URL(`../public/${name}`, import.meta.url), 'utf8');

function assertSharedShell(html, pageName, { isDemo = true, isHome = false } = {}) {
  assert.ok(html.includes('href="/shell.css"'), `${pageName}: missing /shell.css`);
  if (isHome) {
    assert.ok(html.includes('id="primary-nav"'), `${pageName}: missing #primary-nav on homepage`);
    assert.ok(html.includes('class="places-bar"'), `${pageName}: missing .places-bar on homepage`);
  } else {
    assert.ok(!html.includes('id="primary-nav"'), `${pageName}: places navbar should only appear on homepage`);
    assert.ok(!html.includes('class="places-bar"'), `${pageName}: .places-bar should only appear on homepage`);
  }
  for (const href of ['/gather', '/stories', '/capsules', '/family']) {
    assert.ok(html.includes(`href="${href}"`), `${pageName}: missing nav link ${href}`);
  }
  assert.ok(!html.includes('id="connection"'), `${pageName}: Voice ready connection box should be removed from sidebar`);
  const drawerStart = html.indexOf('id="nav-menu-drawer"');
  const drawerEnd = html.indexOf('</aside>', drawerStart);
  const drawerHtml = drawerStart !== -1 && drawerEnd !== -1 ? html.slice(drawerStart, drawerEnd) : '';
  assert.ok(!drawerHtml.includes('data-scene="courtyard"') && !drawerHtml.includes('data-scene="station"') && !drawerHtml.includes('data-scene="lahore"'), `${pageName}: sidebar must not duplicate Explore scene links`);
  assert.ok(!drawerHtml.includes('Demo museum'), `${pageName}: sidebar must not include Demo museum link`);
  const gIdx = drawerHtml.indexOf('data-nav="gather"');
  const sIdx = drawerHtml.indexOf('data-nav="stories"');
  const cIdx = drawerHtml.indexOf('data-nav="capsules"');
  const fIdx = drawerHtml.indexOf('data-nav="family"');
  assert.ok(gIdx !== -1 && gIdx < sIdx && sIdx < cIdx && cIdx < fIdx, `${pageName}: sidebar Spaces order must stay Gather -> Stories -> Capsules -> Family`);
  assert.ok(drawerHtml.includes('nav-drawer-footer'), `${pageName}: sidebar account controls should sit in .nav-drawer-footer`);
  assert.ok(html.includes('id="nav-menu-toggle"'), `${pageName}: missing #nav-menu-toggle`);
  assert.ok(html.includes('id="nav-menu-drawer"') && html.includes('hidden'), `${pageName}: missing hidden #nav-menu-drawer`);
  for (const era of ['twilight', '1940s', 'afternoon']) {
    assert.ok(html.includes(`<option value="${era}"`), `${pageName}: missing #theme-select option ${era}`);
  }
  assert.ok(html.includes('id="theme-select"'), `${pageName}: missing #theme-select`);
  assert.ok(html.includes('id="toggle-motion"'), `${pageName}: missing #toggle-motion`);
  assert.ok(html.includes('id="toggle-sound"'), `${pageName}: missing #toggle-sound`);
  assert.ok(html.includes('<footer class="site-footer">'), `${pageName}: missing <footer class="site-footer">`);

  if (isDemo) {
    const requiredIds = isHome
      ? ['viewer', 'nav-login-link', 'settings', 'global-search', 'search-semantic']
      : ['viewer', 'nav-login-link', 'settings'];
    for (const id of requiredIds) {
      assert.ok(html.includes(`id="${id}"`), `${pageName}: missing demo shell control #${id}`);
    }
    const settingsIdx = drawerHtml.indexOf('id="settings"');
    const loginIdx = drawerHtml.indexOf('id="nav-login-link"');
    assert.ok(settingsIdx !== -1 && loginIdx !== -1 && settingsIdx < loginIdx, `${pageName}: Sarvam API key button should sit above login link in sidebar footer`);
    const dialogIdx = html.indexOf('<dialog id="api-dialog">');
    assert.ok(dialogIdx !== -1, `${pageName}: missing <dialog id="api-dialog">`);
    assert.ok(drawerStart !== -1 && drawerEnd !== -1, `${pageName}: missing #nav-menu-drawer bounds`);
    assert.ok(
      dialogIdx < drawerStart || dialogIdx > drawerEnd,
      `${pageName}: <dialog id="api-dialog"> must sit outside #nav-menu-drawer`
    );
  }
}

test('main courtyard defaults to collapsed Studio drawer, keeps 3 Studio tabs, 3 Journal sub-views, and courtyard Sarvam triggers', async () => {
  const [html, appJs, css, worldJs] = await Promise.all([
    readPublic('index.html'),
    readPublic('app.js'),
    readPublic('style.css'),
    readPublic('world.js'),
  ]);

  assertSharedShell(html, 'index.html', { isDemo: true, isHome: true });

  // Courtyard-first default
  assert.ok(html.includes('data-drawer-open="false"'));
  assert.ok(html.includes('id="workspace-drawer"') && html.includes('hidden'));
  assert.ok(html.includes('id="drawer-toggle"'));
  assert.ok(html.includes('id="quick-inspect"') && html.includes('id="quick-record"') && html.includes('id="quick-tools"'));
  assert.ok(!html.includes('id="quick-sample"'), 'Try sample quick button should be removed');
  assert.ok(html.includes('id="move-hint"') && html.includes('id="move-hint-close"'), 'floating dismissible move hint should be present');
  assert.ok(!html.includes('<span><kbd>E</kbd> Listen</span>'), 'permanent keyboard strip below buttons should be removed');
  assert.ok(html.includes('id="mobile-dpad"'));
  assert.ok(css.includes('touch-action: none'));
  assert.ok(css.includes('data-drawer-open="true"'));

  // Studio drawer keeps Journal, Guide, Invite while Gather/Stories/Capsules live on dedicated pages
  for (const tab of ['journal', 'guide', 'invite']) {
    assert.ok(html.includes(`data-tab="${tab}"`), `missing Studio tab ${tab}`);
  }
  for (const movedTab of ['gather', 'stories', 'capsules']) {
    assert.ok(!html.includes(`data-tab="${movedTab}"`), `${movedTab} should live on its dedicated page, not inside #workspace-drawer`);
  }

  // 3 Journal sub-views
  for (const view of ['record', 'memories', 'evidence']) {
    assert.ok(html.includes(`data-jview-btn="${view}"`), `missing subview ${view}`);
  }

  // Courtyard Sarvam triggers intact
  for (const id of ['record', 'dictate-btn', 'search-semantic', 'ev-translate', 'ev-speak', 'ev-prism', 'propose-art']) {
    assert.ok(html.includes(`id="${id}"`), `missing Sarvam trigger #${id}`);
  }

  // Fixed pre-existing showEvidence bug + world.js touch API + drawer key guard
  assert.ok(!appJs.includes('showEvidence('), 'showEvidence ReferenceError must be fixed');
  assert.ok(worldJs.includes('setDirection(') && worldJs.includes('stepTo('));
  assert.ok(worldJs.includes('[data-drawer]'));
});

test('/gather, /stories, and /capsules share shell, preserve Sarvam triggers, rewind, curation, Prism, and capsules', async () => {
  const [gatherHtml, gatherJs, storiesHtml, storiesJs, capsulesHtml, capsulesJs] = await Promise.all([
    readPublic('gather.html'),
    readPublic('gather.js'),
    readPublic('stories.html'),
    readPublic('stories.js'),
    readPublic('capsules.html'),
    readPublic('capsules.js'),
  ]);

  assertSharedShell(gatherHtml, 'gather.html', { isDemo: true });
  assertSharedShell(storiesHtml, 'stories.html', { isDemo: true });
  assertSharedShell(capsulesHtml, 'capsules.html', { isDemo: true });

  // Gather: bonfire position, consent-first rewind controls, 7-day curation
  for (const id of ['gather-mic', 'gather-consent', 'gather-ai', 'gather-suggest', 'rewind-arm', 'rewind-save', 'rewind-clear', 'curation-list']) {
    assert.ok(gatherHtml.includes(`id="${id}"`), `gather.html missing #${id}`);
  }
  assert.ok(gatherJs.includes('BONFIRE_POS'), 'gather.js missing BONFIRE_POS');

  // Stories: investigations, Prism comparison, Document AI sample trigger
  for (const id of ['investigation-form', 'stories-list']) {
    assert.ok(storiesHtml.includes(`id="${id}"`), `stories.html missing #${id}`);
  }
  assert.ok(storiesJs.includes('data-doc-sample'), 'stories.js missing data-doc-sample Sarvam trigger');
  assert.ok(storiesJs.includes('/api/stories/compare'), 'stories.js missing /api/stories/compare');
  assert.ok(storiesJs.includes('prism-bars'), 'stories.js missing Prism probability bars');

  // Capsules: sealed/released vault and creation form
  for (const id of ['capsule-form', 'capsules-list', 'cap-trigger', 'cap-guardian']) {
    assert.ok(capsulesHtml.includes(`id="${id}"`), `capsules.html missing #${id}`);
  }
  assert.ok(capsulesJs.includes('/api/capsules'), 'capsules.js missing /api/capsules');
});

test('/family uses courtyard-first layout with shared shell, keyboard-accessible drawer, mobile D-pad, and preserves all Supabase controls', async () => {
  const [html, css, js] = await Promise.all([
    readPublic('family.html'),
    readPublic('family.css'),
    readPublic('family.js'),
  ]);

  assertSharedShell(html, 'family.html', { isDemo: false });

  assert.ok(html.includes('data-drawer-open="false"'));
  assert.ok(html.includes('id="family-drawer"'));
  assert.ok(html.includes('id="fam-dpad"'));
  assert.ok(css.includes('touch-action: none'));
  for (const tab of ['memories', 'add', 'investigate', 'circle', 'inbox']) {
    assert.ok(html.includes(`data-ftab="${tab}"`), `missing family tab ${tab}`);
  }
  for (const id of ['family-map', 'nearby-memory', 'evidence-card', 'evidence-photo', 'evidence-source', 'create-memory', 'voice-transcribe', 'photo-file', 'compare-family', 'family-questions', 'pending-invites', 'family-members']) {
    assert.ok(html.includes(`id="${id}"`), `missing family id #${id}`);
  }
  assert.ok(js.includes('openFamilyLocation('));
  assert.ok(js.includes('rememberFamilyLocation()'));
  assert.ok(html.includes('id="evidence-back"'));
  assert.ok(js.includes("window.addEventListener('hashchange'"));
  assert.ok(html.includes('id="memories-more"'));
  assert.ok(html.includes('id="questions-more"'));
});

test('/invite/:token includes shared heritage top bar, 3-step micro-progress strip, and shared footer', async () => {
  const [html, js] = await Promise.all([
    readPublic('invite.html'),
    readPublic('invite.js'),
  ]);

  assert.ok(html.includes('class="invite-top"'));
  assert.ok(html.includes('id="invite-steps"'));
  assert.ok(html.includes('data-istep="1"') && html.includes('data-istep="2"') && html.includes('data-istep="3"'));
  assert.ok(html.includes('id="receipt-panel"') && html.includes('id="receipt-withdraw"'));
  assert.ok(html.includes('<footer class="site-footer">'));
  assert.ok(js.includes('setInviteStep('));
});

test('server serves all page and shared shell routes with expected content types', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'virasat-routes-'));
  const port = 19100 + Math.floor(Math.random() * 400);
  const child = spawn(process.execPath, ['server.mjs'], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      VIRASAT_DATA_DIR: dataDir,
      SARVAM_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Server start timed out')), 8000);
      child.stdout.once('data', () => { clearTimeout(t); resolve(); });
      child.once('exit', code => { clearTimeout(t); reject(new Error(`Server exited early: ${code}`)); });
    });

    const base = `http://127.0.0.1:${port}`;
    const routeChecks = [
      ['/', 'text/html', 'id="workspace-drawer"'],
      ['/courtyard', 'text/html', 'id="workspace-drawer"'],
      ['/station', 'text/html', 'id="workspace-drawer"'],
      ['/lahore', 'text/html', 'id="workspace-drawer"'],
      ['/gather', 'text/html', 'id="curation-list"'],
      ['/stories', 'text/html', 'id="stories-list"'],
      ['/capsules', 'text/html', 'id="capsules-list"'],
      ['/family', 'text/html', 'id="family-drawer"'],
      ['/invite/demo-token', 'text/html', 'id="invite-steps"'],
      ['/shell.css', 'text/css', '.site-footer'],
      ['/shell.js', 'text/javascript', 'initShell'],
      ['/gather.js', 'text/javascript', 'BONFIRE_POS'],
      ['/stories.js', 'text/javascript', '/api/stories/compare'],
      ['/capsules.js', 'text/javascript', '/api/capsules'],
    ];

    for (const [path, expectedType, marker] of routeChecks) {
      const res = await fetch(`${base}${path}`);
      assert.equal(res.status, 200, `Expected 200 for ${path}, got ${res.status}`);
      assert.ok(
        (res.headers.get('content-type') || '').includes(expectedType),
        `Expected ${expectedType} for ${path}, got ${res.headers.get('content-type')}`
      );
      const body = await res.text();
      assert.ok(body.includes(marker), `Response for ${path} missing expected marker ${marker}`);
    }
  } finally {
    child.kill();
    await new Promise(r => child.once('exit', r));
    try { rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }
});
