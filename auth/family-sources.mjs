import { verifyIdentity } from './identity.mjs';

// Fetch source text under the caller's token; never accept quoted source text from the browser.
export async function loadFamilySources({ authorization, supabaseUrl, publishableKey, familyId, memoryIds, fetchImpl = fetch }) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(familyId || '') || !Array.isArray(memoryIds) || memoryIds.length < 2 || memoryIds.length > 6 || new Set(memoryIds).size !== memoryIds.length || !memoryIds.every(id => uuid.test(id))) throw new Error('Select two to six distinct memories from one family.');
  const identity = await verifyIdentity({ authorization, supabaseUrl, publishableKey, fetchImpl });
  if (!identity) return null;
  const url = new URL('/rest/v1/virasat_family_memories', supabaseUrl);
  url.searchParams.set('select', 'id,content');
  url.searchParams.set('family_id', `eq.${familyId}`);
  url.searchParams.set('id', `in.(${memoryIds.join(',')})`);
  const response = await fetchImpl(url, { headers: { apikey: publishableKey, Authorization: authorization }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Could not load family memories.');
  const sources = await response.json();
  if (!Array.isArray(sources) || sources.length !== memoryIds.length || new Set(sources.map(s => s.id)).size !== memoryIds.length || sources.some(s => !memoryIds.includes(s.id) || typeof s.content !== 'string')) throw new Error('Some selected memories are unavailable. Refresh and try again.');
  return sources;
}
