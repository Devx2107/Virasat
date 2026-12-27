import { createWorld } from './world.js';
import { familyMarkers } from './family-world.js';
import { createFamilyLive } from './family-live.js';

const projectUrl = 'https://wxvoqcnmgycwrutpkars.supabase.co';
const publicKey = 'sb_publishable_GNmsDwzMslY3plDYptcjcA_FVrU0PU9';
const client = window.supabase.createClient(projectUrl, publicKey);
const $ = id => document.getElementById(id);
let user = null;
let memoryVersion = 0;
let investigationVersion = 0;
const pendingDiscoveries = new Set();
let accessibleMemories = [];
let currentComparison = null;
let audioDraft = null, audioUrl = '', recorder = null, recorderStream = null, recordTimer = null, recordingGeneration = 0;
function clearRecording() {
  recordingGeneration++;
  clearTimeout(recordTimer);
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  recorderStream?.getTracks().forEach(track => track.stop());
  recorder = null; recorderStream = null; audioDraft = null;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = ''; $('voice-preview').removeAttribute('src'); $('voice-preview').hidden = true;
  $('voice-discard').hidden = true; $('voice-transcribe').hidden = true; $('voice-record').textContent = 'Record audio';
}
const worldState = { mode: 'explore', scene: 'courtyard', era: 'twilight', viewerColor: '#607e72', draft: [], saved: [], peers: [], destinations: [], selected: null, suggestion: null };
let discoveryRefresh = 0;
let memoryUpdateTimer = null, memoryUpdatePending = false;
const live = createFamilyLive({
  client,
  onPeers: peers => { worldState.peers = peers; },
  onStatus: message => { $('live-status').textContent = message; },
  onDiscovery: () => refreshDiscoveries().catch(() => { $('live-status').textContent = 'Could not update discoveries; refresh to retry.'; }),
  onMemoryChange: () => scheduleMemoryUpdate(),
  onRevoked: () => {
    clearMemories(); $('family-content').hidden = true;
    status('Your access to this family was removed.');
    refreshFamilies().catch(() => status('Your family access changed. Refresh to continue.'));
  },
});
function scheduleMemoryUpdate() {
  memoryUpdatePending = true;
  clearTimeout(memoryUpdateTimer);
  memoryUpdateTimer = setTimeout(async () => {
    if (!user || !$('families').value) return;
    if ($('memories').querySelector('article form')) {
      $('live-status').textContent = 'Family updates are waiting until you finish editing.';
      return;
    }
    memoryUpdatePending = false;
    try { await refreshMemories(true); } catch { $('live-status').textContent = 'Could not refresh memories; try again.'; }
  }, 300);
}
$('memories').addEventListener('click', () => {
  if (memoryUpdatePending) setTimeout(() => { if (!$('memories').querySelector('article form')) scheduleMemoryUpdate(); }, 0);
});
async function refreshDiscoveries() {
  const request = ++discoveryRefresh, version = memoryVersion;
  const ids = accessibleMemories.slice(0, 6).map(memory => memory.id);
  if (!ids.length) return;
  const rows = checked(await client.from('virasat_family_discoveries').select('memory_id').in('memory_id', ids));
  if (version !== memoryVersion || request !== discoveryRefresh) return;
  const found = new Set(rows.map(row => row.memory_id));
  worldState.saved = familyMarkers(accessibleMemories, found);
}
async function connectLive() {
  const familyId = $('families').value, userId = user?.id;
  live.stop();
  if (!familyId || !userId) return;
  const session = checked(await client.auth.getSession()).session;
  if (!session || user?.id !== userId || $('families').value !== familyId) return;
  await live.start(familyId, session.access_token, userId);
}
function clearMemories() {
  memoryVersion++;
  accessibleMemories = [];
  worldState.saved = [];
  $('memories').replaceChildren();
  $('discovered').textContent = '';
  $('family-comparison').textContent = '';
  currentComparison = null;
}
createWorld($('family-map'), () => ({ ...worldState, mode: $('family-content').hidden ? 'refine' : 'explore' }), async id => {
  const marker = worldState.saved.find(item => item.id === id);
  const memory = accessibleMemories.find(item => item.id === id);
  if (!marker || !memory || !user || pendingDiscoveries.has(id)) return;
  pendingDiscoveries.add(id);
  const version = memoryVersion, userId = user.id;
  try {
    const result = await client.from('virasat_family_discoveries').insert({ memory_id: id, discovered_by: userId });
    if (result.error && result.error.code !== '23505') throw result.error;
    const saved = checked(await client.from('virasat_family_discoveries').select('memory_id').eq('memory_id', id).maybeSingle());
    if (version !== memoryVersion || user?.id !== userId || !saved) return;
    marker.revealed = true;
    $('discovered').textContent = memory.content;
  } catch (error) { if (version === memoryVersion) status(error.message || 'Could not save this discovery.'); }
  finally { pendingDiscoveries.delete(id); }
}, () => {}, position => live.move(position), () => {}, () => !$('family-content').hidden);
const status = message => { $('status').textContent = message; };
const run = fn => async event => { event?.preventDefault(); try { await fn(); } catch (error) { status(error.message || 'Something went wrong.'); } };
const checked = ({ data, error }) => { if (error) throw error; return data; };

