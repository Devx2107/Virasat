import { createWorld } from './world.js';
import { familyMarkers } from './family-world.js';

const projectUrl = 'https://wxvoqcnmgycwrutpkars.supabase.co';
const publicKey = 'sb_publishable_GNmsDwzMslY3plDYptcjcA_FVrU0PU9';
const client = window.supabase.createClient(projectUrl, publicKey);
const $ = id => document.getElementById(id);
let user = null;
let memoryVersion = 0;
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
function clearMemories() {
  memoryVersion++;
  accessibleMemories = [];
  worldState.saved = [];
  $('memories').replaceChildren();
  $('discovered').textContent = '';
  $('family-comparison').textContent = '';
  currentComparison = null;
}
createWorld($('family-map'), () => ({ ...worldState, mode: $('family-content').hidden ? 'refine' : 'explore' }), id => {
  const marker = worldState.saved.find(item => item.id === id);
  const memory = accessibleMemories.find(item => item.id === id);
  if (!marker || !memory) return;
  marker.revealed = true;
  $('discovered').textContent = memory.content;
}, () => {}, () => {}, () => {}, () => !$('family-content').hidden);
const status = message => { $('status').textContent = message; };
const run = fn => async event => { event?.preventDefault(); try { await fn(); } catch (error) { status(error.message || 'Something went wrong.'); } };
const checked = ({ data, error }) => { if (error) throw error; return data; };

async function showSession(session) {
  clearRecording();
  clearMemories();
  user = session?.user || null;
  $('auth').hidden = !!user; $('space').hidden = !user;
  $('account').textContent = user ? `Signed in as ${user.email}` : '';
  $('invite-result').textContent = ''; $('password').value = '';
  if (user) await refreshFamilies();
  else { $('families').replaceChildren(); $('family-content').hidden = true; }
}
async function refreshFamilies(selected) {
  clearMemories();
  const currentUser = user?.id;
  const families = checked(await client.from('virasat_families').select('id,name').order('created_at'));
  if (!user || user.id !== currentUser) return;
  $('families').replaceChildren(...families.map(f => new Option(f.name, f.id)));
  if (selected) $('families').value = selected;
  $('family-content').hidden = !$('families').value;
  if ($('families').value) { await refreshMemories(); await refreshInvestigations(); }
}
async function refreshMemories() {
  clearMemories();
  const requestVersion = memoryVersion, familyId = $('families').value, currentUser = user?.id;
  const rows = checked(await client.from('virasat_family_memories').select('id,author_id,content,audience,created_at').eq('family_id', familyId).order('created_at', { ascending: false }));
  if (memoryVersion !== requestVersion || !user || user.id !== currentUser || $('families').value !== familyId) return;
  accessibleMemories = rows;
  worldState.saved = familyMarkers(rows);
  $('memories').replaceChildren(...rows.map(row => {
    const article = document.createElement('article'); article.className = 'memory';
    const pickLabel = document.createElement('label');
    const pick = document.createElement('input'); pick.type = 'checkbox'; pick.className = 'investigation-source'; pick.value = row.id;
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
$('families').onchange = run(async () => { clearRecording(); $('invite-result').textContent = ''; await refreshMemories(); await refreshInvestigations(); });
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
  $('investigations').replaceChildren();
  const familyId = $('families').value, currentUser = user?.id;
  const rows = checked(await client.from('virasat_investigations').select('id,title,memory_ids,comparison,neutral_question').eq('family_id', familyId).order('created_at', { ascending: false }));
  if (!user || user.id !== currentUser || $('families').value !== familyId) return;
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
    item.append(title, open, saveResult, remove, resultText); $('investigations').append(item);
  }
}
$('save-investigation').onclick = run(async () => {
  const memoryIds = [...document.querySelectorAll('.investigation-source:checked')].map(input => input.value);
  const title = $('investigation-title').value.trim();
  if (!title || memoryIds.length < 2 || memoryIds.length > 6) throw new Error('Enter a title and select two to six memories.');
  checked(await client.from('virasat_investigations').insert({ family_id: $('families').value, owner_id: user.id, title, memory_ids: memoryIds }));
  $('investigation-title').value = ''; await refreshInvestigations(); status('Investigation sources saved to your account.');
});
$('invite').onclick = run(async () => { const token = checked(await client.rpc('virasat_create_invitation', { target_family: $('families').value })); $('invite-result').textContent = `Share privately: ${token} (one use, expires in seven days). Anyone with this code who signs in can join this family.`; });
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

