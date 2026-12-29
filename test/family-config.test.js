import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

async function withApp(env, inspect, script = 'server.mjs') {
  const dataDir = await mkdtemp(join(tmpdir(), 'virasat-family-config-'));
  const port = 20700 + Math.floor(Math.random() * 1000);
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1',
      VIRASAT_DATA_DIR: dataDir, SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const finished = once(child, 'exit');
  try {
    await once(child.stdout, 'data', { signal: AbortSignal.timeout(8000) });
    await inspect(`http://127.0.0.1:${port}`);
  } finally {
    child.kill();
    await finished;
    await rm(dataDir, { recursive: true, force: true });
  }
}

test('a local .env selects its Supabase project with process configuration taking precedence', async () => {
  const repo = fileURLToPath(new URL('../', import.meta.url));
  const data = join(repo, 'data');
  await mkdir(data, { recursive: true });
  const app = await mkdtemp(join(data, 'family-env-'));
  try {
    await Promise.all(['server.mjs', 'store.mjs', 'public', 'auth', 'package.json'].map(path =>
      cp(join(repo, path), join(app, path), { recursive: true })));
    const fileOrigin = 'https://dotenv-family.example';
    await writeFile(join(app, '.env'), `SUPABASE_URL="${fileOrigin}"\nSUPABASE_PUBLISHABLE_KEY="sb_publishable_dotenv"\nPORT=1\n`);
    const script = join(app, 'server.mjs');
    await withApp({ SUPABASE_URL: undefined, SUPABASE_PUBLISHABLE_KEY: undefined }, async base => {
      const config = await fetch(`${base}/api/family/config`);
      assert.equal(config.status, 200);
      assert.deepEqual(await config.json(), { supabaseUrl: fileOrigin, publishableKey: 'sb_publishable_dotenv' });
    }, script);
    await withApp({ SUPABASE_URL: 'https://process-family.example', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_process' }, async base => {
      const config = await fetch(`${base}/api/family/config`);
      assert.equal(config.status, 200);
      assert.deepEqual(await config.json(), { supabaseUrl: 'https://process-family.example', publishableKey: 'sb_publishable_process' });
    }, script);
  } finally {
    await rm(app, { recursive: true, force: true });
  }
});

test('the browser project configuration and server identity checks share the same Supabase override', async () => {
  const calls = [];
  const auth = createServer((request, response) => {
    calls.push({ path: request.url, apikey: request.headers.apikey, authorization: request.headers.authorization });
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ id: 'fixture-user', email: 'fixture@example.test' }));
  });
  auth.listen(0, '127.0.0.1');
  await once(auth, 'listening');
  const origin = `http://127.0.0.1:${auth.address().port}`;
  const publicKey = 'sb_publishable_fixture';
  try {
    await withApp({ SUPABASE_URL: origin, SUPABASE_PUBLISHABLE_KEY: publicKey }, async base => {
      const config = await fetch(`${base}/api/family/config`);
      assert.equal(config.status, 200);
      assert.equal(config.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await config.json(), { supabaseUrl: origin, publishableKey: publicKey });
      const identity = await fetch(`${base}/api/auth/user`, { headers: { Authorization: 'Bearer fixture-session' } });
      assert.equal(identity.status, 200);
      assert.deepEqual(await identity.json(), { user: { id: 'fixture-user', email: 'fixture@example.test' } });
      assert.deepEqual(calls, [{ path: '/auth/v1/user', apikey: publicKey, authorization: 'Bearer fixture-session' }]);
    });
  } finally {
    auth.close();
    await once(auth, 'close');
  }
});

test('a partial Supabase override does not fall back to the production project', async () => {
  await withApp({ SUPABASE_URL: 'https://other-family.example' }, async base => {
    const config = await fetch(`${base}/api/family/config`);
    assert.equal(config.status, 503);
    assert.deepEqual(await config.json(), { error: 'Family project configuration is unavailable.' });
  });
});

for (const publishableKey of [
  'sb_secret_test_fixture',
  `header.${Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')}.signature`,
]) {
  test(`a ${publishableKey.startsWith('sb_secret_') ? 'secret key' : 'legacy service-role JWT'} cannot be sent to the browser`, async () => {
    await withApp({ SUPABASE_URL: 'https://other-family.example', SUPABASE_PUBLISHABLE_KEY: publishableKey }, async base => {
      const config = await fetch(`${base}/api/family/config`);
      assert.equal(config.status, 503);
      assert.deepEqual(await config.json(), { error: 'Family project configuration is unavailable.' });
    });
  });
}