async function showSession(session) {
  live.stop();
  investigationVersion++;
  $('investigations').replaceChildren();
  $('shared-investigations').replaceChildren();
  const nextUserId = session?.user?.id || null;
  if (user?.id !== nextUserId) {
    clearRecording();
    $('memory').value = '';
    $('investigation-title').value = '';
  }
  clearMemories();
  user = session?.user || null;
  $('auth').hidden = !!user; $('space').hidden = !user;
  $('account').textContent = user ? `Signed in as ${user.email} · Member ID: ${user.id}` : '';
  $('invite-result').textContent = ''; $('password').value = '';
  if (user) await refreshFamilies();
  else { $('families').replaceChildren(); $('family-content').hidden = true; }
}
async function refreshFamilies(selected) {
  live.stop();
  clearMemories();
  const currentUser = user?.id;
  const families = checked(await client.from('virasat_families').select('id,name').order('created_at'));
  if (!user || user.id !== currentUser) return;
  $('families').replaceChildren(...families.map(f => new Option(f.name, f.id)));
  if (selected) $('families').value = selected;
  $('family-content').hidden = !$('families').value;
  if ($('families').value) { await refreshMemories(); await refreshInvestigations(); await refreshMembers(); await refreshPendingInvites(); await connectLive(); }
}
async function refreshPendingInvites() {
  const wrap = $('pending-invites-wrap'), list = $('pending-invites');
  const familyId = $('families').value, currentUser = user?.id;
  if (!wrap || !list || !familyId) return;
  try {
    const { data, error } = await client.rpc('virasat_list_family_invitations', { target_family: familyId });
    if (error) { wrap.hidden = true; return; }
    if (familyId !== $('families').value || currentUser !== user?.id) return;
    const rows = data || [];
    wrap.hidden = !rows.length;
    list.replaceChildren(...rows.map(inv => {
      const p = document.createElement('p');
      p.append(document.createTextNode(`Code hash ${inv.invite_prefix}… · expires ${new Date(inv.expires_at).toLocaleDateString()} `));
      if (inv.can_revoke) {
        const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Revoke';
        btn.onclick = run(async () => {
          if (!confirm(`Revoke invitation ${inv.invite_prefix}…? Anyone holding that code will no longer be able to join.`)) return;
          checked(await client.rpc('virasat_revoke_family_invitation', { target_family: familyId, target_prefix: inv.invite_prefix }));
          await refreshPendingInvites(); status('Invitation code revoked.');
        });
        p.append(btn);
      }
      return p;
    }));
  } catch { wrap.hidden = true; }
}
async function refreshMembers() {
  const familyId = $('families').value, currentUser = user?.id;
  const members = checked(await client.rpc('virasat_list_family_members', { target_family: familyId }));
  if (familyId !== $('families').value || currentUser !== user?.id) return;
  $('family-members').replaceChildren(...members.map(member => {
    const row = document.createElement('p');
    row.append(document.createTextNode(`Member ID: ${member.user_id}${member.is_owner ? ' (owner)' : ''} `));
    if (!member.is_owner) {
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove access';
      remove.onclick = run(async () => {
        if (!confirm(`Remove member ${member.user_id} from this family? They will lose access to its memories and live world.`)) return;
        checked(await client.rpc('virasat_remove_family_member', { target_family: familyId, target_user: member.user_id }));
        await refreshMembers(); status('Family member access removed.');
      });
      row.append(remove);
    }
    return row;
  }));
  $('member-controls').hidden = !members.length;
}
async function refreshMemories(preserveSelection = false) {
  const selected = preserveSelection ? new Set([...document.querySelectorAll('.investigation-source:checked')].map(input => input.value)) : new Set();
  clearMemories();
  const requestVersion = memoryVersion, familyId = $('families').value, currentUser = user?.id;
  const rows = checked(await client.from('virasat_family_memories').select('id,author_id,content,audience,created_at').eq('family_id', familyId).order('created_at', { ascending: false }));
  if (memoryVersion !== requestVersion || !user || user.id !== currentUser || $('families').value !== familyId) return;
  const ids = rows.slice(0, 6).map(row => row.id);
  const discoveries = ids.length ? checked(await client.from('virasat_family_discoveries').select('memory_id').in('memory_id', ids)) : [];
  if (memoryVersion !== requestVersion || !user || user.id !== currentUser || $('families').value !== familyId) return;
  accessibleMemories = rows;
  worldState.saved = familyMarkers(rows, new Set(discoveries.map(item => item.memory_id)));
  $('memories').replaceChildren(...rows.map(row => {
    const article = document.createElement('article'); article.className = 'memory';
    const pickLabel = document.createElement('label');
    const pick = document.createElement('input'); pick.type = 'checkbox'; pick.className = 'investigation-source'; pick.value = row.id;
    pick.checked = selected.has(row.id);
    pickLabel.append(pick, document.createTextNode(' Include in comparison')); article.append(pickLabel);
    const text = document.createElement('div'); text.textContent = row.content;
    const meta = document.createElement('small'); meta.textContent = `${row.author_id === user.id ? 'Your memory' : 'Family member'} · ${row.audience} · ${new Date(row.created_at).toLocaleDateString()}`;
    article.append(text, meta);
    const listen = document.createElement('button'); listen.type = 'button'; listen.textContent = 'Play recording';
    listen.onclick = run(async () => {
      const version = memoryVersion;
      const recording = checked(await client.from('virasat_voice_recordings').select('audio_base64,mime_type').eq('memory_id', row.id).maybeSingle());
      if (version !== memoryVersion) return;
      if (!recording) { status('No recording is attached to this memory.'); return; }
      let player = article.querySelector('audio');
      if (!player) { player = document.createElement('audio'); player.controls = true; article.append(player); }
      player.src = `data:${recording.mime_type};base64,${recording.audio_base64}`;
      await player.play();
    });
    article.append(listen);
    if (row.author_id === user.id) {
      const edit = document.createElement('button');
      edit.type = 'button'; edit.textContent = 'Edit my memory';
      edit.onclick = () => {
        if (article.querySelector('form')) return;
        const form = document.createElement('form');
        const label = document.createElement('label'); label.textContent = 'Edit memory';
        const field = document.createElement('textarea'); field.value = row.content; field.required = true; field.maxLength = 10000;
        label.append(field);
        const save = document.createElement('button'); save.type = 'submit'; save.textContent = 'Save changes';
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel'; cancel.onclick = () => form.remove();
        form.append(label, save, cancel);
        form.onsubmit = run(async () => {
          const content = field.value.trim();
          if (!content) throw new Error('A memory cannot be empty.');
          // Refuse to overwrite a memory edited since this copy was loaded.
          const result = await client.from('virasat_family_memories').update({ content }).eq('id', row.id).eq('content', row.content).select('id').maybeSingle();
          const updated = checked(result);
          if (!updated) throw new Error('This memory changed or is no longer available. Refresh before editing.');
          await refreshMemories(); status('Memory updated.');
        });
        article.append(form); field.focus();
      };
      const visibility = document.createElement('button');
      visibility.textContent = row.audience === 'private' ? 'Share with family' : 'Make private';
      visibility.onclick = run(async () => {
        const audience = row.audience === 'private' ? 'family' : 'private';
        if (audience === 'family' && !confirm('Share this memory with all members of this family?')) return;
        checked(await client.from('virasat_family_memories').update({ audience }).eq('id', row.id).select('id').single());
        await refreshMemories();
        status(audience === 'family' ? 'Memory shared with your family.' : 'Memory made private.');
      });
      const del = document.createElement('button'); del.textContent = 'Delete my memory'; del.onclick = run(async () => { if (!confirm('Permanently delete this memory?')) return; checked(await client.from('virasat_family_memories').delete().eq('id', row.id)); await refreshMemories(); });
      article.append(edit, visibility, del);
    }
    return article;
  }));
}
$('auth-form').onsubmit = run(async () => { const data = checked(await client.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value })); await showSession(data.session); status('Signed in.'); });
$('signup').onclick = run(async () => { if (!$('auth-form').reportValidity()) return; const data = checked(await client.auth.signUp({ email: $('email').value.trim(), password: $('password').value })); $('password').value = ''; if (data.session) { await showSession(data.session); status('Account created.'); } else status('Check your email to confirm your account, then return here to sign in.'); });
$('signout').onclick = run(async () => { checked(await client.auth.signOut()); await showSession(null); status('Signed out.'); });
$('create-family').onsubmit = run(async () => { const id = checked(await client.rpc('virasat_create_family', { family_name: $('family-name').value })); $('family-name').value = ''; await refreshFamilies(id); status('Family created.'); });
$('join-family').onsubmit = run(async () => { const id = checked(await client.rpc('virasat_accept_invitation', { invite_token: $('invite-code').value.trim() })); $('invite-code').value = ''; await refreshFamilies(id); status('You joined the family.'); });
$('families').onchange = run(async () => { live.stop(); clearRecording(); $('memory').value = ''; $('investigation-title').value = ''; $('invite-result').textContent = ''; await refreshMemories(); await refreshInvestigations(); await refreshMembers(); await connectLive(); });
$('refresh-memories').onclick = run(async () => { await refreshMemories(); status('Family memories refreshed.'); });
$('compare-family').onclick = run(async () => {
  const memoryIds = [...document.querySelectorAll('.investigation-source:checked')].map(input => input.value);
  if (memoryIds.length < 2 || memoryIds.length > 6) throw new Error('Select two to six memories to compare.');
  const familyId = $('families').value, version = memoryVersion;
  const session = checked(await client.auth.getSession()).session;
  if (!session) throw new Error('Sign in again to compare memories.');
  $('family-comparison').textContent = 'Comparing perspectives…';
  const response = await fetch('/api/family/historian', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ familyId, memoryIds }) });
  const data = await response.json();
  if (version !== memoryVersion || $('families').value !== familyId) return;
  if (!response.ok) throw new Error(data.error || 'Comparison failed.');
  currentComparison = { familyId, version, memoryIds: [...memoryIds].sort(), comparison: data.comparison, neutralQuestion: data.neutralQuestion };
  $('family-comparison').textContent = `${data.comparison}\n\nQuestion to explore: ${data.neutralQuestion}`;
});
async function refreshInvestigations() {
  const requestVersion = ++investigationVersion;
  $('investigations').replaceChildren();
  $('shared-investigations').replaceChildren();
  const familyId = $('families').value, currentUser = user?.id;
  const [ownResult, sharedResult] = await Promise.all([
    client.from('virasat_investigations').select('id,title,memory_ids,comparison,neutral_question').eq('family_id', familyId).order('created_at', { ascending: false }),
    client.from('virasat_shared_investigations').select('investigation_id,owner_id,title,memory_ids').eq('family_id', familyId).order('created_at', { ascending: false }),
  ]);
  const rows = checked(ownResult), shared = checked(sharedResult);
  if (requestVersion !== investigationVersion || !user || user.id !== currentUser || $('families').value !== familyId) return;
  for (const investigation of rows) {
    const item = document.createElement('div');
    const title = document.createElement('span'); title.textContent = investigation.title + ' ';
    const open = document.createElement('button'); open.type = 'button'; open.textContent = 'Select sources';
    open.onclick = () => { for (const input of document.querySelectorAll('.investigation-source')) input.checked = investigation.memory_ids.includes(input.value); status('Sources selected. Compare them when ready.'); };
    const saveResult = document.createElement('button'); saveResult.type = 'button'; saveResult.textContent = 'Save current AI result';
    saveResult.onclick = run(async () => {
      const result = currentComparison;
      if (!result || result.familyId !== familyId || result.version !== memoryVersion || JSON.stringify(result.memoryIds) !== JSON.stringify([...investigation.memory_ids].sort())) throw new Error('Compare this investigation’s sources first.');
      checked(await client.from('virasat_investigations').update({ comparison: result.comparison, neutral_question: result.neutralQuestion }).eq('id', investigation.id).select('id').single());
      await refreshInvestigations(); status('AI result saved to this investigation.');
    });
    const resultText = document.createElement('p');
    if (investigation.comparison) resultText.textContent = `${investigation.comparison}\n\nQuestion to explore: ${investigation.neutral_question || ''}`;
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Delete investigation';
    remove.onclick = run(async () => { if (!confirm('Delete this saved investigation?')) return; checked(await client.from('virasat_investigations').delete().eq('id', investigation.id)); await refreshInvestigations(); });
    const share = document.createElement('button'); share.type = 'button'; share.textContent = 'Share sources with family';
    share.onclick = run(async () => {
      if (!confirm('Share this investigation title and source selection with your family? Every source must already be shared with the family. The AI result is not shared.')) return;
      checked(await client.from('virasat_shared_investigations').insert({ investigation_id: investigation.id, owner_id: user.id, family_id: familyId, title: investigation.title, memory_ids: investigation.memory_ids }));
      await refreshInvestigations(); status('Investigation sources shared with your family.');
    });
    item.append(title, open, saveResult, share, remove, resultText); $('investigations').append(item);
  }
  for (const investigation of shared) {
    const item = document.createElement('div');
    const title = document.createElement('span'); title.textContent = investigation.title + ' ';
    const open = document.createElement('button'); open.type = 'button'; open.textContent = 'Select shared sources';
    open.onclick = () => { for (const input of document.querySelectorAll('.investigation-source')) input.checked = investigation.memory_ids.includes(input.value); status('Shared sources selected. Compare them when ready.'); };
    item.append(title, open);
    if (investigation.owner_id === user.id) {
      const unshare = document.createElement('button'); unshare.type = 'button'; unshare.textContent = 'Stop sharing';
      unshare.onclick = run(async () => { checked(await client.from('virasat_shared_investigations').delete().eq('investigation_id', investigation.investigation_id)); await refreshInvestigations(); status('Investigation no longer shared.'); });
      item.append(unshare);
    }
    $('shared-investigations').append(item);
  }
}
$('save-investigation').onclick = run(async () => {
  const memoryIds = [...document.querySelectorAll('.investigation-source:checked')].map(input => input.value);
  const title = $('investigation-title').value.trim();
  if (!title || memoryIds.length < 2 || memoryIds.length > 6) throw new Error('Enter a title and select two to six memories.');
  checked(await client.from('virasat_investigations').insert({ family_id: $('families').value, owner_id: user.id, title, memory_ids: memoryIds }));
  $('investigation-title').value = ''; await refreshInvestigations(); status('Investigation sources saved to your account.');
});
$('invite').onclick = run(async () => { const token = checked(await client.rpc('virasat_create_invitation', { target_family: $('families').value })); $('invite-result').textContent = `Share privately: ${token} (one use, expires in seven days). Anyone with this code who signs in can join this family.`; await refreshPendingInvites(); });
$('voice-record').onclick = run(async () => {
  if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
  clearRecording();
  const generation = recordingGeneration;
  const mime = ['audio/webm','audio/ogg','audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
  if (!mime) throw new Error('This browser cannot record a supported audio format.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  if (generation !== recordingGeneration || !user) { stream.getTracks().forEach(t => t.stop()); return; }
  recorderStream = stream; recorder = new MediaRecorder(stream, { mimeType: mime });
  const chunks = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  recorder.onstop = () => {
    stream.getTracks().forEach(t => t.stop()); clearTimeout(recordTimer);
    if (generation !== recordingGeneration) return;
    audioDraft = new Blob(chunks, { type: mime }); recorder = null; recorderStream = null;
    $('voice-record').textContent = 'Record again';
    if (!audioDraft.size || audioDraft.size > 4000000) { audioDraft = null; status('Recording is empty or larger than 4 MB.'); return; }
    audioUrl = URL.createObjectURL(audioDraft); $('voice-preview').src = audioUrl; $('voice-preview').hidden = false; $('voice-discard').hidden = false; $('voice-transcribe').hidden = false;
    status('Recording ready. Add a transcript, choose its audience, and save.');
  };
  recorder.start(); $('voice-record').textContent = 'Stop recording';
  recordTimer = setTimeout(() => { if (recorder?.state === 'recording') recorder.stop(); }, 29500);
});
$('voice-discard').onclick = clearRecording;
$('voice-transcribe').onclick = run(async () => {
  const draft = audioDraft, generation = recordingGeneration;
  if (!draft) throw new Error('Record audio first.');
  if ($('memory').value.trim() && !confirm('Replace the current transcript with Sarvam’s transcription?')) return;
  const session = checked(await client.auth.getSession()).session;
  if (!session) throw new Error('Sign in again to transcribe.');
  const audioBase64 = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onerror = () => reject(new Error('Could not read the recording.')); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.readAsDataURL(draft); });
  status('Sending recording to Sarvam for transcription…');
  const response = await fetch('/api/family/transcribe', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ audioBase64, mimeType: draft.type }) });
  const data = await response.json();
  if (generation !== recordingGeneration || draft !== audioDraft) return;
  if (!response.ok) throw new Error(data.error || 'Transcription failed.');
  $('memory').value = data.transcript; status(data.transcript ? 'Review and correct the transcript before saving.' : 'No speech detected; you can enter the transcript yourself.');
});
$('create-memory').onsubmit = run(async () => {
  if (recorder) throw new Error('Stop recording before saving.');
  const familyId = $('families').value, authorId = user.id, draft = audioDraft;
  const memory = checked(await client.from('virasat_family_memories').insert({ family_id: familyId, author_id: authorId, content: $('memory').value, audience: $('audience').value }).select('id').single());
  if (draft) {
    try {
      const base64 = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onerror = () => reject(new Error('Could not read the recording.')); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.readAsDataURL(draft); });
      checked(await client.from('virasat_voice_recordings').insert({ memory_id: memory.id, audio_base64: base64, mime_type: draft.type }));
    } catch (error) { status(`Text saved, but audio did not: ${error.message}. Please try a new recording.`); await refreshMemories(); return; }
  }
  $('memory').value = ''; clearRecording(); await refreshMemories(); status('Memory saved.');
});
client.auth.getSession().then(({ data, error }) => { if (error) throw error; return showSession(data.session); }).catch(error => status(error.message));
client.auth.onAuthStateChange((_event, session) => { setTimeout(() => showSession(session).catch(error => status(error.message)), 0); });

