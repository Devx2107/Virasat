import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { familyQuestionQuery, readLibraryPages, readLibraryRowsById, readQuestionReplies, saveInvestigationComparison } from '../public/family-library.js';

const created_at = '2026-12-29T10:12:00.000+00:00';
const records = length => Array.from({ length }, (_, index) => ({
  id: String(length - index).padStart(3, '0'), created_at,
}));

function pageQuery(rows, calls) {
  let after = null;
  return {
    order(column, options) { calls.push(['order', column, options]); return this; },
    or(value) { calls.push(['or', value]); after = /,id\.lt\.([^)]+)/.exec(value)[1]; return this; },
    async limit(count) {
      calls.push(['limit', count]);
      return { data: rows.filter(row => !after || row.id < after).slice(0, count) };
    },
  };
}

test('library pages use a stable cursor and can reconcile previously opened pages', async () => {
  const rows = records(7), calls = [], query = () => pageQuery(rows, calls);
  const first = await readLibraryPages(query, { pageSize: 3 });
  assert.deepEqual(first, { rows: rows.slice(0, 3), next: rows[2], pages: 1 });
  const second = await readLibraryPages(query, { cursor: first.next, pageSize: 3 });
  assert.deepEqual(second, { rows: rows.slice(3, 6), next: rows[5], pages: 1 });
  assert.deepEqual(calls.slice(0, 3), [
    ['order', 'created_at', { ascending: false }], ['order', 'id', { ascending: false }], ['limit', 4],
  ]);
  rows.splice(1, 1);
  assert.deepEqual(await readLibraryPages(query, { depth: 2, pageSize: 3 }), { rows, next: null, pages: 2 });
});

test('metadata lookups read every ID in bounded batches without duplicates', async () => {
  const ids = records(58).map(row => row.id), batches = [];
  const makeQuery = () => ({ async in(column, group) {
    assert.equal(column, 'memory_id');
    batches.push(group.length);
    return { data: group.map(memory_id => ({ memory_id })) };
  } });
  assert.deepEqual((await readLibraryRowsById(makeQuery, 'memory_id', [...ids, ids[0]])).map(row => row.memory_id), ids);
  assert.deepEqual(batches, [24, 24, 10]);
});

test('saving an investigation comparison matches the exact stored source array', async () => {
  const first = '00000000-0000-4000-8000-000000000001';
  const second = '00000000-0000-4000-8000-000000000002';
  const investigation = { id: '00000000-0000-4000-8000-000000000003', memory_ids: [second, first] };
  const result = { comparison: 'Two perspectives', neutralQuestion: 'What happened next?' };
  let storedSources = `{${second},${first}}`;
  const client = createClient('https://example.supabase.co', 'fixture', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (url, request) => {
      const api = new URL(url);
      assert.equal(api.pathname, '/rest/v1/virasat_investigations');
      assert.equal(request.method, 'PATCH');
      assert.equal(api.searchParams.get('id'), `eq.${investigation.id}`);
      assert.equal(api.searchParams.get('memory_ids'), `eq.{${second},${first}}`);
      assert.deepEqual(JSON.parse(request.body), { comparison: result.comparison, neutral_question: result.neutralQuestion });
      return Response.json(api.searchParams.get('memory_ids') === `eq.${storedSources}` ? [{ id: investigation.id }] : []);
    } },
  });
  assert.deepEqual(await saveInvestigationComparison(client, investigation, result), { id: investigation.id });
  storedSources = `{${second},${first},00000000-0000-4000-8000-000000000004}`;
  assert.equal(await saveInvestigationComparison(client, investigation, result), null);
});

test('family questions bound embedded replies and older replies can be read by thread', async () => {
  const calls = [];
  const config = {
    select(fields) { calls.push(['select', fields]); return this; },
    eq(...args) { calls.push(['eq', ...args]); return this; },
    order(...args) { calls.push(['order', ...args]); return this; },
    limit(...args) { calls.push(['limit', ...args]); return this; },
  };
  familyQuestionQuery({ from(table) { assert.equal(table, 'virasat_family_questions'); return config; } }, 'family');
  assert.deepEqual(calls.at(-1), ['limit', 11, { referencedTable: 'replies' }]);
  assert.ok(calls.some(call => call[0] === 'eq' && call[1] === 'family_id' && call[2] === 'family'));

  const rows = records(24), question = { id: 'thread', replies: rows.slice(0, 11) };
  const client = { from(table) {
    assert.equal(table, 'virasat_family_question_replies');
    return Object.assign(pageQuery(rows, calls), {
      select() { return this; },
      eq(field, id) { assert.deepEqual([field, id], ['question_id', question.id]); return this; },
    });
  } };
  const initial = await readQuestionReplies(client, question);
  assert.deepEqual(initial, { rows: rows.slice(0, 10), next: rows[9], pages: 1 });
  assert.deepEqual(await readQuestionReplies(client, question, { cursor: initial.next }), {
    rows: rows.slice(10, 20), next: rows[19], pages: 1,
  });
  assert.deepEqual(await readQuestionReplies(client, question, { depth: 3 }), { rows, next: null, pages: 3 });
});
