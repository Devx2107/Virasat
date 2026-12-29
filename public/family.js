import { initShell, escapeHtml, blobToBase64, showToast, showWelcomeBanner } from '/shell.js';
import { createWorld, drawCourtyardPreview } from './world.js';
import { familyMarkers } from './family-world.js';
import { isFamilyMemoryPublished, publishFamilyMemory } from './family-save.js';
import { createPrivateDraftWriter, readPrivateDraftPage, readVoiceBackupPreference, writeVoiceBackupPreference, savePrivateDraftAudio } from './family-drafts.js';
import { clearFamilyPanelContent, createFamilyLive, familyInboxPageSize, quarantineSharedMemories, readFamilyInbox } from './family-live.js';
import { familyQuestionQuery, memoryFields, questionPageSize, readLibraryPages, readLibraryRowsById, readQuestionReplies, saveInvestigationComparison } from './family-library.js';
import { languages } from './languages.js';
import { catalog, colors } from './model.js';

const $ = id => document.getElementById(id);
async function connectFamilyProject() {
  try {
    const response = await fetch('/api/family/config');
    if (!response.ok) throw new Error('Family project unavailable');
    const { supabaseUrl, publishableKey } = await response.json();
    return window.supabase.createClient(supabaseUrl, publishableKey);
  } catch {
    $('status').textContent = 'Family sign-in is unavailable. Reload to try again.';
    return null;
  }
}
const client = await connectFamilyProject();
let activeSpokenAudio = null;
const BUILTIN_FAMILY_DESTINATIONS = [
  { id: 'ghat', label: 'Ghat', fullLabel: 'River ghat · Evening aarti', layout: 'ghat', year: 'Click the boat to sail the river.', custom: false },
  { id: 'station', label: 'Station', fullLabel: 'Neighbourhood station', layout: 'station', year: 'Walk right for Shop, left for home.', custom: false },
  { id: 'lahore', label: 'Shop', fullLabel: 'Fabric Shop', layout: 'lahore', year: 'Enter either gate for Courtyard or Rasoi.', custom: false },
  { id: 'courtyard', label: 'Courtyard', fullLabel: 'The ancestral home', layout: 'courtyard', year: 'Walk to the gate to visit Station.', custom: false },
  { id: 'veranda', label: 'Baithak', fullLabel: 'Baithak · Living room', layout: 'veranda', year: 'Terrazzo floors, diwan & radio tunes.', custom: false },
  { id: 'kitchen', label: 'Rasoi', fullLabel: 'Nani’s Rasoi · Kitchen', layout: 'kitchen', year: 'Bubbling chai & warm mornings.', custom: false },
  { id: 'terrace', label: 'Chhat', fullLabel: 'Chhat · Rooftop terrace', layout: 'terrace', year: 'String lights, evening breeze & stars.', custom: false },
  { id: 'orchard', label: 'Bagh', fullLabel: 'Bagh · Mango orchard', layout: 'orchard', year: 'Mango shade & afternoon breezes.', custom: false },
];
const FAMILY_SCENE_TITLES = Object.fromEntries(BUILTIN_FAMILY_DESTINATIONS.map(d => [d.id, d.fullLabel]));
const FAMILY_SCENE_NOTES = Object.fromEntries(BUILTIN_FAMILY_DESTINATIONS.map(d => [d.id, d.year]));
const worldState = { mode: 'explore', scene: 'courtyard', era: 'afternoon', reducedMotion: false, viewerColor: '#607e72', draft: [], saved: [], peers: [], destinations: [...BUILTIN_FAMILY_DESTINATIONS], selected: null, suggestion: null };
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
$('family-help-button').addEventListener('click', () => {
  const help = $('family-help');
  help.open = true;
  help.scrollIntoView({ behavior: document.documentElement.dataset.reducedMotion === 'true' ? 'auto' : 'smooth', block: 'start' });
  help.querySelector('summary').focus({ preventScroll: true });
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
let activeFamilyId = '';
let cloudDraft = null, cloudDraftTimer = null;
let draftListRequest = 0, draftListCursor = null, draftListBusy = false;
let voicePreferenceRequest = 0, voiceBackupPreference = null, backupOperation = null;
let memoryVersion = 0;
let investigationVersion = 0;
let memberVersion = 0;
const pendingDiscoveries = new Set();
let accessibleMemories = [];
let accessibleArtwork = [];
let accessiblePhotos = new Map();
let memoryCursor = null, memoryDepth = 1;
let questionCursor = null, questionDepth = 1;
const replyDepth = new Map();
let nearbyMemoryId = null;
let activeEvidenceId = null, evidenceNearby = false;
let currentComparison = null;
let pendingMemorySave = null, memorySaveBusy = false;
let audioDraft = null, audioUrl = '', recorder = null, recorderStream = null, recordTimer = null, recordingGeneration = 0;
let recordedMs = 0, recordingStarted = 0;
let captureStarting = false, voiceArt = null, voiceSuggestions = [], voiceArtRequest = 0;
let memoryPublication = null;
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
function clearVoiceArt() {
  voiceArtRequest++;
  voiceArt = null;
  voiceSuggestions = [];
  $('voice-art-preview').hidden = true;
  $('voice-propose').disabled = false;
  $('voice-summary').textContent = audioDraft ? 'Recording ready for review.' : '';
  $('save-memory').textContent = 'Save memory';
}
function clearRecording() {
  recordingGeneration++;
  captureStarting = false;
  clearInterval(recordTimer);
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  recorderStream?.getTracks().forEach(track => track.stop());
  recorder = null; recorderStream = null; audioDraft = null;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = ''; $('voice-preview').removeAttribute('src');
  $('voice-review').hidden = true; $('voice-discard').hidden = true;
  $('voice-capture').disabled = false; $('voice-capture').textContent = 'Start recording';
  $('voice-record').textContent = 'Open recording studio';
  $('voice-pause').hidden = true; $('voice-pause').textContent = 'Pause'; $('voice-timer').hidden = true;
  $('voice-backup').hidden = true; $('voice-backup').disabled = false; $('voice-transcribe').disabled = false;
  $('voice-draft-feedback').textContent = '';
  $('voice-stage').dataset.phase = 'ready';
  $('voice-notice').textContent = 'Record up to 30 seconds. Review your recording before you choose who can hear it.';
  recordedMs = 0; recordingStarted = 0;
  clearVoiceArt();
}
function showVoiceReview(blob) {
  audioDraft = blob;
  audioUrl = URL.createObjectURL(blob);
  $('voice-preview').src = audioUrl;
  $('voice-review').hidden = false;
  $('voice-discard').hidden = false;
  $('voice-capture').textContent = 'Record again';
  $('voice-record').textContent = 'Review recording';
  $('voice-stage').dataset.phase = 'review';
  $('voice-transcript').value = $('memory').value;
  $('voice-notice').textContent = 'Recording complete. Listen back and review your transcript.';
  $('voice-summary').textContent = 'Recording ready for review.';
  if ($('voice-studio').open) $('voice-review-heading').focus();
}
function closeVoiceStudio() {
  if (captureStarting) {
    if (audioDraft) { recordingGeneration++; captureStarting = false; $('voice-capture').disabled = false; }
    else clearRecording();
  }
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  $('voice-preview').pause();
  if ($('voice-studio').open) $('voice-studio').close();
}
function closeEvidence() {
  activeEvidenceId = null; evidenceNearby = false;
  $('back-to-discovery').hidden = true;
  $('evidence-card').hidden = true;
  $('evidence-title').textContent = ''; $('evidence-meta').textContent = ''; $('evidence-text').textContent = ''; $('evidence-audio-status').textContent = '';
  if ($('evidence-photo')) { $('evidence-photo').removeAttribute('src'); $('evidence-photo').hidden = true; }
  if ($('evidence-photo-caption')) { $('evidence-photo-caption').textContent = ''; $('evidence-photo-caption').hidden = true; }
  const audio = $('nearby-audio'); audio.pause(); audio.removeAttribute('src'); audio.hidden = true;
}
let discoveryRefresh = 0;
let memoryUpdateTimer = null, memoryUpdatePending = false, memoryUpdateGeneration = 0;
const live = createFamilyLive({
  client,
  onPeers: peers => { worldState.peers = peers; },
  onStatus: message => { $('live-status').textContent = message; },
  onDiscovery: () => refreshDiscoveries().catch(() => { $('live-status').textContent = 'Could not update discoveries; refresh to retry.'; }),
  onMemoryChange: () => scheduleMemoryUpdate(),
  onRevoked: () => {
    clearCurrentFamily();
    clearInbox(); refreshUnread();
    status('Your access to this family was removed.');
    refreshFamilies().catch(() => status('Your family access changed. Refresh to continue.'));
  },
});
function scheduleMemoryUpdate() {
  const generation = ++memoryUpdateGeneration;
  clearFamilySearch(); refreshInboxOnActivity();
  memoryUpdatePending = true;
  // An open editor must not keep other people's withdrawn content on screen.
  // Keep the owner's draft, but hide shared material until it can be re-read.
  if ($('memories').querySelector('article form')) {
    memoryVersion++;
    closeEvidence(); nearbyMemoryId = null;
    $('nearby-memory').disabled = true;
    $('nearby-memory').textContent = 'Walk near a discovery to open its memory';
    $('discovered').textContent = ''; $('family-comparison').textContent = '';
    if (activeSpokenAudio) { activeSpokenAudio.pause(); activeSpokenAudio = null; }
    $('family-questions').querySelectorAll('audio').forEach(audio => audio.pause());
    currentComparison = null;
    const safe = quarantineSharedMemories(accessibleMemories, accessibleArtwork, accessiblePhotos, worldState.saved, user?.id);
    accessibleMemories = safe.memories; accessibleArtwork = safe.artwork; accessiblePhotos = safe.photos; worldState.saved = safe.markers;
    for (const article of $('memories').querySelectorAll('article[data-author-id]')) {
      if (article.dataset.authorId !== user?.id) { article.querySelectorAll('audio').forEach(audio => audio.pause()); article.remove(); }
    }
    for (const id of ['family-questions','investigations','shared-investigations']) $(id).hidden = true;
    $('questions-more').hidden = true;
  }
  clearTimeout(memoryUpdateTimer);
  memoryUpdateTimer = setTimeout(async () => {
    if (!user || !$('families').value) return;
    if ($('memories').querySelector('article form')) {
      $('live-status').textContent = 'Shared memories are hidden until you finish editing and family access is refreshed.';
      return;
    }
    try {
      const familyId = $('families').value, userId = user.id;
      const evidence = activeEvidenceId && familyLocation?.kind === 'discovery' ? familyLocation : null;
      const wasInEvidence = $('evidence-card').contains(document.activeElement);
      await refreshMemories(true, evidence?.id);
      const questionsRefreshed = await refreshQuestions();
      await refreshInvestigations();
      if (generation !== memoryUpdateGeneration || user?.id !== userId || $('families').value !== familyId) return;
      $('investigations').hidden = false; $('shared-investigations').hidden = false;
      if (evidence && familyLocation === evidence && accessibleMemories.some(row => row.id === evidence.id) &&
          (evidence.nearby || accessibleArtwork.some(row => row.memory_id === evidence.id))) {
        openEvidence(evidence.id, { nearby: evidence.nearby, focus: wasInEvidence }).catch(() => {});
      }
      if (questionsRefreshed) {
        $('family-questions').hidden = false; $('recover-questions').hidden = true;
        memoryUpdatePending = false;
      } else {
        $('family-questions').hidden = true; $('recover-questions').hidden = false;
        $('questions-more').hidden = true;
        $('recover-questions').textContent = questionVoice ? 'Discard recording and refresh questions' : 'Retry refreshing questions';
        $('live-status').textContent = questionVoice ? 'Questions are hidden while access is checked. Your recording is still on this device.' : 'Questions are hidden until they can be refreshed.';
      }
    } catch {
      if (generation !== memoryUpdateGeneration) return;
      $('family-questions').hidden = true;
      $('questions-more').hidden = true;
      $('investigations').hidden = true; $('shared-investigations').hidden = true;
      $('recover-questions').hidden = false;
      $('live-status').textContent = 'Could not refresh memories; try again.';
    }
  }, 300);
}
$('recover-questions').addEventListener('click', () => {
  if (questionVoice && !confirm('Discard the current voice recording and refresh questions? Your typed reply will be kept if the question is still available.')) return;
  if (questionVoice) clearQuestionVoice();
  scheduleMemoryUpdate();
});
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
  clearFamilySearch();
  accessibleMemories = [];
  accessibleArtwork = [];
  accessiblePhotos = new Map();
  nearbyMemoryId = null;
  closeEvidence();
  $('nearby-memory').disabled = true;
  $('nearby-memory').textContent = 'Inspect nearby (E)';
  worldState.saved = [];
  worldState.draft = [];
  $('memories').replaceChildren();
  $('memories-more').hidden = true;
  $('memories-more').disabled = false;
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
  if (evidenceNearby) closeEvidence();
  $('nearby-memory').disabled = !nextId;
  $('nearby-memory').textContent = nextId ? 'Open nearby memory (E)' : 'Inspect nearby (E)';
}, position => live.move(position), portal => {
  const btn = $('fam-portal-btn');
  if (!btn) return;
  const key = portal ? `${portal.to || portal.action}:${portal.label}` : '';
  if (btn.dataset.portalKey === key) return;
  btn.dataset.portalKey = key;
  if (portal) {
    btn.textContent = portal.action === 'ride-boat'
      ? `⛵ ${portal.label}`
      : portal.action === 'dock-boat'
        ? `⚓ ${portal.label}`
        : `→ ${portal.label}`;
    btn.onclick = () => {
      if (portal.action === 'ride-boat' || portal.action === 'dock-boat') {
        familyWorld.toggleBoatRide?.();
      } else {
        setFamilyScene(portal.to);
      }
    };
    btn.hidden = false;
  } else {
    btn.hidden = true;
  }
}, () => !$('family-content').hidden);
// Keep #fam-portal-btn inside .frame-hud-tr right before .frame-weather (matching homepage 1:1)
(() => {
  const portalBtn = $('fam-portal-btn');
  const hudTr = document.querySelector('.fam-frame .frame-hud-tr');
  if (portalBtn && hudTr && portalBtn.parentNode !== hudTr) {
    hudTr.prepend(portalBtn);
  }
})();
familyWorld.setPortalHandler?.(target => {
  if (target === 'right-gate') setFamilyScene('kitchen');
  else setFamilyScene(target);
});

