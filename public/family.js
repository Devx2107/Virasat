import { initShell, escapeHtml, blobToBase64, showToast } from '/shell.js';
import { createWorld } from './world.js';
import { familyMarkers } from './family-world.js';
import { createFamilyLive } from './family-live.js';
import { languages } from './languages.js';
import { catalog, colors } from './model.js';

const projectUrl = 'https://wxvoqcnmgycwrutpkars.supabase.co';
const publicKey = 'sb_publishable_GNmsDwzMslY3plDYptcjcA_FVrU0PU9';
const client = window.supabase.createClient(projectUrl, publicKey);
const $ = id => document.getElementById(id);
let activeSpokenAudio = null;
const worldState = { mode: 'explore', scene: 'courtyard', era: 'twilight', reducedMotion: false, viewerColor: '#607e72', draft: [], saved: [], peers: [], destinations: [], selected: null, suggestion: null };
const shell = initShell({
  pageId: 'family',
  isDemo: false,
  onEraChange: era => { worldState.era = era; },
  onMotionChange: reduced => { worldState.reducedMotion = reduced; },
  onSoundChange: soundOff => {
    if (soundOff) {
      if (activeSpokenAudio) {
        try { activeSpokenAudio.pause(); } catch {}
      }
      for (const el of document.querySelectorAll('#nearby-audio, #voice-preview, #memories audio, #family-questions audio')) {
        try { el.pause(); } catch {}
      }
    }
  },
});
worldState.era = shell.getEra();
worldState.reducedMotion = shell.isReducedMotion();
$('nav-signin-jump')?.addEventListener('click', () => {
  shell.closeNavMenu({ restoreFocus: false });
  if (!$('auth').hidden) {
    setTimeout(() => $('email')?.focus(), 0);
  }
});
let user = null;
let memoryVersion = 0;
let investigationVersion = 0;
const pendingDiscoveries = new Set();
let accessibleMemories = [];
let accessibleArtwork = [];
let accessiblePhotos = new Map();
let nearbyMemoryId = null;
let activeEvidenceId = null;
let currentComparison = null;
let audioDraft = null, audioUrl = '', recorder = null, recorderStream = null, recordTimer = null, recordingGeneration = 0;
let photoDraft = null, photoUrl = '';
function clearPhotoDraft() {
  photoDraft = null;
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = '';
  if ($('photo-file')) $('photo-file').value = '';
  if ($('photo-caption')) $('photo-caption').value = '';
  if ($('photo-preview')) { $('photo-preview').removeAttribute('src'); }
  if ($('photo-preview-wrap')) $('photo-preview-wrap').hidden = true;
}
let questionVoice = null, questionVoiceGeneration = 0;
function clearQuestionVoice() {
  questionVoiceGeneration++;
  const draft = questionVoice; questionVoice = null;
  if (!draft) return;
  clearTimeout(draft.timer);
  if (draft.recorder && draft.recorder.state !== 'inactive') draft.recorder.stop();
  draft.stream?.getTracks().forEach(track => track.stop());
  if (draft.url) URL.revokeObjectURL(draft.url);
  draft.reset?.();
}
async function blobBase64(blob) {
  const dataUrl = await blobToBase64(blob);
  return String(dataUrl).split(',')[1];
}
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
function closeEvidence() {
  activeEvidenceId = null;
  $('evidence-card').hidden = true;
  $('evidence-title').textContent = ''; $('evidence-meta').textContent = ''; $('evidence-text').textContent = ''; $('evidence-audio-status').textContent = '';
  if ($('evidence-photo')) { $('evidence-photo').removeAttribute('src'); $('evidence-photo').hidden = true; }
  if ($('evidence-photo-caption')) { $('evidence-photo-caption').textContent = ''; $('evidence-photo-caption').hidden = true; }
  const audio = $('nearby-audio'); audio.pause(); audio.removeAttribute('src'); audio.hidden = true;
}
let discoveryRefresh = 0;
let memoryUpdateTimer = null, memoryUpdatePending = false;
const live = createFamilyLive({
  client,
  onPeers: peers => { worldState.peers = peers; },
  onStatus: message => { $('live-status').textContent = message; },
  onDiscovery: () => refreshDiscoveries().catch(() => { $('live-status').textContent = 'Could not update discoveries; refresh to retry.'; }),
  onMemoryChange: () => scheduleMemoryUpdate(),
  onRevoked: () => {
    clearQuestionVoice(); clearRecording(); clearMemories(); $('family-content').hidden = true;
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
  worldState.saved = familyMarkers(accessibleMemories, found, accessibleArtwork);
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
  accessibleArtwork = [];
  accessiblePhotos = new Map();
  nearbyMemoryId = null;
  closeEvidence();
  $('nearby-memory').disabled = true;
  $('nearby-memory').textContent = 'Walk near a discovery to open its memory';
  worldState.saved = [];
  worldState.draft = [];
  $('memories').replaceChildren();
  $('discovered').textContent = '';
  $('family-comparison').textContent = '';
  currentComparison = null;
}
const familyWorld = createWorld($('family-map'), () => ({ ...worldState, mode: $('family-content').hidden ? 'refine' : 'explore' }), async id => {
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
}, item => {
  const nextId = item?.id || null;
  if (nearbyMemoryId === nextId) return;
  nearbyMemoryId = nextId;
  $('discovered').textContent = '';
  closeEvidence();
  $('nearby-memory').disabled = !nextId;
  $('nearby-memory').textContent = nextId ? 'Open nearby memory' : 'Walk near a discovery to open its memory';
}, position => live.move(position), () => {}, () => !$('family-content').hidden);
const status = message => { $('status').textContent = message; };
const run = fn => async event => { event?.preventDefault(); try { await fn(); } catch (error) { status(error.message || 'Something went wrong.'); } };
const checked = ({ data, error }) => { if (error) throw error; return data; };
$('nearby-memory').onclick = run(async () => {
  const id = nearbyMemoryId, version = memoryVersion;
  const memory = accessibleMemories.find(item => item.id === id);
  if (!memory) throw new Error('This memory is no longer available.');
  closeEvidence();
  activeEvidenceId = id;
  $('discovered').textContent = '';
  const artwork = accessibleArtwork.find(item => item.memory_id === id);
  $('evidence-title').textContent = artwork ? artwork.label : 'Memory';
  $('evidence-meta').textContent = `${memory.author_id === user?.id ? 'Your memory' : 'Family member’s memory'} · ${memory.audience === 'family' ? 'Shared with this family' : 'Private to you'}`;
  $('evidence-text').textContent = memory.content;
  $('evidence-audio-status').textContent = 'Loading recording…';
  $('evidence-card').hidden = false;
  const photoMeta = accessiblePhotos.get(id);
  if (photoMeta && $('evidence-photo')) {
    client.from('virasat_family_memory_photos').select('photo_base64,mime_type,caption').eq('memory_id', id).maybeSingle()
      .then(({ data: photo }) => {
        if (version !== memoryVersion || nearbyMemoryId !== id || activeEvidenceId !== id || !photo) return;
        $('evidence-photo').src = `data:${photo.mime_type};base64,${photo.photo_base64}`;
        $('evidence-photo').hidden = false;
        if (photo.caption && $('evidence-photo-caption')) {
          $('evidence-photo-caption').textContent = photo.caption;
          $('evidence-photo-caption').hidden = false;
        }
      }).catch(() => {});
  }
  try {
    const recording = checked(await client.from('virasat_voice_recordings').select('audio_base64,mime_type').eq('memory_id', id).maybeSingle());
    if (version !== memoryVersion || nearbyMemoryId !== id || activeEvidenceId !== id) return;
    if (!recording) { $('evidence-audio-status').textContent = 'This memory has no voice recording.'; return; }
    $('evidence-audio-status').textContent = 'Original voice recording';
    const audio = $('nearby-audio'); audio.src = `data:${recording.mime_type};base64,${recording.audio_base64}`; audio.hidden = false;
    if (shell.isSoundOff()) {
      $('evidence-audio-status').textContent = 'Sound is off — enable Sound on in the top bar to play.';
      showToast('Sound is off — click Sound off toggle to enable playback.');
    } else {
      try { await audio.play(); }
      catch {
        if (version === memoryVersion && activeEvidenceId === id) {
          $('evidence-audio-status').textContent = 'Original voice recording — press play to listen.';
        }
      }
    }
  } catch (error) {
    if (version === memoryVersion && activeEvidenceId === id) {
      $('evidence-audio-status').textContent = error.message || 'Could not load the voice recording.';
    }
  }
});
$('evidence-close').onclick = () => { closeEvidence(); $('family-map').focus(); };
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || $('evidence-card').hidden) return;
  if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  closeEvidence(); $('family-map').focus();
});
// Family drawer state & 4-tab navigation
let famDrawerOpen = false;
function setFamilyDrawerOpen(open) {
  famDrawerOpen = Boolean(open);
  const layout = $('family-layout'), drawer = $('family-drawer'), toggle = $('fam-drawer-toggle');
  if (layout) layout.dataset.drawerOpen = String(famDrawerOpen);
  if (drawer) drawer.hidden = !famDrawerOpen;
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(famDrawerOpen));
    toggle.textContent = famDrawerOpen ? 'Close Tools' : 'Open Family Tools';
  }
}
function selectFamilyTab(tab, openDrawer = true) {
  if (openDrawer) setFamilyDrawerOpen(true);
  document.querySelectorAll('.fam-tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.ftab === tab)));
  document.querySelectorAll('.fam-panel').forEach(p => p.hidden = p.id !== `fpanel-${tab}`);
  if (tab === 'investigate') updateSelectedSourcesSummary();
}
function updateSelectedSourcesSummary() {
  const n = document.querySelectorAll('.investigation-source:checked').length;
  if ($('selected-sources-summary')) {
    $('selected-sources-summary').textContent = `${n} memor${n === 1 ? 'y' : 'ies'} selected for comparison`;
  }
}
$('fam-drawer-toggle')?.addEventListener('click', () => setFamilyDrawerOpen(!famDrawerOpen));
$('fam-drawer-close')?.addEventListener('click', () => { worldState.draft = []; setFamilyDrawerOpen(false); $('family-map')?.focus(); });
document.querySelectorAll('.fam-tab').forEach(btn => btn.addEventListener('click', () => selectFamilyTab(btn.dataset.ftab)));
document.querySelectorAll('[data-ftab-jump]').forEach(btn => btn.addEventListener('click', () => selectFamilyTab(btn.dataset.ftabJump)));
$('memories').addEventListener('change', event => { if (event.target.classList?.contains('investigation-source')) updateSelectedSourcesSummary(); });
// Touch D-pad + tap-to-walk on /family courtyard
document.querySelectorAll('#fam-dpad [data-dx]').forEach(btn => {
  const dx = Number(btn.dataset.dx), dy = Number(btn.dataset.dy);
  btn.addEventListener('pointerdown', e => { e.preventDefault(); familyWorld.setDirection(dx, dy); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, () => familyWorld.setDirection(0, 0));
});
$('fam-dpad-open')?.addEventListener('click', () => { if (!$('nearby-memory').disabled) $('nearby-memory').click(); });
$('family-map')?.addEventListener('pointerup', e => {
  if ($('family-content').hidden) return;
  const r = $('family-map').getBoundingClientRect();
  if (!r.width || !r.height) return;
  familyWorld.stepTo((e.clientX - r.left) * (400 / r.width), (e.clientY - r.top) * (272 / r.height));
});

$('evidence-source').onclick = () => {
  selectFamilyTab('memories', true);
  const article = activeEvidenceId && document.getElementById(`memory-${activeEvidenceId}`);
  if (!article) { status('This source is no longer available. Refresh the family memories.'); return; }
  article.scrollIntoView({ behavior:'smooth', block:'center' }); article.focus({ preventScroll:true });
};

async function showSession(session) {
  live.stop();
  investigationVersion++;
  $('investigations').replaceChildren();
  $('shared-investigations').replaceChildren();
  const nextUserId = session?.user?.id || null;
  if (user?.id !== nextUserId) {
    clearQuestionVoice();
    clearRecording();
    clearPhotoDraft();
    $('memory').value = '';
    $('investigation-title').value = '';
  }
  clearMemories();
  user = session?.user || null;
  $('auth').hidden = !!user; $('space').hidden = !user;
  if ($('fam-top-controls')) $('fam-top-controls').hidden = !user;
  if ($('nav-auth-signedin')) $('nav-auth-signedin').hidden = !user;
  if ($('nav-auth-signedout')) $('nav-auth-signedout').hidden = Boolean(user);
  $('account').textContent = user ? `Signed in as ${user.email}` : '';
  $('invite-result').textContent = ''; $('password').value = '';
  if (user) await refreshFamilies();
  else { setFamilyDrawerOpen(false); $('families').replaceChildren(); $('family-content').hidden = true; }
}
async function refreshFamilies(selected) {
  live.stop();
  clearMemories();
  const currentUser = user?.id;
  const families = checked(await client.from('virasat_families').select('id,name').order('created_at'));
  if (!user || user.id !== currentUser) return;
  $('families').replaceChildren(...families.map(f => new Option(f.name, f.id)));
  if (selected) $('families').value = selected;
  else {
    const questionId = new URLSearchParams(location.hash.slice(1)).get('question');
    if (questionId && /^[0-9a-f-]{36}$/i.test(questionId)) {
      const target = checked(await client.from('virasat_family_questions').select('family_id').eq('id', questionId).maybeSingle());
      if (target && families.some(f => f.id === target.family_id)) $('families').value = target.family_id;
    }
  }
  $('family-content').hidden = !$('families').value;
  if ($('fam-empty-setup')) $('fam-empty-setup').hidden = Boolean($('families').value);
  if (!$('families').value) { setFamilyDrawerOpen(true); selectFamilyTab('circle', true); }
  else setFamilyDrawerOpen(false);
  if ($('families').value) { await refreshMemories(); await refreshInvestigations(); await refreshQuestions(); await refreshMembers(); await refreshPendingInvites(); await connectLive(); }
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
  const allIds = rows.map(row => row.id);
  const artwork = allIds.length ? checked(await client.from('virasat_family_memory_art').select('memory_id,kind,label,color,slot').in('memory_id', allIds)) : [];
  let photoMetaRows = [];
  if (allIds.length) {
    try {
      const { data: pm, error: pe } = await client.from('virasat_family_memory_photos').select('memory_id,mime_type,caption').in('memory_id', allIds);
      if (!pe && Array.isArray(pm)) photoMetaRows = pm;
    } catch { /* Gracefully degrade if migration 0012 is not applied yet. */ }
  }
  if (memoryVersion !== requestVersion || !user || user.id !== currentUser || $('families').value !== familyId) return;
  accessibleMemories = rows;
  accessibleArtwork = artwork;
  accessiblePhotos = new Map(photoMetaRows.map(p => [p.memory_id, p]));
  worldState.saved = familyMarkers(rows, new Set(discoveries.map(item => item.memory_id)), artwork);
  $('memories').replaceChildren(...rows.map(row => {
    const article = document.createElement('article'); article.className = 'memory'; article.id = `memory-${row.id}`; article.tabIndex = -1;
    const pickLabel = document.createElement('label');
    const pick = document.createElement('input'); pick.type = 'checkbox'; pick.className = 'investigation-source'; pick.value = row.id;
    pick.checked = selected.has(row.id);
    pickLabel.append(pick, document.createTextNode(' Include in comparison')); article.append(pickLabel);
    const text = document.createElement('div'); text.textContent = row.content;
    const meta = document.createElement('small'); meta.textContent = `${row.author_id === user.id ? 'Your memory' : 'Family member'} · ${row.audience} · ${new Date(row.created_at).toLocaleDateString()}`;
    article.append(text, meta);
    const approvedArt = artwork.find(item => item.memory_id === row.id);
    const artStatus = document.createElement('p');
    artStatus.textContent = approvedArt ? `Courtyard object approved: ${approvedArt.label}.` : 'Courtyard object: not approved yet. This memory appears as a neutral marker.';
    article.append(artStatus);
    const listen = document.createElement('button'); listen.type = 'button'; listen.textContent = 'Play recording';
    listen.onclick = run(async () => {
      if (shell.isSoundOff()) {
        showToast('Sound is off — click Sound off toggle to enable playback.');
        return;
      }
      const version = memoryVersion;
      const recording = checked(await client.from('virasat_voice_recordings').select('audio_base64,mime_type').eq('memory_id', row.id).maybeSingle());
      if (version !== memoryVersion) return;
      if (!recording) { status('No recording is attached to this memory.'); return; }
      let player = article.querySelector('audio');
      if (!player) { player = document.createElement('audio'); player.controls = true; article.append(player); }
      player.src = `data:${recording.mime_type};base64,${recording.audio_base64}`;
      activeSpokenAudio = player;
      await player.play();
    });
    article.append(listen);
    const photoMeta = accessiblePhotos.get(row.id);
    if (photoMeta) {
      const viewPhoto = document.createElement('button'); viewPhoto.type = 'button'; viewPhoto.textContent = 'View photo';
      viewPhoto.onclick = run(async () => {
        const version = memoryVersion;
        const photo = checked(await client.from('virasat_family_memory_photos').select('photo_base64,mime_type,caption').eq('memory_id', row.id).maybeSingle());
        if (version !== memoryVersion) return;
        if (!photo) { status('This photo is no longer available.'); return; }
        let img = article.querySelector('.memory-photo');
        if (!img) { img = document.createElement('img'); img.className = 'memory-photo'; img.alt = photo.caption || 'Attached family memory photo'; article.append(img); }
        img.src = `data:${photo.mime_type};base64,${photo.photo_base64}`;
        if (photo.caption && !article.querySelector('.photo-cap')) {
          const cap = document.createElement('small'); cap.className = 'photo-cap'; cap.textContent = photo.caption; article.append(cap);
        }
      });
      article.append(viewPhoto);
      if (row.author_id === user.id) {
        const delPhoto = document.createElement('button'); delPhoto.type = 'button'; delPhoto.textContent = 'Remove photo';
        delPhoto.onclick = run(async () => {
          if (!confirm('Remove the attached photo from this memory?')) return;
          checked(await client.from('virasat_family_memory_photos').delete().eq('memory_id', row.id));
          await refreshMemories(true); status('Photo removed.');
        });
        article.append(delPhoto);
      }
    }
    if (row.author_id === user.id) {
      const createArt = document.createElement('button'); createArt.type = 'button'; createArt.textContent = approvedArt ? 'Change courtyard object' : 'Preview and approve courtyard object';
      createArt.onclick = run(async () => {
        if (article.querySelector('form')) throw new Error('Finish or cancel this memory edit first.');
        const version = memoryVersion, familyId = $('families').value;
        const recording = checked(await client.from('virasat_voice_recordings').select('memory_id').eq('memory_id', row.id).maybeSingle());
        if (!recording) throw new Error('Add a voice recording to this memory first.');
        if (version !== memoryVersion || familyId !== $('families').value) return;
        if (!confirm('Send this memory’s transcript to Sarvam to suggest a courtyard object? The preview will not be saved until you approve it.')) return;
        status('Creating a private preview…');
        const response = await fetch('/api/interpret', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ transcript:row.content }) });
        const result = await response.json();
        if (version !== memoryVersion || familyId !== $('families').value) return;
        if (!response.ok) throw new Error(result.error || 'Could not create a preview.');
        if (!result.objects?.length) throw new Error('No object was found. Edit the transcript or try another memory.');
        const form = document.createElement('form');
        const instruction = document.createElement('p'); instruction.textContent = 'Preview only — choose one object, correct it, then click Approve discovery to save it. Sharing the memory alone does not approve an object. The object inherits the memory’s audience.';
        const source = document.createElement('p'); source.textContent = `Source transcript: ${row.content}`;
        const makeSelect = (caption, options) => {
          const label = document.createElement('label'); label.textContent = caption;
          const select = document.createElement('select');
          for (const [value, name] of options) select.add(new Option(name, value));
          label.append(select); form.append(label); return select;
        };
        form.append(instruction, source);
        const suggested = makeSelect('Suggested object', result.objects.map((item, index) => [String(index), item.label]));
        const kind = makeSelect('Object type', Object.entries(catalog).map(([key, value]) => [key, value.label]));
        const label = document.createElement('label'); label.textContent = 'Object label';
        const name = document.createElement('input'); name.required = true; name.maxLength = 48; label.append(name); form.append(label);
        const color = makeSelect('Colour', [['','Unspecified'], ...Object.keys(colors).map(key => [key,key])]);
        const position = makeSelect('Courtyard position', [['0','Left'],['1','Centre left'],['2','Centre right'],['3','Right'],['4','Lower left'],['5','Lower centre']]);
        const coords = [[116,162],[168,166],[252,162],[284,186],[146,204],[228,205]];
        const drawPreview = () => { const [x,y] = coords[Number(position.value)]; worldState.draft = [{ id:'family-preview', kind:kind.value, label:name.value || 'Memory', color:color.value, x, y }]; };
        const selectSuggestion = () => { const item = result.objects[Number(suggested.value)]; kind.value = item.kind; name.value = item.label; color.value = item.color || ''; drawPreview(); };
        suggested.onchange = selectSuggestion; kind.onchange = drawPreview; name.oninput = drawPreview; color.onchange = drawPreview; position.onchange = drawPreview;
        const approve = document.createElement('button'); approve.type = 'submit'; approve.textContent = 'Approve discovery';
        const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel preview'; cancel.onclick = () => { worldState.draft = []; form.remove(); };
        form.append(approve,cancel); article.append(form); selectSuggestion();
        form.onsubmit = run(async () => {
          if (version !== memoryVersion || familyId !== $('families').value) throw new Error('Memory changed; create a new preview.');
          approve.disabled = true;
          try {
            checked(await client.rpc('virasat_approve_memory_art', { target_memory:row.id, source_text:row.content, object_kind:kind.value, object_label:name.value.trim(), object_color:color.value, object_slot:Number(position.value) }));
            await refreshMemories(); status('Courtyard object approved and saved. Walk near its marker to open the memory.');
          } finally { approve.disabled = false; }
        });
        status('Review the object and its position before approving.');
      });
      article.append(createArt);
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
$('families').onchange = run(async () => { live.stop(); clearRecording(); clearQuestionVoice(); $('memory').value = ''; $('investigation-title').value = ''; $('invite-result').textContent = ''; await refreshMemories(); await refreshInvestigations(); await refreshQuestions(); await refreshMembers(); await connectLive(); });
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
    const ask = document.createElement('button'); ask.type = 'button'; ask.textContent = 'Ask family a question';
    ask.onclick = () => {
      if (item.querySelector('.question-form')) return;
      const form = document.createElement('form'); form.className = 'question-form';
      const label = document.createElement('label'); label.textContent = 'Question shared with this family';
      const field = document.createElement('textarea'); field.required = true; field.maxLength = 500; field.value = investigation.neutral_question || '';
      label.append(field);
      const note = document.createElement('p'); note.textContent = 'Only the question is shared. Review it for private details before sending.';
      const submit = document.createElement('button'); submit.textContent = 'Share question';
      const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel'; cancel.onclick = () => form.remove();
      form.append(label, note, submit, cancel);
      form.onsubmit = run(async () => {
        if (!field.value.trim()) throw new Error('Enter a question.');
        if (!confirm('Share this question with every member of this family?')) return;
        const id = checked(await client.rpc('virasat_ask_family', { target_investigation: investigation.id, question_text: field.value.trim() }));
        form.remove(); await refreshQuestions();
        $('question-link').value = `${location.origin}/family#question=${encodeURIComponent(id)}`;
        $('question-link-wrap').hidden = false;
        status('Question shared. Send the link privately to a signed-in family member.');
      });
      item.append(form); field.focus();
    };
    item.append(title, open, saveResult, share, ask, remove, resultText); $('investigations').append(item);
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
let questionVersion = 0;
async function refreshQuestions() {
  // Preserve an in-progress recording or reviewed draft during live refreshes.
  if (questionVoice) return;
  const version = ++questionVersion, familyId = $('families').value, userId = user?.id;
  const result = await client.from('virasat_family_questions').select('id,family_id,asked_by,question,created_at').eq('family_id', familyId).order('created_at', { ascending: false });
  if (result.error) { $('family-questions').textContent = 'Questions are unavailable. Check the family questions database migration.'; return; }
  const questions = result.data;
  const ids = questions.map(q => q.id);
  const replies = ids.length ? checked(await client.from('virasat_family_question_replies').select('id,question_id,memory_id,created_at').in('question_id', ids).order('created_at')) : [];
  // Load reply text independently: a concurrent live memory refresh can clear
  // the main list while this thread is being rendered.
  const replyIds = replies.map(reply => reply.memory_id);
  const replyMemories = replyIds.length ? checked(await client.from('virasat_family_memories').select('id,author_id,content').eq('family_id', familyId).in('id', replyIds)) : [];
  if (version !== questionVersion || familyId !== $('families').value || user?.id !== userId) return;
  const memoryById = new Map(replyMemories.map(m => [m.id, m]));
  $('family-questions').replaceChildren(...questions.map(q => {
    const article = document.createElement('article'); article.className = 'memory'; article.id = `question-${q.id}`;
    const text = document.createElement('p'); text.textContent = q.question; article.append(text);
    const voiceLabel = document.createElement('label'); voiceLabel.textContent = 'Question language for spoken playback';
    const voiceLanguage = document.createElement('select');
    for (const [code, name] of languages) voiceLanguage.add(new Option(name, code));
    voiceLabel.append(voiceLanguage);
    const speak = document.createElement('button'); speak.type = 'button'; speak.textContent = 'Listen to question';
    const spokenAudio = document.createElement('audio'); spokenAudio.controls = true; spokenAudio.hidden = true;
    speak.onclick = run(async () => {
      if (shell.isSoundOff()) {
        showToast('Sound is off — click Sound off toggle to enable playback.');
        return;
      }
      speak.disabled = true;
      try {
        const response = await fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: q.question, language: voiceLanguage.value }) });
        const data = await response.json();
        if (!response.ok || !data.audioBase64) throw new Error(data.error || 'Could not create spoken audio.');
        if (familyId !== $('families').value || user?.id !== userId) return;
        if (activeSpokenAudio && activeSpokenAudio !== spokenAudio) {
          try { activeSpokenAudio.pause(); } catch {}
        }
        spokenAudio.src = `data:audio/wav;base64,${data.audioBase64}`;
        spokenAudio.hidden = false;
        activeSpokenAudio = spokenAudio;
        if (shell.isSoundOff()) {
          showToast('Sound is off — click Sound off toggle to enable playback.');
          return;
        }
        await spokenAudio.play();
      } finally { speak.disabled = false; }
    });
    const spokenNote = document.createElement('small'); spokenNote.textContent = 'Playback sends this question to Sarvam. Choose the language of the question; it is not translated.';
    article.append(voiceLabel, speak, spokenNote, spokenAudio);
    const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'Show question link';
    copy.onclick = () => { $('question-link').value = `${location.origin}/family#question=${encodeURIComponent(q.id)}`; $('question-link-wrap').hidden = false; $('question-link').select(); };
    article.append(copy);
    for (const r of replies.filter(r => r.question_id === q.id)) {
      const memory = memoryById.get(r.memory_id); if (!memory) continue;
      const entry = document.createElement('p'); entry.textContent = `${memory.author_id === userId ? 'Your reply' : 'Family reply'}: ${memory.content}`; article.append(entry);
      const play = document.createElement('button'); play.type = 'button'; play.textContent = 'Play reply recording';
      const replyAudio = document.createElement('audio'); replyAudio.controls = true; replyAudio.hidden = true;
      play.onclick = run(async () => {
        if (shell.isSoundOff()) {
          showToast('Sound is off — click Sound off toggle to enable playback.');
          return;
        }
        const recording = checked(await client.from('virasat_voice_recordings').select('audio_base64,mime_type').eq('memory_id', r.memory_id).maybeSingle());
        if (familyId !== $('families').value || user?.id !== userId) return;
        if (!recording) throw new Error('This reply has no recording, or it is no longer available.');
        replyAudio.src = `data:${recording.mime_type};base64,${recording.audio_base64}`; replyAudio.hidden = false;
        activeSpokenAudio = replyAudio;
        await replyAudio.play();
      });
      article.append(play, replyAudio);
      if (q.asked_by === userId) {
        const add = document.createElement('button'); add.type = 'button'; add.textContent = 'Add reply to investigation';
        add.onclick = run(async () => { checked(await client.rpc('virasat_add_reply_source', { target_question: q.id, target_reply: r.id })); await refreshInvestigations(); status('Reply added. Select sources and compare again; the previous AI result was cleared.'); });
        article.append(add);
      }
    }
    const form = document.createElement('form');
    const label = document.createElement('label'); label.textContent = 'Your reply, visible to this family';
    const field = document.createElement('textarea'); field.required = true; field.maxLength = 10000; label.append(field);
    const record = document.createElement('button'); record.type = 'button'; record.textContent = 'Record voice reply';
    const discard = document.createElement('button'); discard.type = 'button'; discard.textContent = 'Discard recording'; discard.hidden = true;
    const transcribe = document.createElement('button'); transcribe.type = 'button'; transcribe.textContent = 'Transcribe with Sarvam'; transcribe.hidden = true;
    const preview = document.createElement('audio'); preview.controls = true; preview.hidden = true;
    const note = document.createElement('small'); note.textContent = 'Record up to 30 seconds. Your draft stays on this device until you share. Transcription sends audio to Sarvam.';
    const reset = () => { record.textContent = 'Record voice reply'; discard.hidden = true; transcribe.hidden = true; preview.hidden = true; preview.removeAttribute('src'); };
    record.onclick = run(async () => {
      if (questionVoice?.questionId === q.id && questionVoice.recorder?.state === 'recording') { questionVoice.recorder.stop(); return; }
      clearQuestionVoice();
      const generation = questionVoiceGeneration;
      const mime = ['audio/webm','audio/ogg','audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error('This browser cannot record a supported audio format.');
      record.disabled = true;
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      finally { record.disabled = false; }
      if (generation !== questionVoiceGeneration || version !== questionVersion || !article.isConnected || familyId !== $('families').value || user?.id !== userId) { stream.getTracks().forEach(t => t.stop()); return; }
      const rec = new MediaRecorder(stream, { mimeType: mime }), chunks = [];
      const draft = { questionId: q.id, stream, recorder: rec, blob: null, url: '', timer: null, reset };
      questionVoice = draft;
      rec.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop()); clearTimeout(draft.timer);
        if (generation !== questionVoiceGeneration || questionVoice !== draft) return;
        draft.recorder = null; draft.blob = new Blob(chunks, { type: mime });
        if (!draft.blob.size || draft.blob.size > 4000000) { clearQuestionVoice(); status('Recording is empty or larger than 4 MB.'); return; }
        draft.url = URL.createObjectURL(draft.blob); preview.src = draft.url; preview.hidden = false;
        record.textContent = 'Record again'; discard.hidden = false; transcribe.hidden = false;
        status('Review your recording and transcript before sharing.');
      };
      rec.start(); record.textContent = 'Stop recording'; discard.hidden = false;
      draft.timer = setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, 29500);
    });
    discard.onclick = () => { if (questionVoice?.questionId === q.id) clearQuestionVoice(); };
    transcribe.onclick = run(async () => {
      const draft = questionVoice, generation = questionVoiceGeneration;
      if (!draft || draft.questionId !== q.id || !draft.blob) throw new Error('Record and stop your reply first.');
      if (field.value.trim() && !confirm('Replace the current reply text with Sarvam’s transcription?')) return;
      const session = checked(await client.auth.getSession()).session;
      if (!session) throw new Error('Sign in again to transcribe.');
      const audioBase64 = await blobBase64(draft.blob);
      if (questionVoice !== draft || generation !== questionVoiceGeneration) return;
      transcribe.disabled = true;
      try {
        const response = await fetch('/api/family/transcribe', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ audioBase64, mimeType: draft.blob.type }) });
        const data = await response.json();
        if (questionVoice !== draft || generation !== questionVoiceGeneration) return;
        if (!response.ok) throw new Error(data.error || 'Transcription failed.');
        field.value = data.transcript; status(data.transcript ? 'Review and correct the transcript before sharing.' : 'No speech detected; enter the transcript yourself.');
      } finally { transcribe.disabled = false; }
    });
    const submit = document.createElement('button'); submit.textContent = 'Share reply';
    form.append(note, record, discard, transcribe, preview, label, submit);
    form.onsubmit = run(async () => {
      if (!field.value.trim()) throw new Error('Enter a reply.');
      const draft = questionVoice?.questionId === q.id ? questionVoice : null;
      if (draft?.recorder) throw new Error('Stop recording before sharing.');
      if (!confirm(draft?.blob ? 'Share your recording and transcript as a memory with this family?' : 'Share your reply as a memory with this family?')) return;
      submit.disabled = true;
      try {
        if (draft?.blob) {
          const audioBase64 = await blobBase64(draft.blob);
          if (questionVoice !== draft || familyId !== $('families').value || user?.id !== userId) return;
          checked(await client.rpc('virasat_voice_reply_to_question', { target_question: q.id, reply_text: field.value.trim(), audio_base64: audioBase64, mime_type: draft.blob.type }));
          clearQuestionVoice();
        } else checked(await client.rpc('virasat_reply_to_question', { target_question: q.id, reply_text: field.value.trim() }));
      } finally { submit.disabled = false; }
      await refreshMemories(); await refreshQuestions(); status('Reply shared as your family memory.');
    });
    article.append(form);
    const attachForm = document.createElement('form');
    const attachLabel = document.createElement('label'); attachLabel.textContent = 'Attach one of your existing recordings';
    const attachSelect = document.createElement('select');
    attachSelect.add(new Option('Choose a saved memory with a recording', ''));
    for (const memory of accessibleMemories.filter(m => m.author_id === userId)) {
      attachSelect.add(new Option(`${memory.content.slice(0, 100)} · ${memory.audience}`, memory.id));
    }
    attachLabel.append(attachSelect);
    const attachButton = document.createElement('button'); attachButton.textContent = 'Share recording as reply';
    const attachNote = document.createElement('small'); attachNote.textContent = 'The selected memory must have a recording. Sharing makes both its audio and transcript visible to this family.';
    attachForm.append(attachLabel, attachNote, attachButton);
    attachForm.onsubmit = run(async () => {
      if (!attachSelect.value) throw new Error('Choose one of your saved recordings.');
      if (!confirm('Share this recording and transcript with this family and attach it to this question?')) return;
      attachButton.disabled = true;
      try { checked(await client.rpc('virasat_attach_voice_reply', { target_question: q.id, target_memory: attachSelect.value })); }
      finally { attachButton.disabled = false; }
      await refreshMemories(); await refreshQuestions(); status('Recording shared and attached to the question.');
    });
    article.append(attachForm);
    if (q.asked_by === userId) {
      const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Close question';
      close.onclick = run(async () => { if (!confirm('Close this question? Replies remain as family memories.')) return; checked(await client.rpc('virasat_close_question', { target_question: q.id })); if (questionVoice?.questionId === q.id) clearQuestionVoice(); await refreshQuestions(); status('Question closed.'); });
      article.append(close);
    }
    return article;
  }));
  const linked = new URLSearchParams(location.hash.slice(1)).get('question');
  if (linked) { selectFamilyTab('investigate', true); document.getElementById(`question-${linked}`)?.scrollIntoView({ block: 'center' }); }
}
$('refresh-questions').onclick = run(async () => { await refreshMemories(true); await refreshQuestions(); status('Family questions refreshed.'); });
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
  const audioBase64 = await blobBase64(draft);
  status('Sending recording to Sarvam for transcription…');
  const response = await fetch('/api/family/transcribe', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ audioBase64, mimeType: draft.type }) });
  const data = await response.json();
  if (generation !== recordingGeneration || draft !== audioDraft) return;
  if (!response.ok) throw new Error(data.error || 'Transcription failed.');
  $('memory').value = data.transcript; status(data.transcript ? 'Review and correct the transcript before saving.' : 'No speech detected; you can enter the transcript yourself.');
});
$('photo-file')?.addEventListener('change', () => {
  const file = $('photo-file').files?.[0];
  if (!file) { clearPhotoDraft(); return; }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    clearPhotoDraft(); status('Choose a JPEG, PNG, or WebP photo.'); return;
  }
  if (!file.size || file.size > 2_000_000) {
    clearPhotoDraft(); status('Photo must be 2 MB or smaller.'); return;
  }
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoDraft = file;
  photoUrl = URL.createObjectURL(file);
  $('photo-preview').src = photoUrl;
  $('photo-preview-wrap').hidden = false;
  status('Photo ready. It will inherit this memory’s privacy setting.');
});
$('photo-discard')?.addEventListener('click', clearPhotoDraft);
$('create-memory').onsubmit = run(async () => {
  if (recorder) throw new Error('Stop recording before saving.');
  const familyId = $('families').value, authorId = user.id, draft = audioDraft, selectedPhoto = photoDraft, caption = ($('photo-caption')?.value || '').trim().slice(0, 200);
  const memory = checked(await client.from('virasat_family_memories').insert({ family_id: familyId, author_id: authorId, content: $('memory').value, audience: $('audience').value }).select('id').single());
  if (draft) {
    try {
      const base64 = await blobBase64(draft);
      checked(await client.from('virasat_voice_recordings').insert({ memory_id: memory.id, audio_base64: base64, mime_type: draft.type }));
    } catch (error) { status(`Text saved, but audio did not: ${error.message}. Please try a new recording.`); await refreshMemories(); return; }
  }
  if (selectedPhoto) {
    try {
      const photoBase64 = await blobBase64(selectedPhoto);
      checked(await client.from('virasat_family_memory_photos').insert({ memory_id: memory.id, photo_base64: photoBase64, mime_type: selectedPhoto.type, caption }));
    } catch (error) { status(`Memory saved, but photo did not: ${error.message}.`); clearPhotoDraft(); await refreshMemories(); return; }
  }
  $('memory').value = ''; clearRecording(); clearPhotoDraft(); await refreshMemories(); status('Memory saved.');
});
client.auth.getSession().then(({ data, error }) => { if (error) throw error; return showSession(data.session); }).catch(error => status(error.message));
client.auth.onAuthStateChange((_event, session) => { setTimeout(() => showSession(session).catch(error => status(error.message)), 0); });

