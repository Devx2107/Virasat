import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('main courtyard defaults to collapsed Studio drawer, keeps all 6 tabs, 3 Journal sub-views, and 8 Sarvam triggers', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const appJs = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  const css = await readFile(new URL('../public/style.css', import.meta.url), 'utf8');
  const worldJs = await readFile(new URL('../public/world.js', import.meta.url), 'utf8');

  // Courtyard-first default
  assert.ok(html.includes('data-drawer-open="false"'));
  assert.ok(html.includes('id="workspace-drawer"') && html.includes('hidden'));
  assert.ok(html.includes('id="drawer-toggle"'));
  assert.ok(html.includes('id="quick-inspect"') && html.includes('id="quick-record"') && html.includes('id="quick-sample"') && html.includes('id="quick-tools"'));
  assert.ok(html.includes('id="mobile-dpad"'));
  assert.ok(css.includes('touch-action: none'));
  assert.ok(css.includes('data-drawer-open="true"'));

  // All 6 tabs grouped into Create & Discover / Family & Time
  assert.ok(html.includes('Create &amp; Discover'));
  assert.ok(html.includes('Family &amp; Time'));
  for (const tab of ['journal', 'guide', 'gather', 'stories', 'capsules', 'invite']) {
    assert.ok(html.includes(`data-tab="${tab}"`), `missing tab ${tab}`);
  }

  // 3 Journal sub-views + shared feedback/audio strip
  for (const view of ['record', 'memories', 'evidence']) {
    assert.ok(html.includes(`data-jview-btn="${view}"`), `missing subview ${view}`);
  }

  // All 8 Sarvam triggers intact
  for (const id of ['record', 'dictate-btn', 'search-semantic', 'ev-translate', 'ev-speak', 'ev-prism', 'propose-art']) {
    assert.ok(html.includes(`id="${id}"`), `missing Sarvam trigger #${id}`);
  }
  assert.ok(appJs.includes('data-doc-sample'));
  assert.ok(appJs.includes('/api/stories/compare'));

  // Fixed pre-existing showEvidence bug + world.js touch API + drawer key guard
  assert.ok(!appJs.includes('showEvidence('), 'showEvidence ReferenceError must be fixed');
  assert.ok(worldJs.includes('setDirection(') && worldJs.includes('stepTo('));
  assert.ok(worldJs.includes('[data-drawer]'));
});

test('/family uses courtyard-first layout with 4-tab drawer, mobile D-pad, and preserves all Supabase controls', async () => {
  const html = await readFile(new URL('../public/family.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../public/family.css', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/family.js', import.meta.url), 'utf8');

  assert.ok(html.includes('data-drawer-open="false"'));
  assert.ok(html.includes('id="family-drawer"'));
  assert.ok(html.includes('id="fam-dpad"'));
  assert.ok(css.includes('touch-action: none'));
  for (const tab of ['memories', 'add', 'investigate', 'circle']) {
    assert.ok(html.includes(`data-ftab="${tab}"`), `missing family tab ${tab}`);
  }
  for (const id of ['family-map', 'nearby-memory', 'evidence-card', 'evidence-photo', 'evidence-source', 'create-memory', 'voice-transcribe', 'photo-file', 'compare-family', 'family-questions', 'pending-invites', 'family-members']) {
    assert.ok(html.includes(`id="${id}"`), `missing family id #${id}`);
  }
  assert.ok(js.includes('selectFamilyTab(\'memories\', true)'));
  assert.ok(js.includes('selectFamilyTab(\'investigate\', true)'));
});

test('/invite/:token includes shared heritage top bar and 3-step micro-progress strip', async () => {
  const html = await readFile(new URL('../public/invite.html', import.meta.url), 'utf8');
  const js = await readFile(new URL('../public/invite.js', import.meta.url), 'utf8');

  assert.ok(html.includes('class="invite-top"'));
  assert.ok(html.includes('id="invite-steps"'));
  assert.ok(html.includes('data-istep="1"') && html.includes('data-istep="2"') && html.includes('data-istep="3"'));
  assert.ok(html.includes('id="receipt-panel"') && html.includes('id="receipt-withdraw"'));
  assert.ok(js.includes('setInviteStep('));
});
