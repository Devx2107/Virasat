import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Document AI route validates mime type and seeds Wedding 1978 disputed-date story', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'virasat-docs-'));
  const port = 19200 + Math.floor(Math.random() * 400);
  const child = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', VIRASAT_DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Server start timed out')), 8000);
      child.stdout.once('data', () => { clearTimeout(t); resolve(); });
    });
    const base = `http://127.0.0.1:${port}`;
    const badMime = await fetch(`${base}/api/documents/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileBase64: 'YWJj', mimeType: 'text/plain', fileName: 'note.txt' }),
    });
    assert.ok([400, 409].includes(badMime.status));

    const world = await (await fetch(`${base}/api/world?as=ananya`)).json();
    const wedding = world.stories.find(s => s.id === 'story-wedding-1978');
    assert.ok(wedding, 'Expected seeded Wedding 1978 story');
    assert.equal(wedding.accounts.length, 3);
    assert.ok(wedding.accounts.some(a => a.dateLabel.startsWith('Planned:')));
  } finally {
    child.kill();
    await new Promise(r => child.once('exit', r));
    try { rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }
});
