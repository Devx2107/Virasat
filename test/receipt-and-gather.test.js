import test from 'node:test';
import assert from 'node:assert/strict';
import { VirasatStore, defaultSeed } from '../store.mjs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function tempStore() {
  const dir = await mkdtemp(join(tmpdir(), 'virasat-rg-'));
  const store = new VirasatStore();
  store.file = join(dir, 'store.json');
  store.data = defaultSeed();
  return store;
}

test('guest reply generates private receipt token, hides it from family snapshots, and allows self-withdrawal', async () => {
  const store = await tempStore();
  const inv = store.data.invitations[0];
  const reply = await store.addInvitationReply(inv.token, {
    speakerName: 'Mausi',
    text: 'The blue cloth came from a corner shop near Anarkali.',
    audience: 'family',
    audioId: 'aud-guest-test',
  });
  assert.ok(reply.receiptToken && reply.receiptToken.length >= 16);

  // Family snapshot must never leak receiptToken
  const snap = store.snapshotFor('ananya');
  const shown = snap.invitations.find(i => i.id === inv.id).replies.find(r => r.id === reply.id);
  assert.ok(shown);
  assert.equal(shown.receiptToken, undefined);
  assert.equal(store.canReadAudio('aud-guest-test', 'ananya'), true);

  // Wrong receipt fails safely
  assert.equal(store.getReplyByReceipt(inv.token, reply.id, 'wrong-receipt-00000000'), null);
  assert.equal(await store.withdrawReplyByReceipt(inv.token, reply.id, 'wrong-receipt-00000000'), null);

  // Valid receipt reads and withdraws reply & revokes audio access
  const info = store.getReplyByReceipt(inv.token, reply.id, reply.receiptToken);
  assert.equal(info.withdrawn, false);
  const done = await store.withdrawReplyByReceipt(inv.token, reply.id, reply.receiptToken);
  assert.equal(done.withdrawn, true);

  const after = store.snapshotFor('ananya');
  assert.equal(after.invitations.find(i => i.id === inv.id).replies.some(r => r.id === reply.id), false);
  assert.equal(store.canReadAudio('aud-guest-test', 'ananya'), false);
});

test('groupSafeMemories intersects accessibility across all participants so guests never leak family/private content', async () => {
  const store = await tempStore();
  // seed-dadi-private has audience ['dadi', 'ananya'], so both see it, while papa and guest do NOT.
  const dadiAndAnanya = store.groupSafeMemories(['ananya', 'dadi']);
  assert.ok(dadiAndAnanya.some(m => m.id === 'seed-dadi-private'), 'both listed recipients see shared private note');
  assert.ok(dadiAndAnanya.some(m => m.id === 'seed-lahore-cloth'), 'members see family memory');

  const withPapa = store.groupSafeMemories(['ananya', 'dadi', 'papa']);
  assert.ok(!withPapa.some(m => m.id === 'seed-dadi-private'), 'private note excluded when papa joins');
  assert.ok(withPapa.some(m => m.id === 'seed-lahore-cloth'), 'family memory stays available to all family members');

  const withGuest = store.groupSafeMemories(['ananya', 'dadi', 'guest']);
  assert.equal(withGuest.length, 0, 'family-only & private memories excluded when guest is present');
});

test('family invitation revocation migration defines owner/creator checks and prefix-only listing', async () => {
  const sql = await readFile(new URL('../supabase/migrations/202612270007_family_invite_revocation.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes('revoked_at is null'));
  assert.ok(sql.includes('left(i.token_hash, 12)'));
  assert.ok(sql.includes('virasat_list_family_invitations'));
  assert.ok(sql.includes('virasat_revoke_family_invitation'));
  assert.ok(sql.includes('from public, anon'));
});
