import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyIdentity } from '../auth/identity.mjs';

const config = { supabaseUrl: 'https://example.supabase.co', publishableKey: 'public-key' };

test('Identity comes from Supabase Auth, not from an unverified token', async () => {
  let called = false;
  const identity = await verifyIdentity({ ...config, authorization: 'Bearer untrusted-token', fetchImpl: async (url, options) => {
    called = true;
    assert.equal(url.href, 'https://example.supabase.co/auth/v1/user');
    assert.equal(options.headers.Authorization, 'Bearer untrusted-token');
    return new Response(JSON.stringify({ id: 'verified-user', email: 'user@example.test' }), { status: 200 });
  } });
  assert.equal(called, true);
  assert.equal(identity.id, 'verified-user');
});

test('Invalid, missing and unverified tokens never resolve to a user', async () => {
  const denied = async () => new Response('', { status: 401 });
  assert.equal(await verifyIdentity({ ...config, authorization: 'Bearer invalid', fetchImpl: denied }), null);
  assert.equal(await verifyIdentity({ ...config, authorization: 'Basic x', fetchImpl: () => { throw new Error('unexpected request'); } }), null);
  await assert.rejects(verifyIdentity({ ...config, authorization: 'Bearer x', fetchImpl: async () => new Response('', { status: 503 }) }), /unavailable/);
});
