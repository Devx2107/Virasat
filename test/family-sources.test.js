import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFamilySources } from '../auth/family-sources.mjs';
const familyId = '00000000-0000-4000-8000-000000000001';
const memoryIds = ['00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003'];
const config = { authorization: 'Bearer valid', supabaseUrl: 'https://example.supabase.co', publishableKey: 'public', familyId, memoryIds };
test('historian reads source text using the verified caller token', async () => {
  let calls = 0;
  const fetchImpl = async (url, options) => {
    calls++;
    assert.equal(options.headers.Authorization, 'Bearer valid');
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'verified-user' });
    assert.equal(url.searchParams.get('family_id'), `eq.${familyId}`);
    return Response.json(memoryIds.map(id => ({ id, content: 'A memory' })));
  };
  assert.equal((await loadFamilySources({ ...config, fetchImpl })).length, 2);
  assert.equal(calls, 2);
});
test('historian rejects missing or inaccessible sources', async () => {
  const fetchImpl = async url => url.pathname === '/auth/v1/user' ? Response.json({ id: 'user' }) : Response.json([{ id: memoryIds[0], content: 'Visible' }]);
  await assert.rejects(loadFamilySources({ ...config, fetchImpl }), /unavailable/);
  await assert.rejects(loadFamilySources({ ...config, memoryIds: [memoryIds[0],memoryIds[0]], fetchImpl }), /distinct/);
  assert.equal(await loadFamilySources({ ...config, authorization: '', fetchImpl }), null);
});