function readCustomFamilyPlaces(familyId) {
  if (!familyId) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(`virasat_fam_places_${familyId}`) || '[]');
    if (!Array.isArray(raw)) return [];
    const validLayouts = new Set(BUILTIN_FAMILY_DESTINATIONS.map(d => d.layout));
    return raw
      .filter(p => p && typeof p.id === 'string' && typeof p.label === 'string' && validLayouts.has(p.layout))
      .slice(0, 12)
      .map(p => ({ id: p.id, label: p.label.slice(0, 40), fullLabel: p.label.slice(0, 40), layout: p.layout, year: String(p.year || '').slice(0, 48), custom: true }));
  } catch {
    return [];
  }
}
function saveCustomFamilyPlaces(familyId, customPlaces) {
  if (!familyId) return;
  try { localStorage.setItem(`virasat_fam_places_${familyId}`, JSON.stringify(customPlaces)); } catch {}
}
function syncFamilyDestinations(familyId = $('families')?.value || '') {
  const custom = readCustomFamilyPlaces(familyId);
  worldState.destinations = [...BUILTIN_FAMILY_DESTINATIONS, ...custom];
  if (!worldState.destinations.some(d => d.id === worldState.scene)) {
    worldState.scene = 'courtyard';
  }
  renderFamilyDestinations();
  updateFamilySceneHeader();
}
function updateFamilySceneHeader() {
  const dest = worldState.destinations.find(d => d.id === worldState.scene)
    || BUILTIN_FAMILY_DESTINATIONS.find(d => d.id === 'courtyard')
    || BUILTIN_FAMILY_DESTINATIONS[0];
  const titleEl = $('fam-stage-title');
  const noteEl = $('fam-scene-note');
  if (titleEl) titleEl.textContent = FAMILY_SCENE_TITLES[dest.id] || dest.fullLabel || dest.label;
  if (noteEl) noteEl.textContent = FAMILY_SCENE_NOTES[dest.id] || dest.year || 'Custom family room.';
}
function setFamilyScene(next) {
  const dest = worldState.destinations.find(d => d.id === next);
  if (!dest) return;
  worldState.scene = next;
  if (evidenceNearby) closeEvidence();
  renderFamilyDestinations();
  updateFamilySceneHeader();
  $('family-map')?.focus();
}
function renderFamilyDestinations() {
  const host = $('fam-destinations');
  if (!host) return;
  const familyId = $('families')?.value || '';
  host.replaceChildren(...worldState.destinations.map(d => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dest-btn';
    b.textContent = d.label;
    b.title = d.year ? `${d.fullLabel || d.label} (${d.year})` : (d.fullLabel || d.label);
    if (d.id === worldState.scene) b.setAttribute('aria-current', 'page');
    b.addEventListener('click', () => setFamilyScene(d.id));
    if (!d.custom) return b;
    const wrap = document.createElement('span');
    wrap.className = 'dest-pill-wrap';
    if (d.id === worldState.scene) wrap.dataset.active = 'true';
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'dest-del';
    del.textContent = '×';
    del.title = `Delete ${d.label}`;
    del.setAttribute('aria-label', `Delete ${d.label}`);
    del.addEventListener('click', e => {
      e.stopPropagation();
      const remaining = readCustomFamilyPlaces(familyId).filter(p => p.id !== d.id);
      saveCustomFamilyPlaces(familyId, remaining);
      if (worldState.scene === d.id) worldState.scene = 'courtyard';
      syncFamilyDestinations(familyId);
      status(`Removed “${d.label}”.`);
    });
    wrap.append(b, del);
    return wrap;
  }));
}
function guessFamilyPlaceLayout(name) {
  const s = String(name || '').toLowerCase();
  if (/\b(chhat|terrace|roof|rooftop|barsati|patang|kite)\b/.test(s)) return 'terrace';
  if (/\b(rasoi|kitchen|chai|stove|chulha|cook|bakers|bakery)\b/.test(s)) return 'kitchen';
  if (/\b(ghat|river|lake|pond|nadi|ganga|banaras|varanasi|haridwar|boat)\b/.test(s)) return 'ghat';
  if (/\b(baithak|living|room|hall|parlour|parlor|study|library|drawing|salon)\b/.test(s)) return 'veranda';
  if (/\b(bagh|orchard|farm|garden|khet|field|village|grove|mango|park)\b/.test(s)) return 'orchard';
  if (/\b(station|train|rail|platform|junction)\b/.test(s)) return 'station';
  if (/\b(bazaar|market|shop|lane|gali|lahore|chandni|chowk|fabric)\b/.test(s)) return 'lahore';
  return '';
}
$('fam-place-name')?.addEventListener('input', () => {
  const guessed = guessFamilyPlaceLayout($('fam-place-name').value);
  if (guessed && $('fam-place-layout')) $('fam-place-layout').value = guessed;
});
const famAddPlaceDialog = $('fam-add-place-dialog');
$('fam-add-place-btn')?.addEventListener('click', () => {
  if (!famAddPlaceDialog) return;
  if ($('fam-place-status')) $('fam-place-status').textContent = '';
  if (!famAddPlaceDialog.open) famAddPlaceDialog.showModal();
  $('fam-place-name')?.focus();
});
$('fam-close-add-place')?.addEventListener('click', () => famAddPlaceDialog?.close());
$('fam-add-place-form')?.addEventListener('submit', e => {
  e.preventDefault();
  const familyId = $('families')?.value || '';
  const label = $('fam-place-name')?.value.trim() || '';
  const year = $('fam-place-year')?.value.trim() || '';
  const layout = $('fam-place-layout')?.value || 'courtyard';
  if (!familyId) {
    if ($('fam-place-status')) $('fam-place-status').textContent = 'Join or create a family first.';
    return;
  }
  if (!label) {
    if ($('fam-place-status')) $('fam-place-status').textContent = 'Enter a name for this place.';
    return;
  }
  const existing = readCustomFamilyPlaces(familyId);
  const id = `fam-place-${Date.now().toString(36)}`;
  existing.push({ id, label, year, layout });
  saveCustomFamilyPlaces(familyId, existing);
  $('fam-place-name').value = '';
  $('fam-place-year').value = '';
  famAddPlaceDialog?.close();
  syncFamilyDestinations(familyId);
  setFamilyScene(id);
  status(`Added “${label}” to your family rooms.`);
});
const status = message => { $('status').textContent = message; };
const run = fn => async event => { event?.preventDefault(); try { await fn(event); } catch (error) { status(error.message || 'Something went wrong.'); } };
const checked = ({ data, error }) => { if (error) throw error; return data; };
let familySearchVersion = 0, searchTimer = null;
const searchLabels = {
  memory: 'Memory', investigation: 'Investigation', 'shared-investigation': 'Shared investigation',
  question: 'Question', person: 'Person', discovery: 'Discovery',
};
function clearFamilySearch() {
  familySearchVersion++;
  clearTimeout(searchTimer);
  $('family-search-results').hidden = true;
  $('family-search-hits').replaceChildren();
  $('family-search-status').textContent = '';
}
function renderFamilySearch() {
  const query = $('family-search').value.trim();
  const familyId = $('families').value, userId = user?.id;
  const all = $('family-search-all').checked, request = ++familySearchVersion;
  clearTimeout(searchTimer);
  $('family-search-hits').replaceChildren();
  $('family-search-status').textContent = '';
  if (!userId || !familyId) return;
  $('family-search-results').hidden = false;
  if (!query) return;
  $('family-search-status').textContent = 'Searching…';
  searchTimer = setTimeout(async () => {
    const current = () => request === familySearchVersion && user?.id === userId && familyId === $('families').value;
    try {
      const rows = checked(await client.rpc('virasat_search_family', { search_text: query, target_family: all ? null : familyId }));
      if (!current()) return;
      $('family-search-status').textContent = rows.length ? `${rows.length}${rows.length === 30 ? '+' : ''} matches` : 'No matching family content.';
      for (const row of rows) {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'search-hit';
        const title = document.createElement('strong'); title.textContent = row.title;
        const detail = document.createElement('small'); detail.textContent = `${searchLabels[row.kind]} · ${row.family_name}`;
        button.append(title, detail);
        if (row.excerpt) { const text = document.createElement('span'); text.textContent = row.excerpt; button.append(text); }
        button.onclick = run(() => openFamilyLocation({ kind: row.kind, id: row.object_id, familyId: row.family_id }));
        $('family-search-hits').append(button);
      }
    } catch {
      if (current()) $('family-search-status').textContent = 'Search is unavailable. Try again.';
    }
  }, 240);
}
$('family-search').addEventListener('input', renderFamilySearch);
$('family-search').addEventListener('focus', renderFamilySearch);
$('family-search-all').addEventListener('change', renderFamilySearch);
$('family-search').addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.stopPropagation(); clearFamilySearch(); }
  if (event.key === 'ArrowDown' && !$('family-search-results').hidden) {
    const first = $('family-search-hits').querySelector('button') || $('family-search-all');
    event.preventDefault(); first.focus();
  }
});
$('family-search-results').addEventListener('keydown', event => {
  const buttons = [$('family-search-all'), ...$('family-search-hits').querySelectorAll('button')];
  const index = buttons.indexOf(document.activeElement);
  if (event.key === 'Escape') { event.stopPropagation(); $('family-search').focus(); clearFamilySearch(); }
  else if (event.key === 'ArrowDown' && index < buttons.length - 1) { event.preventDefault(); buttons[index + 1].focus(); }
  else if (event.key === 'ArrowUp') { event.preventDefault(); (buttons[index - 1] || $('family-search')).focus(); }
});
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k' && user && $('families').value && !$('voice-studio').open) {
    event.preventDefault(); $('family-search').focus(); $('family-search').select(); renderFamilySearch();
  }
});
document.addEventListener('click', event => { if (!event.target.closest('.family-search-wrap')) clearFamilySearch(); });
async function refreshVoiceBackupPreference() {
  const userId = user?.id, request = ++voicePreferenceRequest;
  voiceBackupPreference = null;
  const select = $('voice-backup-preference');
  select.disabled = true;
  $('voice-backup-retry').hidden = true;
  if (!userId) { select.value = 'unset'; return; }
  try {
    const preference = await readVoiceBackupPreference(client, userId);
    if (request !== voicePreferenceRequest || user?.id !== userId) return;
    voiceBackupPreference = preference;
    select.value = preference === null ? 'unset' : preference ? 'cloud' : 'local';
    $('voice-backup-status').textContent = 'Voice backup is separate from transcription and sharing. Saving a memory clears its current draft and backup.';
    select.disabled = false;
    if (audioDraft) queueVoiceBackup();
  } catch {
    if (request !== voicePreferenceRequest || user?.id !== userId) return;
    $('voice-backup-status').textContent = 'Could not load your preference. New recordings cannot be backed up until it loads.';
    $('voice-backup-retry').hidden = false;
    if (audioDraft && !cloudDraft?.audioBackedUp) $('voice-backup').hidden = false;
  }
}
$('voice-backup-retry').addEventListener('click', () => refreshVoiceBackupPreference());
$('voice-backup-preference').addEventListener('change', async event => {
  const select = event.currentTarget, value = select.value, userId = user?.id;
  if (!userId || value === 'unset') { await refreshVoiceBackupPreference(); return; }
  const request = ++voicePreferenceRequest; select.disabled = true;
  voiceBackupPreference = null;
  try {
    await writeVoiceBackupPreference(client, userId, value === 'cloud');
    if (request !== voicePreferenceRequest || user?.id !== userId) return;
    voiceBackupPreference = value === 'cloud';
    $('voice-backup-status').textContent = voiceBackupPreference
      ? 'Finished recordings will back up automatically to your private drafts.'
      : 'New recordings stay in this tab unless you save a memory. Existing backups stay with their drafts.';
    select.disabled = false;
    if (audioDraft) queueVoiceBackup();
  } catch {
    if (request !== voicePreferenceRequest || user?.id !== userId) return;
    await refreshVoiceBackupPreference();
    $('voice-backup-status').textContent = 'Could not save that preference. Recordings remain on this device.';
  }
});
function resetCloudDraft() {
  clearTimeout(cloudDraftTimer); cloudDraftTimer = null; cloudDraft = null;
  draftListRequest++; draftListCursor = null; draftListBusy = false;
  $('cloud-draft-status').textContent = 'Text drafts save privately as you write.';
  $('cloud-draft-retry').hidden = true; $('cloud-draft-fork').hidden = true;
  $('cloud-draft-list').replaceChildren(new Option('Choose a draft', ''));
  $('cloud-draft-more').hidden = true; $('cloud-draft-more').disabled = false;
  $('cloud-draft-list-status').textContent = '';
}
function cloudSnapshot() {
  return { content: $('memory').value, audience: $('audience').value, caption: $('photo-caption').value.trim().slice(0, 200) };
}
async function saveCloudDraft(state, allowEmpty = false) {
  if (!state || cloudDraft !== state || user?.id !== state.authorId || $('families').value !== state.familyId) return false;
  const edit = state.edit;
  const snapshot = cloudSnapshot();
  if (!allowEmpty && !snapshot.content.trim() && state.writer.getRevision() == null) {
    state.dirty = false;
    return true;
  }
  $('cloud-draft-status').textContent = 'Saving private text draft…';
  const saving = state.writer.save(snapshot);
  state.dirty = true;
  try {
    await saving;
    if (cloudDraft === state && state.edit === edit) {
      state.dirty = false;
      $('cloud-draft-retry').hidden = true; $('cloud-draft-fork').hidden = true;
      $('cloud-draft-status').textContent = 'Text saved privately. Photos stay in this tab until the memory is saved.';
    }
    return true;
  } catch (error) {
    if (cloudDraft === state) {
      state.conflicted = error.code === 'PVD01';
      $('cloud-draft-fork').hidden = !state.conflicted;
      $('cloud-draft-retry').hidden = state.conflicted;
      $('cloud-draft-status').textContent = state.conflicted
        ? 'This draft changed elsewhere. Save your edits as a new draft to keep both versions.'
        : 'The private draft could not be saved. Your edits are still in this tab.';
    }
    return false;
  }
}
function ensureCloudDraft() {
  if (!cloudDraft) {
    const identity = { id: crypto.randomUUID(), familyId: $('families').value, authorId: user.id };
    cloudDraft = { ...identity, writer: createPrivateDraftWriter(client, identity), edit: 0 };
  }
  return cloudDraft;
}
function scheduleCloudDraft() {
  if (!user || !$('families').value || pendingMemorySave) return;
  if (!cloudDraft && !$('memory').value.trim()) return;
  ensureCloudDraft();
  const state = cloudDraft; state.edit++; state.dirty = true;
  if (state.conflicted) return;
  clearTimeout(cloudDraftTimer);
  $('cloud-draft-status').textContent = 'Unsaved text changes…';
  cloudDraftTimer = setTimeout(() => { cloudDraftTimer = null; saveCloudDraft(state); }, 1000);
}
async function refreshCloudDraftList(more = false) {
  const familyId = $('families').value, authorId = user?.id;
  if (!familyId || !authorId || (more && (!draftListCursor || draftListBusy))) return;
  const request = ++draftListRequest, cursor = more ? draftListCursor : null;
  const current = () => request === draftListRequest && familyId === $('families').value && authorId === user?.id;
  const list = $('cloud-draft-list'), button = $('cloud-draft-more'), feedback = $('cloud-draft-list-status');
  draftListBusy = true; button.disabled = true;
  feedback.textContent = 'Loading drafts…';
  try {
    const { rows, next } = await readPrivateDraftPage(client, familyId, authorId, cursor);
    if (!current()) return;
    const selected = list.value;
    if (!more) list.replaceChildren(new Option('Choose a draft', ''));
    const loaded = new Set([...list.options].map(option => option.value));
    for (const row of rows) {
      if (!loaded.has(row.id)) list.add(new Option(row.content.trim().slice(0, 65) || 'Untitled draft', row.id));
    }
    if (loaded.has(selected) || rows.some(row => row.id === selected)) list.value = selected;
    draftListCursor = next;
    if (!next && document.activeElement === button) list.focus();
    button.hidden = !next;
    feedback.textContent = list.length > 1 ? `${list.length - 1} drafts loaded.` : 'No saved drafts.';
  } catch {
    if (current()) feedback.textContent = 'Could not load drafts. Try again.';
  } finally {
    if (current()) { draftListBusy = false; button.disabled = false; }
  }
}
function updateDraftTranscript(value) {
  if ($('memory').value !== value) $('memory').value = value;
  $('voice-transcript').value = value;
  if (voiceSuggestions.length || voiceArt || $('voice-propose').disabled) clearVoiceArt();
  scheduleCloudDraft();
}
$('memory').addEventListener('input', event => updateDraftTranscript(event.target.value));
$('voice-transcript').addEventListener('input', event => updateDraftTranscript(event.target.value));
$('photo-caption').addEventListener('input', scheduleCloudDraft);
$('audience').addEventListener('change', scheduleCloudDraft);
$('cloud-draft-retry').onclick = run(async () => {
  if (await saveCloudDraft(cloudDraft, Boolean(audioDraft))) queueVoiceBackup();
});
$('cloud-draft-fork').onclick = run(async () => {
  if (pendingMemorySave || !cloudDraft?.conflicted) return;
  clearTimeout(cloudDraftTimer); cloudDraftTimer = null; cloudDraft = null;
  const copy = ensureCloudDraft();
  if (await saveCloudDraft(copy, true)) {
    $('cloud-draft-status').textContent = 'Your edits were saved as a new private draft.';
    queueVoiceBackup();
    await refreshCloudDraftList();
  }
});
$('cloud-draft-refresh').onclick = () => refreshCloudDraftList();
$('cloud-draft-more').onclick = () => refreshCloudDraftList(true);
$('cloud-draft-delete').addEventListener('click', run(async () => {
  const id = $('cloud-draft-list').value, familyId = $('families').value, authorId = user?.id;
  if (pendingMemorySave || captureStarting || recorder) throw new Error('Finish the current recording or save first.');
  if (!id || !familyId || !authorId) throw new Error('Choose a draft first.');
  if (cloudDraft?.id === id) throw new Error('This draft is currently open. Save the memory or open another draft before deleting it.');
  const row = checked(await client.from('virasat_family_drafts').select('id,revision').eq('id', id).eq('family_id', familyId).eq('author_id', authorId).maybeSingle());
  if (!row || familyId !== $('families').value || authorId !== user?.id) throw new Error('This draft is no longer available.');
  if (!confirm('Permanently delete this private draft? This cannot be undone.')) return;
  if (familyId !== $('families').value || authorId !== user?.id || cloudDraft?.id === id) return;
  const deleted = checked(await client.from('virasat_family_drafts').delete().eq('id', id).eq('family_id', familyId).eq('author_id', authorId).eq('revision', row.revision).select('id').maybeSingle());
  if (!deleted) throw new Error('The draft changed or access was removed. Refresh before trying again.');
  if (familyId !== $('families').value || authorId !== user?.id) return;
  const list = $('cloud-draft-list');
  if (list.value === id) list.value = '';
  [...list.options].find(option => option.value === id)?.remove();
  $('cloud-draft-list-status').textContent = list.length > 1 ? `${list.length - 1} drafts loaded.` : 'No drafts loaded.';
  $('cloud-draft-status').textContent = 'Private draft deleted.';
}));
$('cloud-draft-controls').addEventListener('toggle', event => {
  if (event.currentTarget.open) refreshCloudDraftList();
});
async function prepareToLeaveDraft(prompt) {
  if (pendingMemorySave || captureStarting || recorder) throw new Error('Finish the current recording or save first.');
  if (cloudDraft?.conflicted) throw new Error('Save your current edits as a new draft first.');
  if ((photoDraft || (audioDraft && cloudDraft?.audioBackedUp !== audioDraft)) && !confirm(prompt)) return false;
  if (cloudDraft?.dirty) {
    clearTimeout(cloudDraftTimer); cloudDraftTimer = null;
    if (!(await saveCloudDraft(cloudDraft))) throw new Error('Save the current text draft before leaving it.');
  }
  return true;
}
$('cloud-draft-new').onclick = run(async () => {
  const familyId = $('families').value, actor = user?.id;
  if (!familyId || !actor || !(await prepareToLeaveDraft('Start a new draft and discard the recording or photo that is only in this tab?'))) return;
  if (familyId !== $('families').value || actor !== user?.id) return;
  resetCloudDraft(); closeVoiceStudio(); clearRecording(); clearPhotoDraft();
  memoryPublication = null;
  $('memory').value = ''; $('audience').value = 'private';
  $('memory').focus();
  await refreshCloudDraftList();
});
$('cloud-draft-resume').addEventListener('click', run(async () => {
  const id = $('cloud-draft-list').value, familyId = $('families').value, authorId = user?.id;
  if (pendingMemorySave || captureStarting || recorder) throw new Error('Finish the current recording or save first.');
  if (!id || !familyId || !authorId) throw new Error('Choose a draft first.');
  if (!(await prepareToLeaveDraft('Open this draft and discard the recording or photo that is only in this tab?'))) return;
  const existing = cloudDraft, edit = existing?.edit;
  const row = checked(await client.from('virasat_family_drafts').select('id,family_id,author_id,content,audience,caption,revision').eq('id', id).eq('family_id', familyId).eq('author_id', authorId).maybeSingle());
  if (!row || familyId !== $('families').value || authorId !== user?.id) throw new Error('This draft is no longer available.');
  if (cloudDraft !== existing || existing?.edit !== edit || pendingMemorySave) return;
  closeVoiceStudio(); clearRecording(); clearPhotoDraft();
  memoryPublication = null;
  const identity = { id: row.id, familyId, authorId };
  cloudDraft = { ...identity, writer: createPrivateDraftWriter(client, identity, row.revision), edit: 0 };
  const restoredState = cloudDraft, audioGeneration = recordingGeneration;
  $('memory').value = row.content; $('audience').value = row.audience; $('photo-caption').value = row.caption;
  $('cloud-draft-status').textContent = 'Private text draft restored. Add any recording or photo again.';
  $('memory').focus();
  const audioResult = await client.from('virasat_family_draft_audio').select('audio_base64,mime_type').eq('draft_id', row.id).maybeSingle();
  if (cloudDraft !== restoredState || audioGeneration !== recordingGeneration || familyId !== $('families').value || authorId !== user?.id) return;
  if (audioResult.error) { $('cloud-draft-status').textContent = 'Text restored, but the backed-up recording could not be loaded.'; return; }
  if (audioResult.data) {
    try {
      const binary = atob(audioResult.data.audio_base64);
      const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
      showVoiceReview(new Blob([bytes], { type: audioResult.data.mime_type }));
      restoredState.audioBackedUp = audioDraft;
      $('voice-draft-feedback').textContent = 'Private backup restored.';
      $('cloud-draft-status').textContent = 'Private text and recording restored. Add any photo again.';
    } catch { $('cloud-draft-status').textContent = 'Text restored, but the backed-up recording could not be opened.'; }
  }
}));
async function openEvidence(id, { nearby = false, play = false, focus = true } = {}) {
  const version = memoryVersion;
  const memory = accessibleMemories.find(item => item.id === id);
  if (!memory) throw new Error('This memory is no longer available.');
  closeEvidence();
  activeEvidenceId = id; evidenceNearby = nearby;
  $('discovered').textContent = '';
  const artwork = accessibleArtwork.find(item => item.memory_id === id);
  $('evidence-title').textContent = artwork ? artwork.label : 'Memory';
  $('evidence-meta').textContent = `${memory.author_id === user?.id ? 'Your memory' : 'Family member’s memory'} · ${memory.audience === 'family' ? 'Shared with this family' : 'Private to you'}`;
  $('evidence-text').textContent = memory.content;
  $('evidence-audio-status').textContent = 'Loading recording…';
  $('evidence-card').hidden = false;
  if (focus) focusFamilyItem($('evidence-title'));
  const current = () => version === memoryVersion && activeEvidenceId === id;
  if (accessiblePhotos.has(id)) {
    client.from('virasat_family_memory_photos').select('photo_base64,mime_type,caption').eq('memory_id', id).maybeSingle()
      .then(({ data: photo }) => {
        if (!current() || !photo) return;
        $('evidence-photo').src = `data:${photo.mime_type};base64,${photo.photo_base64}`;
        $('evidence-photo').hidden = false;
        $('evidence-photo-caption').textContent = photo.caption;
        $('evidence-photo-caption').hidden = !photo.caption;
      }).catch(() => {});
  }
  try {
    const recording = checked(await client.from('virasat_voice_recordings').select('audio_base64,mime_type').eq('memory_id', id).maybeSingle());
    if (!current()) return;
    if (!recording) { $('evidence-audio-status').textContent = 'This memory has no voice recording.'; return; }
    $('evidence-audio-status').textContent = 'Original voice recording';
    const audio = $('nearby-audio');
    audio.src = `data:${recording.mime_type};base64,${recording.audio_base64}`;
    audio.hidden = false;
    if (play && !shell.isSoundOff()) await audio.play().catch(() => {});
  } catch (error) {
    if (current()) $('evidence-audio-status').textContent = error.message || 'Could not load the voice recording.';
  }
}
$('nearby-memory').onclick = run(() => openFamilyLocation({
  kind: 'discovery', id: nearbyMemoryId, familyId: $('families').value, nearby: true,
}));

