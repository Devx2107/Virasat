import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Hosted server enforces health, security headers, origin lock, key lock and rate limits', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'virasat-hosting-'));
  const port = 18790 + Math.floor(Math.random() * 400);
  const child = spawn(process.execPath, ['server.mjs'], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      VIRASAT_DATA_DIR: dataDir,
      SARVAM_API_KEY: '', // No live external calls needed for rate-limit test
      ALLOW_RUNTIME_KEY_EDIT: 'false',
      ALLOWED_ORIGINS: 'https://virasat.example',
      RATE_LIMIT_PER_MIN: '5',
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
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('x-frame-options'), 'DENY');
    assert.equal(health.headers.get('referrer-policy'), 'no-referrer');
    const hJson = await health.json();
    assert.equal(hJson.ok, true);

    const status = await (await fetch(`${base}/api/status`)).json();
    assert.equal(status.canEditKey, false);

    // Runtime key edit locked
    const keyRes = await fetch(`${base}/api/key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://virasat.example' },
      body: JSON.stringify({ key: 'should-fail' }),
    });
    assert.equal(keyRes.status, 403);

    // Foreign origin rejected
    const badOrigin = await fetch(`${base}/api/key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ key: 'should-fail' }),
    });
    assert.equal(badOrigin.status, 404);

    // Per-IP rate limit trips with 429 + Retry-After on the 6th call
    const codes = [];
    for (let i = 0; i < 6; i++) {
      const r = await fetch(`${base}/api/check-sarvam`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://virasat.example' },
        body: '{}',
      });
      codes.push(r.status);
      if (i === 5) assert.equal(r.headers.get('retry-after'), '60');
    }
    assert.ok(codes.slice(0, 5).every(c => c === 200 || c === 409));
    assert.equal(codes[5], 429);
  } finally {
    child.kill();
    await new Promise(r => child.once('exit', r));
    try { rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }
});
