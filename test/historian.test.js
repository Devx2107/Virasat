import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'virasat-historian-'));
process.env.VIRASAT_DATA_DIR = directory;
const { VirasatStore, evidenceFingerprint } = await import('../store.mjs');
test.after(() => rm(directory, {recursive:true, force:true}));

test('Investigation uses live accessible memory sources and survives reload', async () => {
  const store = new VirasatStore(); await store.init();
  const first = await store.addMemory({ownerId:'dadi',audience:'family',transcript:'The tree was beside the courtyard.',objects:[]});
  const second = await store.addMemory({ownerId:'papa',audience:'family',transcript:'We played there every summer.',objects:[]});
  const id = await store.createInvestigation('ananya','Our courtyard',[first.id,second.id]);
  let story = store.snapshotFor('ananya').stories.find(s=>s.id===id);
  assert.deepEqual(story.accounts.map(a=>a.quote),[first.transcript,second.transcript]);
  await store.saveInvestigationFinding(id,'ananya',evidenceFingerprint(story.accounts),'Both remember the courtyard.','What did you play?');
  await store.voteStoryTheory(id,'ananya','endorse');
  const reloaded = new VirasatStore(); await reloaded.init();
  story = reloaded.snapshotFor('ananya').stories.find(s=>s.id===id);
  assert.equal(story.myVote,'endorse');
  assert.equal(story.proposedLink,'Both remember the courtyard.');
  assert.equal(reloaded.snapshotFor('guest').stories.some(s=>s.id===id),false);
  await reloaded.withdrawMemory(first.id,'dadi');
  assert.equal(reloaded.snapshotFor('ananya').stories.some(s=>s.id===id),false);
  await assert.rejects(reloaded.saveInvestigationFinding(id,'ananya',evidenceFingerprint(story.accounts),'stale','Question?'),/changed/);
});

test('Investigation cannot include inaccessible, duplicate, or missing memories', async () => {
  const store = new VirasatStore(); await store.init();
  const privateMemory = await store.addMemory({ownerId:'dadi',audience:'private',transcript:'Private recollection',objects:[]});
  const shared = await store.addMemory({ownerId:'papa',audience:'family',transcript:'Shared recollection',objects:[]});
  await assert.rejects(store.createInvestigation('ananya','Story',[privateMemory.id,shared.id]),/unavailable/);
  await assert.rejects(store.createInvestigation('ananya','Story',[shared.id,shared.id]),/two and six/);
});

test('Invitation replies join their investigation and respect their chosen audience', async () => {
  const store = new VirasatStore(); await store.init();
  const first = await store.addMemory({ownerId:'dadi',audience:'family',transcript:'A tree stood in the courtyard.',objects:[]});
  const second = await store.addMemory({ownerId:'papa',audience:'family',transcript:'We played near the tree.',objects:[]});
  const id = await store.createInvestigation('ananya','The tree',[first.id,second.id]);
  let story = store.snapshotFor('ananya').stories.find(s=>s.id===id);
  await store.saveInvestigationFinding(id,'ananya',evidenceFingerprint(story.accounts),'They recall a tree.','What kind of tree?');
  const invitation = await store.createInvitation({ownerId:'ananya',question:'What kind of tree?',storyId:id});
  await store.addInvitationReply(invitation.token,{speakerName:'Mausi',text:'It was a neem tree.',audience:'private'});
  story = store.snapshotFor('ananya').stories.find(s=>s.id===id);
  assert.equal(story.accounts.at(-1).quote,'It was a neem tree.');
  assert.equal(story.accounts.at(-1).ownerName,'Mausi');
  assert.equal(story.proposedLink,'');
  const papaStory = store.snapshotFor('papa').stories.find(s=>s.id===id);
  assert.equal(papaStory.accounts.length,2);
  assert.equal(papaStory.proposedLink,'They recall a tree.');
  await assert.rejects(store.createInvitation({ownerId:'guest',question:'?',storyId:id}),/not found/);
});