let famDrawerOpen = false, familyTab = 'memories', familyLocation = null, locationRequest = 0;
const familyTabHistory = [];
function resetFamilyTabHistory() {
  familyTabHistory.length = 0;
  familyLocation = null; locationRequest++;
  syncFamilyBack();
}
function syncFamilyBack() {
  $('fam-drawer-back').disabled = !familyTabHistory.length;
  $('evidence-back').hidden = !familyTabHistory.length;
  $('back-to-discovery').hidden = familyTabHistory.at(-1)?.kind !== 'discovery';
}
function rememberFamilyLocation() {
  const previous = familyLocation || (famDrawerOpen ? { kind: 'tab', tab: familyTab } : { kind: 'courtyard' });
  familyTabHistory.push({ ...previous, scrollTop: $('family-drawer').scrollTop });
  if (familyTabHistory.length > 30) familyTabHistory.shift();
  syncFamilyBack();
}
function syncFamilyNavPills() {
  document.querySelectorAll('#family-sidebar-tools [data-ftab-jump]').forEach(btn => {
    const isActive = famDrawerOpen && btn.dataset.ftabJump === familyTab;
    if (isActive) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  });
  const inboxBtn = $('family-inbox-open');
  if (inboxBtn) inboxBtn.setAttribute('aria-pressed', String(famDrawerOpen && familyTab === 'inbox'));
  const quickBtn = $('fam-quick-tools');
  if (quickBtn) {
    quickBtn.setAttribute('aria-expanded', String(famDrawerOpen));
    quickBtn.textContent = famDrawerOpen ? 'Close Tools' : 'Open Family Tools';
  }
}
function setFamilyDrawerOpen(open) {
  famDrawerOpen = Boolean(open);
  $('family-layout').dataset.drawerOpen = String(famDrawerOpen);
  $('family-drawer').hidden = !famDrawerOpen;
  $('fam-drawer-toggle').setAttribute('aria-expanded', String(famDrawerOpen));
  $('fam-drawer-toggle').textContent = famDrawerOpen ? 'Close Tools' : 'Open Family Tools';
  syncFamilyNavPills();
}
function selectFamilyTab(tab, openDrawer = true, remember = true) {
  const selected = $('ftab-' + tab);
  if (!selected || selected.hidden) return;
  if (remember && (tab !== familyTab || familyLocation?.kind === 'discovery' || !famDrawerOpen)) {
    rememberFamilyLocation();
    familyLocation = null;
    closeEvidence();
  }
  familyTab = tab;
  if (openDrawer) setFamilyDrawerOpen(true);
  document.querySelectorAll('.fam-tab').forEach(button => {
    const active = button === selected;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll('.fam-panel').forEach(panel => { panel.hidden = panel.id !== `fpanel-${tab}`; });
  if (tab === 'investigate') updateSelectedSourcesSummary();
  if (tab === 'inbox') refreshInbox();
  if (tab === 'circle' && $('families').value) {
    Promise.all([refreshMembers(), refreshSentInvites()]).catch(error => status(error.message));
  }
  syncFamilyNavPills();
  syncFamilyBack();
}
function focusFamilyItem(element) {
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}
async function openFamilyLocation(target, remember = true) {
  if (!target.id || !user) return;
  if (target.familyId !== $('families').value && !(await switchFamily(target.familyId))) return false;
  const request = ++locationRequest, actor = user.id, familyId = target.familyId;
  const current = () => request === locationRequest && actor === user?.id && familyId === $('families').value;
  const sources = {
    memory: ['virasat_family_memories', 'id'], discovery: ['virasat_family_memories', 'id'],
    question: ['virasat_family_questions', 'id'], investigation: ['virasat_investigations', 'id'],
    'shared-investigation': ['virasat_shared_investigations', 'investigation_id'],
  };
  if (sources[target.kind]) {
    const [table, key] = sources[target.kind];
    const row = checked(await client.from(table).select(key).eq('family_id', familyId).eq(key, target.id).maybeSingle());
    if (!current()) return false;
    if (!row) throw new Error('This item is no longer available.');
  }
  if (target.kind === 'discovery' && !target.nearby) {
    const art = checked(await client.from('virasat_family_memory_art').select('memory_id').eq('memory_id', target.id).maybeSingle());
    if (!current()) return;
    if (!art) throw new Error('This discovery is no longer available.');
  }
  if (remember && (familyLocation?.kind !== target.kind || familyLocation.id !== target.id)) rememberFamilyLocation();
  const { kind, id } = target;
  clearFamilySearch();
  if (kind === 'discovery') {
    if (!accessibleMemories.some(row => row.id === id)) await refreshMemories(true, id);
    if (!current()) return;
    if (!target.nearby && !accessibleArtwork.some(row => row.memory_id === id)) throw new Error('This discovery is no longer available.');
    setFamilyDrawerOpen(false);
    familyLocation = target;
    syncFamilyBack();
    await openEvidence(id, { nearby: Boolean(target.nearby), play: Boolean(target.nearby && remember) });
    return current();
  }

  const tab = kind === 'memory' ? 'memories' : kind === 'person' ? 'circle' : 'investigate';
  const itemId = `${kind}-${id}`;
  if (kind === 'memory' && !$(itemId)) await refreshMemories(true, id);
  if (kind === 'question') {
    const refreshed = await refreshQuestions(id);
    if (refreshed && current()) {
      $('family-questions').hidden = false;
      $('recover-questions').hidden = true;
    }
  }
  if (kind.endsWith('investigation')) await refreshInvestigations({ kind, id });
  if (kind === 'person') await refreshMembers();
  if (!current()) return;
  const item = $(itemId);
  if (!item) throw new Error('This item is no longer available.');
  closeEvidence();
  familyLocation = target;
  selectFamilyTab(tab, true, false);
  item.closest('details')?.setAttribute('open', '');
  focusFamilyItem(item);
  return true;
}
async function familyBack() {
  const previous = familyTabHistory.pop();
  syncFamilyBack();
  if (!previous) return;
  if (previous.kind === 'courtyard') {
    closeEvidence(); familyLocation = null; setFamilyDrawerOpen(false); ($('family-content').hidden ? $('fam-drawer-toggle') : $('family-map')).focus();
  } else if (previous.kind === 'tab') {
    closeEvidence(); familyLocation = null; selectFamilyTab(previous.tab, true, false);
    $('family-drawer').scrollTop = previous.scrollTop;
    const targetTab = $('ftab-' + previous.tab);
    if (targetTab && !$('family-tabs').hidden) targetTab.focus({ preventScroll: true });
    else $('fpanel-' + previous.tab)?.focus({ preventScroll: true });
  } else {
    try { await openFamilyLocation(previous, false); }
    catch (error) { familyLocation = null; closeEvidence(); $('family-map').focus(); throw error; }
  }
}
$('evidence-back').onclick = run(familyBack);
$('back-to-discovery').onclick = run(familyBack);
$('evidence-close').onclick = () => { closeEvidence(); familyLocation = null; $('family-map').focus(); };
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || $('voice-studio').open) return;
  if (!$('evidence-card').hidden) { event.preventDefault(); $('evidence-close').click(); }
  else if (famDrawerOpen && $('family-drawer').contains(document.activeElement)) {
    event.preventDefault(); setFamilyDrawerOpen(false); $('fam-drawer-toggle').focus();
  }
});
function updateSelectedSourcesSummary() {
  const n = document.querySelectorAll('.investigation-source:checked').length;
  if ($('selected-sources-summary')) {
    $('selected-sources-summary').textContent = `${n} memor${n === 1 ? 'y' : 'ies'} selected for comparison`;
  }
}
$('fam-drawer-toggle')?.addEventListener('click', () => setFamilyDrawerOpen(!famDrawerOpen));
$('fam-quick-tools')?.addEventListener('click', () => setFamilyDrawerOpen(!famDrawerOpen));
$('fam-pill-courtyard')?.addEventListener('click', () => {
  setFamilyDrawerOpen(false);
  closeEvidence();
  familyLocation = null;
  $('family-map')?.focus();
});
$('fam-journey-minimize')?.addEventListener('click', () => {
  const body = $('fam-journey-body');
  const btn = $('fam-journey-minimize');
  const nextHidden = !body.hidden;
  body.hidden = nextHidden;
  btn.setAttribute('aria-expanded', String(!nextHidden));
  btn.textContent = nextHidden ? 'Show guide' : 'Hide';
});
(() => {
  const hint = $('fam-move-hint');
  const closeBtn = $('fam-move-hint-close');
  if (!hint) return;
  const KEY = 'virasat_move_hint_dismissed';
  let dismissed = false;
  try { dismissed = sessionStorage.getItem(KEY) === 'true'; } catch {}
  if (dismissed) return;
  hint.hidden = false;
  let timer = 0;
  let gone = false;
  const dismiss = () => {
    if (gone) return;
    gone = true;
    clearTimeout(timer);
    try { sessionStorage.setItem(KEY, 'true'); } catch {}
    hint.classList.add('is-leaving');
    setTimeout(() => { hint.hidden = true; }, 280);
  };
  closeBtn?.addEventListener('click', dismiss);
  timer = window.setTimeout(dismiss, 35_000);
})();
$('fam-drawer-close').addEventListener('click', () => { setFamilyDrawerOpen(false); $('fam-drawer-toggle').focus(); });
$('fam-drawer-back').onclick = run(familyBack);
$('fam-drawer-expand')?.addEventListener('click', event => {
  const expanded = event.currentTarget.getAttribute('aria-pressed') !== 'true';
  event.currentTarget.setAttribute('aria-pressed', String(expanded));
  event.currentTarget.textContent = expanded ? 'Collapse' : 'Expand';
  $('family-layout').dataset.drawerExpanded = String(expanded);
});
document.querySelectorAll('.fam-tab').forEach(button => button.onclick = () => selectFamilyTab(button.dataset.ftab));
document.querySelector('[role="tablist"]').addEventListener('keydown', event => {
  const tabs = [...document.querySelectorAll('.fam-tab:not([hidden])')], index = tabs.indexOf(document.activeElement);
  if (index < 0 || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
    : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  tabs[next].click(); tabs[next].focus();
});
document.querySelectorAll('[data-ftab-jump]').forEach(btn => btn.addEventListener('click', () => {
  selectFamilyTab(btn.dataset.ftabJump);
  const targetId = { voice: 'voice-record', text: 'memory', photo: 'photo-file' }[btn.dataset.memoryFocus];
  if (!targetId) {
    const tabBtn = $('ftab-' + btn.dataset.ftabJump);
    if (tabBtn && !$('family-tabs').hidden) tabBtn.focus();
    else $('fpanel-' + btn.dataset.ftabJump)?.focus({ preventScroll: true });
  }
  if (targetId) $(targetId)?.focus();
  if (btn.dataset.memoryFocus === 'voice') $('voice-record').click();
  if (btn.closest('#family-sidebar-tools')) {
    if (!$('nav-menu-drawer').classList.contains('nav-docked')) shell.closeNavMenu({ restoreFocus: false });
  }
}));
$('memories').addEventListener('change', event => { if (event.target.classList?.contains('investigation-source')) updateSelectedSourcesSummary(); });
// Touch D-pad + tap-to-walk on /family courtyard
$('family-rail-menu').onclick = () => $('nav-menu-toggle').click();
$('family-rail-home').onclick = () => { setFamilyDrawerOpen(false); closeEvidence(); familyLocation = null; $('family-map').focus(); };
$('family-map').addEventListener('keydown', event => {
  if (event.key.toLowerCase() !== 'e' || $('nearby-memory').disabled) return;
  event.preventDefault(); $('nearby-memory').click();
});
document.querySelectorAll('#fam-dpad [data-dx]').forEach(btn => {
  const dx = Number(btn.dataset.dx), dy = Number(btn.dataset.dy);
  btn.addEventListener('click', event => { if (event.detail === 0) familyWorld.stepTo(familyWorld.x + dx * 14, familyWorld.y + dy * 14); });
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

$('evidence-source').onclick = run(() => openFamilyLocation({
  kind: 'memory', id: activeEvidenceId, familyId: $('families').value,
}));

let inboxVersion = 0, inboxCursor = null, inboxBusy = false, inboxRows = [];
const notificationLabels = { reply: 'New reply to your question', invitation: 'Family invitation', discovery: 'New courtyard discovery' };
function clearInbox() {
  inboxVersion++; inboxCursor = null; inboxBusy = false; inboxRows = [];
  $('inbox-items').replaceChildren();
  $('inbox-status').textContent = '';
  $('inbox-count').hidden = true;
  $('family-inbox-open').setAttribute('aria-label', 'Inbox');
  $('inbox-more').hidden = true;
}
async function refreshUnread() {
  const actor = user?.id, version = inboxVersion;
  if (!actor) return;
  try {
    const result = await client.from('virasat_family_notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
    if (result.error || actor !== user?.id || version !== inboxVersion) return;
    $('inbox-count').textContent = result.count > 99 ? '99+' : String(result.count || 0);
    $('inbox-count').hidden = !result.count;
    $('family-inbox-open').setAttribute('aria-label', result.count ? `Inbox, ${result.count} unread` : 'Inbox');
  } catch { /* Another poll will retry. */ }
}
async function markInboxRead(id = null) {
  let update = client.from('virasat_family_notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  if (id) update = update.eq('id', id);
  checked(await update);
  await refreshUnread();
}
async function refreshInbox({ more = false, background = false } = {}) {
  const actor = user?.id;
  if (!actor || inboxBusy || (more && !inboxCursor)) return;
  const version = ++inboxVersion;
  const current = () => actor === user?.id && version === inboxVersion;
  const items = $('inbox-items'), cursor = more ? inboxCursor : null;
  inboxBusy = true;
  $('inbox-more').disabled = true;
  if (!background) $('inbox-status').textContent = 'Loading inbox…';
  try {
    const depth = more ? 1 : Math.max(1, Math.ceil(inboxRows.length / familyInboxPageSize));
    const { rows, next } = await readFamilyInbox(client, { cursor, pages: depth });
    if (!current()) return;
    const updated = more ? [...inboxRows, ...rows] : rows;
    if (!background || JSON.stringify(updated) !== JSON.stringify(inboxRows)) {
      renderInboxRows(items, updated, actor);
    }
    inboxRows = updated;
    inboxCursor = next;
    if (!inboxCursor && document.activeElement === $('inbox-more')) $('inbox-refresh').focus();
    $('inbox-more').hidden = !inboxCursor;
    $('inbox-status').textContent = inboxRows.length ? '' : 'Your inbox is empty.';
  } catch {
    if (!current()) return;
    $('inbox-status').textContent = inboxRows.length
      ? 'Could not refresh the inbox. Showing the last update.' : 'Inbox unavailable. Refresh to try again.';
  } finally {
    if (current()) {
      inboxBusy = false; $('inbox-more').disabled = false;
      refreshUnread();
    }
  }
}
function renderInboxRows(items, rows, actor) {
  const focusedId = items.contains(document.activeElement)
    ? document.activeElement.closest('[data-notification-id]')?.dataset.notificationId : null;
  const scrollTop = $('family-drawer').scrollTop;
  const rendered = rows.map(row => {
    const item = document.createElement('article');
    item.className = 'inbox-item';
    item.dataset.unread = String(!row.read_at); item.dataset.notificationId = row.id;
    const title = document.createElement('h3'); title.textContent = notificationLabels[row.kind];
    const detail = document.createElement('p');
    detail.textContent = `${row.family_name} · ${new Date(row.created_at).toLocaleString()}`;
    const read = document.createElement('span'); read.className = 'inbox-read-state'; read.textContent = row.read_at ? 'Read' : 'Unread';
    const action = document.createElement('button'); action.type = 'button';
    action.textContent = row.kind === 'invitation' ? row.accepted ? 'Open family' : 'Accept invitation'
      : row.kind === 'reply' ? 'Open question' : 'Open discovery';
    action.onclick = run(async () => {
      if (user?.id !== actor) return;
      action.disabled = true;
      try {
        // Re-read the event immediately before opening it, including invitations.
        const event = checked(await client.from('virasat_family_notifications').select('id').eq('id', row.id).maybeSingle());
        if (user?.id !== actor) return;
        if (!event) {
          inboxRows = inboxRows.filter(notification => notification.id !== row.id);
          items.querySelector(`[data-notification-id="${row.id}"]`)?.remove();
          await refreshInbox({ background: true });
          throw new Error('This notification is no longer available.');
        }
        if (row.kind === 'invitation') {
          const familyId = row.accepted ? row.family_id
            : checked(await client.rpc('virasat_accept_inbox_invitation', { target_id: row.object_id }));
          if (user?.id !== actor) return;
          if (!await switchFamily(familyId, !row.accepted)) return;
          if (row.accepted) await markInboxRead(row.id);
          selectFamilyTab('circle');
          $('ftab-circle').focus();
          if (!row.accepted) status('Invitation accepted. You joined the family.');
        } else {
          const opened = await openFamilyLocation({
            kind: row.kind === 'reply' ? 'question' : 'discovery', id: row.target_id, familyId: row.family_id,
          });
          if (!opened || user?.id !== actor) return;
          await markInboxRead(row.id);
        }
        item.dataset.unread = 'false'; read.textContent = 'Read';
      } finally { action.disabled = false; }
    });
    item.append(title, detail, read, action);
    return item;
  });
  items.replaceChildren(...rendered);
  if (focusedId) {
    const button = rendered.find(item => item.dataset.notificationId === focusedId)?.querySelector('button');
    (button || $('inbox-refresh')).focus({ preventScroll: true });
  }
  $('family-drawer').scrollTop = scrollTop;
}
function refreshInboxOnActivity() {
  if (document.hidden || !user) return;
  if (familyTab === 'inbox' && famDrawerOpen) refreshInbox({ background: true });
  else refreshUnread();
}
$('family-inbox-open').onclick = () => { selectFamilyTab('inbox'); $('ftab-inbox').focus(); };
$('inbox-refresh').onclick = () => refreshInbox();
$('inbox-more').onclick = () => refreshInbox({ more: true });
$('inbox-read-all').onclick = run(async () => { await markInboxRead(); await refreshInbox(); });
setInterval(refreshInboxOnActivity, 20000);
document.addEventListener('visibilitychange', refreshInboxOnActivity);

function clearFamilyContext() {
  memoryUpdateGeneration++;
  clearTimeout(memoryUpdateTimer);
  memoryUpdatePending = false;
  questionVersion++; investigationVersion++; memberVersion++;
  live.stop();
  resetFamilyTabHistory();
  closeVoiceStudio(); clearQuestionVoice(); clearRecording(); clearPhotoDraft();
  activeSpokenAudio?.pause();
  activeSpokenAudio = null;
  document.querySelectorAll('#memories audio, #family-questions audio').forEach(audio => audio.pause());
  resetCloudDraft();
  pendingMemorySave = null; memoryPublication = null;
  setMemorySaveLock(false);
  $('memory').value = ''; $('audience').value = 'private';
  clearMemories();
  clearFamilyPanelContent($);
  memoryCursor = questionCursor = null;
  memoryDepth = questionDepth = 1;
  replyDepth.clear();
  $('questions-more').hidden = true;
  $('questions-more').disabled = false;
}
function clearCurrentFamily() {
  activeFamilyId = '';
  worldState.scene = 'courtyard';
  worldState.destinations = [...BUILTIN_FAMILY_DESTINATIONS];
  $('fam-destinations')?.replaceChildren();
  $('families').replaceChildren();
  clearFamilyContext();
  $('family-name').value = ''; $('invite-code').value = '';
  $('family-content').hidden = true;
  if ($('fam-below-stage')) $('fam-below-stage').hidden = true;
  if ($('fam-stage-overline')) $('fam-stage-overline').textContent = 'PRIVATE FAMILY SPACE · REAL ACCOUNTS';
  $('family-sidebar-tools').hidden = true;
  $('fam-empty-setup').hidden = true;
  setFamilyDrawerOpen(false);
  updateFamilyTools(false);
}
async function showSession(session) {
  const nextUserId = session?.user?.id;
  const previousUserId = user?.id;
  if (user && user.id === nextUserId) { user = session.user; return; }
  clearCurrentFamily();
  clearInbox();
  $('family-search-all').checked = false;
  user = session?.user || null;
  refreshVoiceBackupPreference();
  $('auth').hidden = !!user; $('space').hidden = !user;
  if ($('fam-top-controls')) $('fam-top-controls').hidden = !user;
  if ($('nav-auth-signedin')) $('nav-auth-signedin').hidden = !user;
  if ($('nav-auth-signedout')) $('nav-auth-signedout').hidden = Boolean(user);
  const displayName = user?.user_metadata?.family_display_name?.trim() || (user?.email ? user.email.split('@')[0] : '');
  $('account').textContent = user ? `Logged in · ${displayName}` : '';
  if (user && !previousUserId) {
    showWelcomeBanner(`Welcome back, ${displayName || 'family'}`, 'Your private family courtyard is ready.', 3200);
  }
  if (previousUserId || nextUserId) $('password').value = '';
  if (user) { refreshUnread(); await refreshFamilies({ followQuestionLink: true }); }
}
function linkedQuestionId() {
  const id = new URLSearchParams(location.hash.slice(1)).get('question');
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id || '') ? id : null;
}
async function findQuestionLink(id) {
  const actor = user?.id;
  const question = checked(await client.from('virasat_family_questions').select('id,family_id').eq('id', id).maybeSingle());
  if (!actor || user?.id !== actor || linkedQuestionId() !== id) return null;
  if (!question) { status('This question is no longer available to your account.'); return null; }
  return { kind: 'question', id: question.id, familyId: question.family_id };
}
window.addEventListener('hashchange', run(async () => {
  const id = linkedQuestionId();
  if (!user || !id) return;
  const target = await findQuestionLink(id);
  if (target) await openFamilyLocation(target);
}));
async function refreshFamilies({ followQuestionLink = false } = {}) {
  const currentUser = user?.id;
  const families = checked(await client.from('virasat_families').select('id,name').order('created_at'));
  if (!user || user.id !== currentUser) return;
  $('families').replaceChildren(...families.map(f => new Option(f.name, f.id)));
  const questionId = followQuestionLink ? linkedQuestionId() : null;
  const target = questionId ? await findQuestionLink(questionId) : null;
  if (!user || user.id !== currentUser) return;
  if (target && families.some(f => f.id === target.familyId)) $('families').value = target.familyId;
  $('family-content').hidden = !$('families').value;
  if ($('fam-below-stage')) $('fam-below-stage').hidden = !$('families').value;
  const selectedFamName = $('families').selectedOptions?.[0]?.textContent?.trim();
  if ($('fam-stage-overline')) {
    $('fam-stage-overline').textContent = selectedFamName ? `${selectedFamName} · PRIVATE FAMILY SPACE` : 'PRIVATE FAMILY SPACE · REAL ACCOUNTS';
  }
  updateFamilyTools(Boolean($('families').value));
  activeFamilyId = $('families').value;
  $('family-sidebar-tools').hidden = !$('families').value;
  if ($('fam-empty-setup')) $('fam-empty-setup').hidden = Boolean($('families').value);
  if (!$('families').value) selectFamilyTab('circle', true, false);
  else {
    setFamilyDrawerOpen(false);
    const familyId = activeFamilyId;
    syncFamilyDestinations(familyId);
    const loaded = await loadFamilyContext(familyId, currentUser);
    if (loaded && target?.familyId === familyId && linkedQuestionId() === target.id && user?.id === currentUser) {
      await openFamilyLocation(target);
    }
  }
}
async function loadFamilyContext(familyId, actor) {
  const current = () => user?.id === actor && $('families').value === familyId;
  await refreshMemories();
  if (!current()) return false;
  await Promise.all([refreshInvestigations(), refreshQuestions(), refreshMembers(), refreshPendingInvites()]);
  if (!current()) return false;
  for (const id of ['family-questions', 'investigations', 'shared-investigations']) $(id).hidden = false;
  await connectLive();
  return true;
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
  const familyId = $('families').value, actor = user?.id;
  if (!familyId || !actor) return;
  const version = ++memberVersion;
  const result = await client.rpc('virasat_family_people', { target_family: familyId });
  if (version !== memberVersion || familyId !== $('families').value || actor !== user?.id) return;
  const members = checked(result);
  const owner = members.some(member => member.user_id === actor && member.is_owner);
  const name = $('family-display-name');
  if (document.activeElement !== name) name.value = user.user_metadata?.family_display_name || '';
  $('family-members').replaceChildren(...members.map(member => {
    const row = document.createElement('p');
    row.id = `person-${member.user_id}`; row.tabIndex = -1;
    row.append(document.createTextNode(`${member.display_name}${member.user_id === actor ? ' (you)' : ''}${member.is_owner ? ' · Family owner' : ''} `));
    if (owner && !member.is_owner) {
      const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Remove access';
      remove.onclick = run(async () => {
        if (!confirm(`Remove ${member.display_name} from this family? They will lose access to its memories and live world.`)) return;
        checked(await client.rpc('virasat_remove_family_member', { target_family: familyId, target_user: member.user_id }));
        clearFamilySearch(); await refreshMembers(); status('Family member access removed.');
      });
      row.append(remove);
    }
    return row;
  }));
  $('member-controls').hidden = !members.length;
}
$('family-name-form').onsubmit = run(async () => {
  const actor = user?.id;
  if (!actor) return;
  const name = $('family-display-name').value.trim();
  const result = checked(await client.auth.updateUser({ data: { family_display_name: name } }));
  if (actor !== user?.id) return;
  user = result.user;
  await refreshMembers();
  status('Your display name was saved.');
});
async function refreshSentInvites() {
  const familyId = $('families').value, actor = user?.id;
  if (!familyId || !actor) return;
  const rows = checked(await client.rpc('virasat_sent_inbox_invitations', { target_family: familyId }));
  if (familyId !== $('families').value || actor !== user?.id) return;
  $('sent-inbox-invites').replaceChildren(...rows.map(invite => {
    const line = document.createElement('p');
    line.textContent = `Invitation for ${invite.email_address} · expires ${new Date(invite.expires_at).toLocaleDateString()} `;
    const revoke = document.createElement('button'); revoke.type = 'button'; revoke.textContent = 'Revoke';
    revoke.onclick = run(async () => {
      checked(await client.rpc('virasat_revoke_inbox_invitation', { target_id: invite.id }));
      await refreshSentInvites(); status('Inbox invitation revoked.');
    });
    line.append(revoke);
    return line;
  }));
}
$('invite-by-email').onsubmit = run(async event => {
  const familyId = $('families').value, button = event.currentTarget.querySelector('button');
  if (button.disabled) return;
  button.disabled = true;
  try {
    checked(await client.rpc('virasat_send_inbox_invitation', { target_family: familyId, email_address: $('invite-email').value.trim() }));
    $('invite-email').value = '';
    status('Eligible accounts receive the invitation in their Virasat inbox.');
    await refreshSentInvites();
  } finally { button.disabled = false; }
});
async function refreshMemories(preserveSelection = false, targetId = null, { more = false, sourceIds = null } = {}) {
  const list = $('memories'), button = $('memories-more'), cursor = more ? memoryCursor : null;
  if (more && (!cursor || button.disabled)) return;
  const selected = new Set(sourceIds ?? (preserveSelection
    ? [...list.querySelectorAll('.investigation-source:checked')].map(input => input.value) : []));
  if (!targetId && ['memory', 'discovery'].includes(familyLocation?.kind)) targetId = familyLocation.id;
  if (!more) clearMemories();
  const requestVersion = memoryVersion, familyId = $('families').value, currentUser = user?.id;
  const current = () => memoryVersion === requestVersion && user?.id === currentUser && $('families').value === familyId;
  const query = () => client.from('virasat_family_memories').select(memoryFields).eq('family_id', familyId);
  const focusMore = document.activeElement === button;
  button.disabled = true;
  try {
    const page = await readLibraryPages(query, { cursor, depth: more ? 1 : memoryDepth });
    if (!current()) return;
    const seen = new Set(accessibleMemories.map(row => row.id));
    const rows = page.rows.filter(row => !seen.has(row.id));
    for (const row of rows) seen.add(row.id);
    if (!more) {
      const missing = [...selected, targetId].filter(id => id && !seen.has(id));
      rows.push(...await readLibraryRowsById(query, 'id', missing));
    }
    if (!current()) return;
    const ids = rows.map(row => row.id);
    const [artwork, photos, discoveries] = await Promise.all([
      readLibraryRowsById(() => client.from('virasat_family_memory_art').select('memory_id,kind,label,color,slot'), 'memory_id', ids),
      readLibraryRowsById(() => client.from('virasat_family_memory_photos').select('memory_id,mime_type,caption'), 'memory_id', ids)
        .catch(() => []), // Older installations can lack the photo table.
      readLibraryRowsById(() => client.from('virasat_family_discoveries').select('memory_id'), 'memory_id', more ? [] : ids.slice(0, 6)),
    ]);
    if (!current()) return;
    accessibleMemories.push(...rows);
    accessibleArtwork.push(...artwork);
    for (const photo of photos) accessiblePhotos.set(photo.memory_id, photo);
    if (!more) worldState.saved = familyMarkers(page.rows, new Set(discoveries.map(row => row.memory_id)), artwork);
    const artById = new Map(artwork.map(art => [art.memory_id, art]));
    const cards = rows.map(row => renderMemoryCard(row, selected.has(row.id), artById.get(row.id)));
    list.append(...cards);
    memoryCursor = page.next;
    memoryDepth = more ? memoryDepth + page.pages : page.pages;
    button.hidden = !memoryCursor;
    if (focusMore && (document.activeElement === document.body || document.activeElement === button)) {
      if (cards.length) focusFamilyItem(cards[0]); else $('refresh-memories').focus();
    }
    updateSelectedSourcesSummary();
    for (const select of document.querySelectorAll('.question-memory-select')) updateQuestionMemoryChoices(select);
  } finally {
    if (current()) button.disabled = false;
  }
}
function renderMemoryCard(row, selected, approvedArt) {
  const article = document.createElement('article'); article.className = 'memory'; article.id = `memory-${row.id}`; article.tabIndex = -1; article.dataset.authorId = row.author_id;
  const pickLabel = document.createElement('label');
  const pick = document.createElement('input'); pick.type = 'checkbox'; pick.className = 'investigation-source'; pick.value = row.id;
  pick.checked = selected;
  pickLabel.append(pick, document.createTextNode(' Include in comparison')); article.append(pickLabel);
  const text = document.createElement('div'); text.textContent = row.content;
  const meta = document.createElement('small'); meta.textContent = `${row.author_id === user.id ? 'Your memory' : 'Family member'} · ${row.audience} · ${new Date(row.created_at).toLocaleDateString()}`;
  article.append(text, meta);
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
      const result = await requestFamilyAI('interpret', { transcript: row.content },
        () => version === memoryVersion && familyId === $('families').value);
      if (!result) return;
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
      const drawPreview = () => { const [,x,y] = artSlots[Number(position.value)]; worldState.draft = [{ id:'family-preview', kind:kind.value, label:name.value || 'Memory', color:color.value, x, y }]; };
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
}
async function selectSavedInvestigationSources(ids) {
  if ($('memories').querySelector('article form')) throw new Error('Finish or cancel the memory edit first.');
  const familyId = $('families').value, actor = user?.id;
  await refreshMemories(false, null, { sourceIds: ids });
  if (familyId !== $('families').value || actor !== user?.id) return;
  const selected = $('memories').querySelectorAll('.investigation-source:checked').length;
  status(selected === ids.length ? 'Sources selected. Compare them when ready.' : 'Some investigation sources are no longer available.');
}
$('auth-form').onsubmit = run(async () => { const data = checked(await client.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value })); await showSession(data.session); status('Signed in.'); });
$('signup').onclick = run(async () => { if (!$('auth-form').reportValidity()) return; const data = checked(await client.auth.signUp({ email: $('email').value.trim(), password: $('password').value })); $('password').value = ''; if (data.session) { await showSession(data.session); status('Account created.'); } else status('Check your email to confirm your account, then return here to sign in.'); });
$('signout').onclick = run(async () => { checked(await client.auth.signOut()); await showSession(null); status('Signed out.'); });
$('create-family').onsubmit = run(async () => { const id = checked(await client.rpc('virasat_create_family', { family_name: $('family-name').value })); $('family-name').value = ''; await switchFamily(id, true); status('Family created.'); });
$('join-family').onsubmit = run(async () => { const id = checked(await client.rpc('virasat_accept_invitation', { invite_token: $('invite-code').value.trim() })); $('invite-code').value = ''; await switchFamily(id, true); status('You joined the family.'); });
function updateFamilyTools(hasFamily) {
  for (const tab of ['memories', 'add', 'investigate']) $('ftab-' + tab).hidden = !hasFamily;
  if ($('fam-destinations')) $('fam-destinations').hidden = !hasFamily;
  if ($('fam-add-place-btn')) $('fam-add-place-btn').hidden = !hasFamily;
  $('family-rail').hidden = !hasFamily;
  document.body.classList.toggle('has-family-rail', hasFamily);
  $('family-search').disabled = !hasFamily;
  $('family-search-all').disabled = !hasFamily;
  if (!hasFamily) $('family-search').value = '';
  $('invite-by-email').closest('.invite-tools').hidden = !hasFamily;
}
async function switchFamily(nextFamily, newlyJoined = false) {
  if (!user || !nextFamily || pendingMemorySave || memorySaveBusy) {
    $('families').value = activeFamilyId;
    return false;
  }
  if (nextFamily === activeFamilyId) return true;
  const familySelect = $('families');
  const actor = user.id;
  familySelect.value = activeFamilyId;
  if (cloudDraft?.dirty && !cloudDraft.conflicted && !(await saveCloudDraft(cloudDraft, Boolean(audioDraft)))) {
    status('Your draft could not be saved. Retry it before switching families.');
    return false;
  }
  if (actor !== user?.id) return false;
  const volatile = cloudDraft?.conflicted || (audioDraft && cloudDraft?.audioBackedUp !== audioDraft) ||
    recorder || captureStarting || photoDraft || questionVoice || $('investigation-title').value.trim() ||
    $('memories').querySelector('article form') ||
    [...document.querySelectorAll('#family-questions form textarea, #investigations .question-form textarea')].some(field => field.value.trim());
  if (volatile && !confirm('Switch families and discard unfinished changes in this tab? Backed-up drafts remain in Saved drafts.')) return false;
  if (newlyJoined || ![...familySelect.options].some(option => option.value === nextFamily)) {
    const families = checked(await client.from('virasat_families').select('id,name').order('created_at'));
    if (actor !== user?.id) return false;
    familySelect.replaceChildren(...families.map(f => new Option(f.name, f.id)));
  }
  if (![...familySelect.options].some(option => option.value === nextFamily)) throw new Error('This family is no longer available.');
  familySelect.value = nextFamily;
  activeFamilyId = nextFamily;
  clearFamilyContext();
  $('fam-empty-setup').hidden = true;
  $('family-content').hidden = false;
  if ($('fam-below-stage')) $('fam-below-stage').hidden = false;
  const nextFamName = $('families').selectedOptions?.[0]?.textContent?.trim();
  if ($('fam-stage-overline')) {
    $('fam-stage-overline').textContent = nextFamName ? `${nextFamName} · PRIVATE FAMILY SPACE` : 'PRIVATE FAMILY SPACE · REAL ACCOUNTS';
  }
  $('family-sidebar-tools').hidden = false;
  updateFamilyTools(true);
  syncFamilyDestinations(nextFamily);
  return loadFamilyContext(nextFamily, actor);
}
$('families').onchange = run(async () => { await switchFamily($('families').value); });
$('refresh-memories').onclick = run(async () => { await refreshMemories(); status('Family memories refreshed.'); });
$('memories-more').onclick = run(() => refreshMemories(true, null, { more: true }));
$('compare-family').onclick = run(async () => {
  const memoryIds = [...document.querySelectorAll('.investigation-source:checked')].map(input => input.value);
  if (memoryIds.length < 2 || memoryIds.length > 6) throw new Error('Select two to six memories to compare.');
  const familyId = $('families').value, version = memoryVersion;
  const session = checked(await client.auth.getSession()).session;
  if (!session) throw new Error('Sign in again to compare memories.');
  $('family-comparison').textContent = 'Comparing perspectives…';
  const response = await fetch('/api/family/historian', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ familyId, memoryIds }) });
  const data = await response.json().catch(() => ({}));
  if (version !== memoryVersion || $('families').value !== familyId) return;
  if (!response.ok) throw new Error(data.error || 'Comparison failed.');
  currentComparison = { familyId, version, memoryIds: [...memoryIds].sort(), comparison: data.comparison, neutralQuestion: data.neutralQuestion };
  $('family-comparison').textContent = `${data.comparison}\n\nQuestion to explore: ${data.neutralQuestion}`;
});
async function refreshInvestigations(target = null) {
  const requestVersion = ++investigationVersion;
  const ownList = $('investigations');
  $('shared-investigations').replaceChildren();
  const familyId = $('families').value, currentUser = user?.id;
  const ownFields = 'id,title,memory_ids,comparison,neutral_question';
  const sharedFields = 'investigation_id,owner_id,title,memory_ids';
  const [ownResult, sharedResult] = await Promise.all([
    client.from('virasat_investigations').select(ownFields).eq('family_id', familyId).order('created_at', { ascending: false }),
    client.from('virasat_shared_investigations').select(sharedFields).eq('family_id', familyId).order('created_at', { ascending: false }),
  ]);
  const rows = checked(ownResult), shared = checked(sharedResult);
  if (target?.kind === 'investigation' && !rows.some(row => row.id === target.id)) {
    const match = checked(await client.from('virasat_investigations').select(ownFields)
      .eq('family_id', familyId).eq('id', target.id).maybeSingle());
    if (match) rows.push(match);
  } else if (target?.kind === 'shared-investigation' && !shared.some(row => row.investigation_id === target.id)) {
    const match = checked(await client.from('virasat_shared_investigations').select(sharedFields)
      .eq('family_id', familyId).eq('investigation_id', target.id).maybeSingle());
    if (match) shared.push(match);
  }
  if (requestVersion !== investigationVersion || !user || user.id !== currentUser || $('families').value !== familyId) return;
  // Move each open composer so typed text, selection and pending submissions survive a refresh.
  const focused = ownList.contains(document.activeElement) && document.activeElement.closest('.question-form')
    ? document.activeElement : null;
  const cards = rows.map(investigation => {
    const item = document.createElement('div'); item.tabIndex = -1;
    item.id = investigation.id ? `investigation-${investigation.id}` : `shared-investigation-${investigation.investigation_id}`;
    const title = document.createElement('span'); title.textContent = investigation.title + ' ';
    const open = document.createElement('button'); open.type = 'button'; open.textContent = 'Select sources';
    open.onclick = run(() => selectSavedInvestigationSources(investigation.memory_ids));
    const saveResult = document.createElement('button'); saveResult.type = 'button'; saveResult.textContent = 'Save current AI result';
    saveResult.onclick = run(async () => {
      const result = currentComparison;
      if (!result || result.familyId !== familyId || result.version !== memoryVersion || JSON.stringify(result.memoryIds) !== JSON.stringify([...investigation.memory_ids].sort())) throw new Error('Compare this investigation’s sources first.');
      const current = () => user?.id === currentUser && $('families').value === familyId;
      const saved = await saveInvestigationComparison(client, investigation, result);
      if (!current()) return;
      if (!saved && currentComparison === result) currentComparison = null;
      await refreshInvestigations();
      if (current()) status(saved ? 'AI result saved to this investigation.' : 'This investigation changed or is unavailable. Compare its current sources before saving.');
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
    item.append(title, open, saveResult, share, ask, remove, resultText);
    const composer = $(item.id)?.querySelector('.question-form');
    if (composer) item.append(composer);
    return item;
  });
  ownList.replaceChildren(...cards);
  if (focused?.isConnected) focused.focus({ preventScroll: true });
  for (const investigation of shared) {
    const item = document.createElement('div'); item.tabIndex = -1;
    item.id = investigation.id ? `investigation-${investigation.id}` : `shared-investigation-${investigation.investigation_id}`;
    const title = document.createElement('span'); title.textContent = investigation.title + ' ';
    const open = document.createElement('button'); open.type = 'button'; open.textContent = 'Select shared sources';
    open.onclick = run(() => selectSavedInvestigationSources(investigation.memory_ids));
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
async function refreshQuestions(targetId = null, { more = false } = {}) {
  // Preserve an in-progress recording or reviewed draft during live refreshes.
  if (questionVoice && !more) return false;
  const list = $('family-questions'), button = $('questions-more'), cursor = more ? questionCursor : null;
  if (more && (!cursor || button.disabled || list.hidden)) return false;
  const version = more ? questionVersion : ++questionVersion, familyId = $('families').value, userId = user?.id;
  const current = () => version === questionVersion && familyId === $('families').value && user?.id === userId;
  const makeQuery = () => familyQuestionQuery(client, familyId);
  const focusMore = document.activeElement === button;
  if (!targetId && familyLocation?.kind === 'question') targetId = familyLocation.id;
  button.disabled = true;
  try {
    const page = await readLibraryPages(makeQuery, { cursor, depth: more ? 1 : questionDepth, pageSize: questionPageSize });
    if (!current()) return false;
    const questions = more ? page.rows.filter(question => !$(`question-${question.id}`)) : page.rows;
    if (!more && targetId && !questions.some(question => question.id === targetId)) {
      const match = checked(await makeQuery().eq('id', targetId).maybeSingle());
      if (match) questions.push(match);
    }
    const threads = await Promise.all(questions.map(question =>
      readQuestionReplies(client, question, { depth: replyDepth.get(question.id) || 1 })));
    if (!current() || (questionVoice && !more)) return false;
    // Capture after the fetch so a refresh preserves typing and current selections.
    const previous = new Map([...list.querySelectorAll('article[id^="question-"]')]
      .map(article => [article.id, {
        text: article.querySelector('form textarea')?.value || '',
        recording: article.querySelector('.question-memory-select')?.value || '',
      }]));
    const cards = questions.map((question, index) => {
      replyDepth.set(question.id, threads[index].pages);
      return renderQuestionCard(question, threads[index], familyId, userId, previous.get(`question-${question.id}`));
    });
    if (more) list.append(...cards); else list.replaceChildren(...cards);
    questionCursor = page.next;
    questionDepth = more ? questionDepth + page.pages : page.pages;
    button.hidden = !questionCursor;
    if (focusMore && (document.activeElement === document.body || document.activeElement === button)) {
      if (cards.length) focusFamilyItem(cards[0]); else $('refresh-questions').focus();
    }
    return true;
  } catch {
    if (current()) status('Could not load questions. Your current replies are still here.');
    return false;
  } finally {
    if (current()) button.disabled = false;
  }
}
function updateQuestionMemoryChoices(select, selection = select.value) {
  select.replaceChildren(new Option('Choose a saved memory with a recording', ''));
  for (const memory of accessibleMemories.filter(memory => memory.author_id === user?.id)) {
    select.add(new Option(`${memory.content.slice(0, 100)} · ${memory.audience}`, memory.id));
  }
  if ([...select.options].some(option => option.value === selection)) select.value = selection;
}
function renderQuestionCard(q, thread, familyId, userId, pendingReply) {
  const article = document.createElement('article'); article.className = 'memory'; article.id = `question-${q.id}`; article.tabIndex = -1;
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
      const data = await response.json().catch(() => ({}));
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
  function renderReply(r) {
    const memory = r.memory;
    const item = document.createElement('div');
    item.dataset.replyId = r.id; item.tabIndex = -1;
    const entry = document.createElement('p'); entry.textContent = `${memory.author_id === userId ? 'Your reply' : 'Family reply'}: ${memory.content}`; item.append(entry);
    const play = document.createElement('button'); play.type = 'button'; play.textContent = 'Play reply recording';
    const replyAudio = document.createElement('audio'); replyAudio.controls = true; replyAudio.hidden = true;
    play.onclick = run(async () => {
      if (shell.isSoundOff()) {
        showToast('Sound is off — click Sound off toggle to enable playback.');
        return;
      }
      const recording = checked(await client.from('virasat_voice_recordings').select('audio_base64,mime_type').eq('memory_id', r.memory_id).maybeSingle());
      if (familyId !== $('families').value || user?.id !== userId || !item.isConnected) return;
      if (!recording) throw new Error('This reply has no recording, or it is no longer available.');
      replyAudio.src = `data:${recording.mime_type};base64,${recording.audio_base64}`; replyAudio.hidden = false;
      activeSpokenAudio = replyAudio;
      await replyAudio.play();
    });
    item.append(play, replyAudio);
    if (q.asked_by === userId) {
      const add = document.createElement('button'); add.type = 'button'; add.textContent = 'Add reply to investigation';
      add.onclick = run(async () => { checked(await client.rpc('virasat_add_reply_source', { target_question: q.id, target_reply: r.id })); await refreshInvestigations(); status('Reply added. Select sources and compare again; the previous AI result was cleared.'); });
      item.append(add);
    }
    return item;
  }
  let replyCursor = thread.next;
  const replies = document.createElement('div');
  const older = document.createElement('button'); older.type = 'button'; older.textContent = 'Load older replies';
  older.hidden = !replyCursor;
  replies.append(...thread.rows.filter(row => row.memory).reverse().map(renderReply));
  older.onclick = run(async () => {
    if (!replyCursor || older.disabled) return;
    const version = questionVersion, restoreFocus = document.activeElement === older;
    older.disabled = true;
    try {
      const page = await readQuestionReplies(client, q, { cursor: replyCursor });
      if (version !== questionVersion || !article.isConnected || user?.id !== userId || $('families').value !== familyId) return;
      const seen = new Set([...replies.children].map(item => item.dataset.replyId));
      const cards = page.rows.filter(row => row.memory && !seen.has(row.id)).reverse().map(renderReply);
      replies.prepend(...cards);
      replyDepth.set(q.id, (replyDepth.get(q.id) || 1) + page.pages);
      replyCursor = page.next;
      older.hidden = !replyCursor;
      if (restoreFocus && (document.activeElement === document.body || document.activeElement === older)) {
        focusFamilyItem(cards.at(-1) || replies.firstElementChild || article);
      }
    } finally { older.disabled = false; }
  });
  article.append(older, replies);
  const form = document.createElement('form');
  const label = document.createElement('label'); label.textContent = 'Your reply, visible to this family';
  const field = document.createElement('textarea'); field.required = true; field.maxLength = 10000;
  field.value = pendingReply?.text || ''; label.append(field);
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
      const data = await response.json().catch(() => ({}));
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
    field.value = '';
    await refreshMemories(); await refreshQuestions(); status('Reply shared as your family memory.');
  });
  article.append(form);
  const attachForm = document.createElement('form');
  const attachLabel = document.createElement('label'); attachLabel.textContent = 'Attach one of your existing recordings';
  const attachSelect = document.createElement('select');
  attachSelect.className = 'question-memory-select';
  updateQuestionMemoryChoices(attachSelect, pendingReply?.recording);
  attachLabel.append(attachSelect);
  const attachButton = document.createElement('button'); attachButton.textContent = 'Share recording as reply';
  const attachNote = document.createElement('small'); attachNote.textContent = 'Load older memories in the Memories tab to find earlier recordings. Sharing makes the audio and transcript visible to this family.';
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
}
$('refresh-questions').onclick = run(async () => {
  await refreshMemories(true);
  if (await refreshQuestions()) status('Family questions refreshed.');
});
$('questions-more').onclick = run(() => refreshQuestions(null, { more: true }));
$('save-investigation').onclick = run(async () => {
  const memoryIds = [...document.querySelectorAll('.investigation-source:checked')].map(input => input.value);
  const title = $('investigation-title').value.trim();
  if (!title || memoryIds.length < 2 || memoryIds.length > 6) throw new Error('Enter a title and select two to six memories.');
  checked(await client.from('virasat_investigations').insert({ family_id: $('families').value, owner_id: user.id, title, memory_ids: memoryIds }));
  $('investigation-title').value = ''; await refreshInvestigations(); status('Investigation sources saved to your account.');
});
$('invite').onclick = run(async () => { const token = checked(await client.rpc('virasat_create_invitation', { target_family: $('families').value })); $('invite-result').textContent = `Share privately: ${token} (one use, expires in seven days). Anyone with this code who signs in can join this family.`; await refreshPendingInvites(); });
const artSlots = [
  ['Left', 116, 162], ['Centre left', 168, 166], ['Centre right', 252, 162],
  ['Right', 284, 186], ['Lower left', 146, 204], ['Lower centre', 228, 205],
];
for (const [value, item] of Object.entries(catalog)) $('voice-art-kind').add(new Option(item.label, value));
$('voice-art-color').add(new Option('Unspecified', ''));
for (const color of Object.keys(colors)) $('voice-art-color').add(new Option(color, color));
artSlots.forEach(([label], index) => $('voice-art-slot').add(new Option(label, String(index))));

function studioAction(action) {
  return async event => {
    event.preventDefault();
    try { await action(event); }
    catch (error) { $('voice-notice').textContent = error.message || 'Try again to continue.'; }
  };
}
async function requestFamilyAI(endpoint, body, current) {
  const session = checked(await client.auth.getSession()).session;
  if (!session || session.user.id !== user?.id) throw new Error('Sign in again to continue.');
  if (!current()) return null;
  const response = await fetch(`/api/family/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!current()) return null;
  if (!response.ok) throw new Error(data.error || 'AI request failed. Your recording remains in review.');
  return data;
}
$('voice-record').onclick = () => {
  $('voice-transcript').value = $('memory').value;
  if (!$('voice-studio').open) $('voice-studio').showModal();
  $(audioDraft ? 'voice-review-heading' : 'voice-capture').focus();
};
$('voice-close').onclick = closeVoiceStudio;
$('voice-studio').addEventListener('cancel', event => { event.preventDefault(); closeVoiceStudio(); });
$('voice-studio').addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault();
});
$('voice-continue').onclick = () => { closeVoiceStudio(); $('audience').focus(); };

function separateBackedUpTake() {
  if (!cloudDraft?.audioAttempted && !cloudDraft?.audioBackedUp) return;
  clearTimeout(cloudDraftTimer); cloudDraftTimer = null; cloudDraft = null;
  $('cloud-draft-status').textContent = 'The previous take remains in Saved drafts. This edit will use a new draft.';
  scheduleCloudDraft();
}
$('voice-capture').onclick = studioAction(async () => {
  if (recorder && ['recording', 'paused'].includes(recorder.state)) { recorder.stop(); return; }
  if (captureStarting) return;
  if (audioDraft && !confirm('Record a new take? A previous private backup will stay in Saved drafts.')) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Microphone capture requires a supported browser and a secure connection.');
  const mime = ['audio/webm', 'audio/ogg', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type));
  if (!mime) throw new Error('This browser cannot record a supported audio format.');
  const generation = recordingGeneration;
  captureStarting = true;
  $('voice-capture').disabled = true;
  $('voice-notice').textContent = 'Waiting for microphone permission…';
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (error) {
    if (generation !== recordingGeneration) return;
    throw new Error(error.name === 'NotAllowedError' ? 'Microphone access was denied. Allow it in your browser and try again.' : 'The microphone is unavailable. Check your input and try again.');
  } finally {
    if (generation === recordingGeneration) { captureStarting = false; $('voice-capture').disabled = false; }
  }
  if (generation !== recordingGeneration || !$('voice-studio').open || !user) {
    stream.getTracks().forEach(track => track.stop());
    return;
  }

  let next;
  try { next = new MediaRecorder(stream, { mimeType: mime }); }
  catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
  separateBackedUpTake(); clearRecording();
  const take = recordingGeneration, chunks = [];
  recorderStream = stream; recorder = next;
  let interrupted = false;
  next.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  next.onerror = () => { interrupted = true; };
  stream.getAudioTracks().forEach(track => track.addEventListener('ended', () => {
    interrupted = true;
    if (next.state !== 'inactive') next.stop();
  }));
  next.onstop = () => {
    stream.getTracks().forEach(track => track.stop());
    if (take !== recordingGeneration) return;
    clearInterval(recordTimer);
    recorder = null; recorderStream = null;
    $('voice-pause').hidden = true; $('voice-timer').hidden = true;
    const blob = new Blob(chunks, { type: mime });
    if (!blob.size || blob.size > 4000000) {
      clearRecording();
      $('voice-notice').textContent = 'No usable recording was captured. Try a new take under 4 MB.';
      return;
    }
    showVoiceReview(blob);
    if (interrupted) $('voice-notice').textContent = 'The microphone was interrupted. Review the audio that was captured.';
    queueVoiceBackup();
  };
  try { next.start(); }
  catch (error) { clearRecording(); throw error; }
  $('voice-preview').pause();
  $('voice-stage').dataset.phase = 'recording';
  $('voice-capture').textContent = 'Finish recording';
  $('voice-notice').textContent = 'Microphone is recording.';
  $('voice-pause').hidden = false; $('voice-timer').hidden = false;
  $('voice-timer').textContent = '00:00 / 00:30';
  recordedMs = 0; recordingStarted = performance.now();
  recordTimer = setInterval(() => {
    if (take !== recordingGeneration || !recorder) return;
    const elapsed = recordedMs + (next.state === 'recording' ? performance.now() - recordingStarted : 0);
    $('voice-timer').textContent = `00:${String(Math.min(30, Math.floor(elapsed / 1000))).padStart(2, '0')} / 00:30`;
    if (elapsed >= 29500 && next.state === 'recording') next.stop();
  }, 200);
});
$('voice-pause').onclick = studioAction(async () => {
  if (recorder?.state === 'recording') {
    recordedMs += performance.now() - recordingStarted;
    recorder.pause(); $('voice-pause').textContent = 'Resume';
    $('voice-stage').dataset.phase = 'paused';
    $('voice-notice').textContent = 'Recording paused.';
  } else if (recorder?.state === 'paused') {
    recorder.resume(); recordingStarted = performance.now(); $('voice-pause').textContent = 'Pause';
    $('voice-stage').dataset.phase = 'recording';
    $('voice-notice').textContent = 'Microphone is recording.';
  }
});

function queueVoiceBackup() {
  const blob = audioDraft, generation = recordingGeneration, authorId = user?.id, familyId = $('families').value;
  if (!blob || !authorId || !familyId || pendingMemorySave || cloudDraft?.audioBackedUp === blob) return;
  $('voice-backup').hidden = true;
  if (voiceBackupPreference !== true) {
    $('voice-draft-feedback').textContent = 'This recording is in this tab. Set automatic backup in Private drafts.';
    return;
  }
  if (backupOperation?.blob === blob && backupOperation.state === cloudDraft) return backupOperation.promise;
  const state = ensureCloudDraft();
  const current = () => audioDraft === blob && generation === recordingGeneration &&
    cloudDraft === state && user?.id === authorId && $('families').value === familyId;
  const operation = { blob, state };
  backupOperation = operation;
  operation.promise = (async () => {
    $('voice-draft-feedback').textContent = 'Backing up this recording privately…';
    clearTimeout(cloudDraftTimer); cloudDraftTimer = null;
    try {
      if (!(await saveCloudDraft(state, true))) throw new Error('Save the private draft and retry.');
      if (await readVoiceBackupPreference(client, authorId) !== true) {
        if (current()) { voiceBackupPreference = false; $('voice-draft-feedback').textContent = 'Voice backup is off. Your recording remains in this tab.'; }
        return;
      }
      const encoded = await blobBase64(blob);
      const uploaded = await state.writer.withRevision(async revision => {
        if (!current() || voiceBackupPreference !== true) return false;
        state.audioAttempted = true;
        await savePrivateDraftAudio(client, state.id, revision, encoded, blob.type);
        return true;
      });
      if (!uploaded || !current()) return;
      state.audioBackedUp = blob;
      $('voice-draft-feedback').textContent = 'Recording backed up privately.';
    } catch (error) {
      if (!current()) return;
      if (error.code === 'PVD01') {
        state.conflicted = true;
        $('cloud-draft-fork').hidden = false;
        $('voice-draft-feedback').textContent = 'This draft changed elsewhere. Close the studio and save your edits as a new draft.';
      } else if (error.code === 'PVD02') {
        $('voice-draft-feedback').textContent = 'Voice backup is off. Your recording remains in this tab.';
        refreshVoiceBackupPreference();
      } else {
        $('voice-draft-feedback').textContent = 'Private backup failed. Your recording remains in this tab.';
        $('voice-backup').hidden = false;
      }
    } finally {
      if (backupOperation === operation) backupOperation = null;
    }
  })();
  return operation.promise;
}
$('voice-backup').onclick = async () => {
  if (voiceBackupPreference === null) await refreshVoiceBackupPreference();
  await queueVoiceBackup();
};
window.addEventListener('online', () => {
  if (audioDraft && voiceBackupPreference === true) queueVoiceBackup();
  else if (cloudDraft?.dirty && !cloudDraft.conflicted && !pendingMemorySave) saveCloudDraft(cloudDraft);
});
window.addEventListener('beforeunload', event => {
  const volatileDraft = captureStarting || recorder || photoDraft || cloudDraft?.dirty ||
    (audioDraft && cloudDraft?.audioBackedUp !== audioDraft) || pendingMemorySave;
  if (volatileDraft) { event.preventDefault(); event.returnValue = ''; }
});
$('voice-discard').onclick = () => {
  if (!confirm('Discard this take? A previous private backup will stay in Saved drafts.')) return;
  separateBackedUpTake();
  clearRecording();
  $('voice-capture').focus();
};
$('voice-transcribe').onclick = studioAction(async () => {
  const blob = audioDraft, generation = recordingGeneration, previous = $('memory').value;
  if (!blob || (previous.trim() && !confirm('Replace the current transcript with Sarvam’s transcription?'))) return;
  const button = $('voice-transcribe');
  button.disabled = true;
  $('voice-notice').textContent = 'Sending the recording to Sarvam for transcription…';
  try {
    const current = () => blob === audioDraft && generation === recordingGeneration && !pendingMemorySave;
    const audioBase64 = await blobBase64(blob);
    const result = await requestFamilyAI('transcribe', { audioBase64, mimeType: blob.type }, current);
    if (!result) return;
    if ($('memory').value !== previous) throw new Error('The transcript changed during transcription. Your edits were kept.');
    if (result.transcript) updateDraftTranscript(result.transcript);
    $('voice-notice').textContent = result.transcript ? 'Review and correct the transcript.' : 'No speech detected. You can enter the transcript yourself.';
    if ($('voice-studio').open) $('voice-transcript').focus();
  } finally { if (generation === recordingGeneration) button.disabled = false; }
});
function readVoiceArt() {
  return { kind: $('voice-art-kind').value, label: $('voice-art-label').value.trim(),
    color: $('voice-art-color').value, slot: Number($('voice-art-slot').value) };
}
function drawVoiceArt() {
  voiceArt = null;
  $('save-memory').textContent = 'Save memory';
  $('voice-summary').textContent = 'Recording ready for review.';
  const item = readVoiceArt(), [position, x, y] = artSlots[item.slot];
  const label = item.label || 'Memory';
  $('voice-art-map').setAttribute('aria-label', `${label}, ${position.toLowerCase()}, in the private courtyard preview`);
  drawCourtyardPreview($('voice-art-map'), { ...item, label, x, y });
}
function selectVoiceSuggestion() {
  const item = voiceSuggestions[Number($('voice-art-suggestion').value)];
  if (!item) return;
  $('voice-art-kind').value = item.kind;
  $('voice-art-label').value = item.label;
  $('voice-art-color').value = item.color || '';
  drawVoiceArt();
}
$('voice-art-suggestion').onchange = selectVoiceSuggestion;
for (const key of ['kind', 'label', 'color', 'slot']) $('voice-art-' + key).oninput = drawVoiceArt;
$('voice-art-cancel').onclick = () => { clearVoiceArt(); $('voice-propose').focus(); };
$('voice-art-approve').onclick = studioAction(async () => {
  const item = readVoiceArt();
  if (!item.label) { $('voice-art-label').focus(); throw new Error('Enter a label for the discovery.'); }
  voiceArt = item;
  $('voice-notice').textContent = 'Discovery approved for this draft. It will appear when you save the memory.';
  $('voice-summary').textContent = `Recording and approved discovery · ${item.label}`;
  $('save-memory').textContent = 'Save memory and discovery';
  $('voice-continue').focus();
});
$('voice-propose').onclick = studioAction(async () => {
  const transcript = $('memory').value.trim(), blob = audioDraft, request = ++voiceArtRequest;
  if (!blob || !transcript || transcript.length > 4000) throw new Error('Add a transcript of 1–4,000 characters first.');
  if (!confirm('Send this transcript to Sarvam to suggest a courtyard object?')) return;
  const button = $('voice-propose');
  button.disabled = true;
  $('voice-notice').textContent = 'Preparing your private courtyard preview…';
  try {
    const result = await requestFamilyAI('interpret', { transcript }, () =>
      request === voiceArtRequest && blob === audioDraft && !pendingMemorySave);
    if (!result) return;
    if (!result.objects?.length) throw new Error('No object was found. Adjust the transcript and try again.');
    voiceSuggestions = result.objects;
    $('voice-art-suggestion').replaceChildren(...voiceSuggestions.map((item, index) => new Option(item.label, index)));
    $('voice-art-preview').hidden = false;
    selectVoiceSuggestion();
    $('voice-notice').textContent = 'Review the object, label, colour and position before approving.';
    $('voice-art-suggestion').focus();
  } finally { if (request === voiceArtRequest) button.disabled = false; }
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
function setMemorySaveLock(locked) {
  $('create-memory').querySelectorAll('input,textarea,select,button').forEach(control => { control.disabled = locked; });
  $('families').disabled = locked;
  $('memory-save-retry').hidden = !locked;
}
async function prepareMemorySave(draft, current) {
  clearTimeout(cloudDraftTimer); cloudDraftTimer = null;
  await backupOperation?.promise;
  if (!current()) return false;

  const previous = memoryPublication.submitted;
  const checkPrevious = () => previous && isFamilyMemoryPublished(client, draft);
  let published = await checkPrevious();
  if (!current()) return false;
  const state = cloudDraft;
  if (!published && state) {
    const saved = await saveCloudDraft(state, true);
    if (!current()) return false;
    if (!saved) {
      if (!state.conflicted) throw new Error('Private draft save failed. Your edits remain in this tab.');
      // The earlier request can delete its draft between our lookup and this write.
      published = await checkPrevious();
      if (!current()) return false;
      if (!published) throw Object.assign(new Error('Save your edits as a new draft before publishing.'), { code: 'PVD01' });
    }
    if (!published) {
      draft.cloudId = state.id;
      draft.revision = state.writer.getRevision();
    }
  }
  if (published) {
    draft.cloudId = previous.cloudId;
    draft.revision = previous.revision;
  }
  draft.prepared = true;
  return true;
}
async function retryMemorySave() {
  const draft = pendingMemorySave;
  if (!draft || memorySaveBusy) return;
  const current = () => pendingMemorySave === draft && user?.id === draft.authorId && $('families').value === draft.familyId;
  if (!current()) return;
  memorySaveBusy = true;
  $('retry-memory-save').disabled = true; $('discard-memory-retry').disabled = true;
  $('memory-save-retry').hidden = true;
  status('Saving your reviewed memory…');
  try {
    if (!draft.prepared && !(await prepareMemorySave(draft, current))) return;
    if (!current()) return;
    memoryPublication.submitted = { cloudId: draft.cloudId, revision: draft.revision };
    await publishFamilyMemory(client, draft, blobBase64);
    if (!current()) return;
    pendingMemorySave = null; memoryPublication = null; setMemorySaveLock(false);
    resetCloudDraft();
    $('memory').value = ''; $('audience').value = 'private'; closeVoiceStudio(); clearRecording(); clearPhotoDraft();
    status(draft.art ? 'Memory and discovery saved. Your private draft was cleared.' : 'Memory saved. Your private draft was cleared.');
    await refreshMemories().catch(() => status('Memory saved. Refresh the library to see it.'));
  } catch (error) {
    if (!current()) return;
    if (error.code === 'PVD03') {
      pendingMemorySave = null; memoryPublication = null; setMemorySaveLock(false);
      if (cloudDraft?.id === draft.cloudId) resetCloudDraft();
      scheduleCloudDraft();
      queueVoiceBackup();
      $('memory').focus();
      status('The previous version was saved in Memories. Your current edits are still in the editor.');
      await refreshMemories(true).catch(() => {});
    } else if (error.code === 'PVD01') {
      pendingMemorySave = null; memoryPublication = null; setMemorySaveLock(false);
      if (cloudDraft) { cloudDraft.conflicted = true; $('cloud-draft-fork').hidden = false; }
      status('This draft changed elsewhere. Save your edits as a new draft to keep both versions.');
    } else {
      $('memory-save-retry').hidden = false;
      status(`Save could not be confirmed. ${error.message || 'Connection interrupted.'}`);
    }
  } finally {
    memorySaveBusy = false;
    $('retry-memory-save').disabled = false; $('discard-memory-retry').disabled = false;
  }
}
$('retry-memory-save').onclick = run(retryMemorySave);
$('discard-memory-retry').onclick = () => {
  if (memorySaveBusy || !pendingMemorySave) return;
  pendingMemorySave = null; setMemorySaveLock(false);
  $('memory').focus();
  status(memoryPublication?.submitted
    ? 'Your memory is in the editor. Save again when connected to check the previous attempt.'
    : 'Your memory is still in the editor.');
};
$('create-memory').onsubmit = run(async () => {
  if ($('voice-studio').open || captureStarting || recorder) throw new Error('Finish reviewing the recording before saving.');
  if (!user || !$('families').value || pendingMemorySave || memorySaveBusy) return;
  const snapshot = cloudSnapshot();
  if (!snapshot.content.trim()) { $('memory').focus(); throw new Error('Enter a transcript or memory.'); }
  if (snapshot.audience === 'family' && !confirm(`Share this reviewed memory${voiceArt ? ' and its discovery' : ''} with your selected family?`)) return;
  memoryPublication ??= { id: crypto.randomUUID(), submitted: null };
  pendingMemorySave = { ...snapshot, id: memoryPublication.id, familyId: $('families').value, authorId: user.id,
    cloudId: null, revision: null, audio: audioDraft, photo: photoDraft, art: voiceArt };
  setMemorySaveLock(true);
  await retryMemorySave();
});
if (client) {
  client.auth.onAuthStateChange((event, session) => {
    if (event !== 'INITIAL_SESSION') setTimeout(() => showSession(session).catch(error => status(error.message)), 0);
  });
  client.auth.getSession()
    .then(({ data, error }) => { if (error) throw error; return showSession(data.session); })
    .catch(error => status(error.message))
    .finally(() => { $('signin').disabled = false; $('signup').disabled = false; });
}

