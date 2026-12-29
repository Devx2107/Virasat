import { arrange, blockReason, canPlace, catalog, colors, exampleObjects, exampleText, findNearbyClearSpot, matchPrevious, normalizeObjects } from './model.js';
import { createWorld, WIDTH, HEIGHT } from './world.js';
import { listen } from './mic.js';
import { languages, languageCode } from './languages.js';
import { spriteToDataUrl } from './pixel-art.js';
import { initShell, connectDemoWorld, escapeHtml, blobToBase64, showToast, speakText } from './shell.js';

const $ = id => document.getElementById(id);
const urlParams = new URLSearchParams(location.search);

function detectInitialScene() {
  if (location.pathname === '/station') return 'station';
  if (location.pathname === '/lahore') return 'lahore';
  if (location.pathname === '/kitchen') return 'kitchen';
  if (location.pathname === '/ghat') return 'ghat';
  if (location.pathname === '/terrace') return 'terrace';
  if (location.pathname === '/veranda') return 'veranda';
  if (location.pathname === '/orchard') return 'orchard';
  const place = urlParams.get('place');
  if (place && /^place-[a-f0-9-]+$/i.test(place)) return place;
  const param = urlParams.get('scene');
  return ['station', 'lahore', 'kitchen', 'ghat', 'terrace', 'veranda', 'orchard'].includes(param) ? param : 'courtyard';
}

let viewerId = urlParams.get('as') || 'ananya';
const state = {
  mode: 'explore',
  scene: detectInitialScene(),
  era: 'twilight',
  viewerColor: '#607e72',
  draft: [],
  saved: [],
  peers: [],
  destinations: [],
  selected: null,
  inspectedId: null,
  suggestion: null,
  reducedMotion: false,
  soundOff: false,
  shutterColor: '',
};

let snapshot = null;
let inspectedItem = null;
let evidenceTranslation = null;
let translationRevision = 0;
let selectedShutterVersionId = null;

for (const [code, name] of languages) $('ev-language').add(new Option(name, code));

const undo = [];
let keyReady = false;
let recording = null;
let connecting = false;
let finishing = false;
let pending = false;
let version = 0;
let requestController = null;
let sourceAudio = null;
let draftOrigin = '';
let drag = null;
let noticeTimer = null;
let currentAudioUrl = '';
let draftAudioUrl = '';
let appliedTranscript = '';
let recordedTranscript = '';
let recordedSegments = [];
let language = '';
let pendingQuestion = '';
let lastTimingMs = null;
let lastNearbyId = '';
let lastPortalKey = '';
let currentPortal = null;
let pendingMemoryHash = '';
let pendingHashTab = '';

function parseHashDeepLink() {
  const h = location.hash || '';
  if (h.startsWith('#memory=')) {
    pendingMemoryHash = decodeURIComponent(h.slice('#memory='.length));
  } else if (h === '#photos') {
    pendingHashTab = 'photos';
  } else if (h === '#guide') {
    pendingHashTab = 'guide';
  }
}
parseHashDeepLink();

const blockLabels = {
  doorway: 'the doorway path',
  gate: 'the gate entrance',
  well: 'the stone well',
  player: 'where you are standing',
  wall: 'the courtyard wall',
  object: 'another object',
};
const sceneTitles = {
  courtyard: 'The ancestral home',
  station: 'Neighbourhood station',
  lahore: 'Fabric Shop',
  kitchen: 'Nani’s Rasoi · Kitchen',
  ghat: 'River ghat · Evening aarti',
  terrace: 'Chhat · Rooftop terrace',
  veranda: 'Baithak · Living room',
  orchard: 'Bagh · Mango orchard',
};
const sceneNotes = {
  courtyard: 'Walk to the gate to visit Station.',
  station: 'Walk right for Shop, left for home.',
  lahore: 'Enter either gate for Courtyard or Rasoi.',
  kitchen: 'Bubbling chai & warm mornings.',
  ghat: 'Click the boat to sail the river.',
  terrace: 'String lights, evening breeze & stars.',
  veranda: 'Terrazzo floors, diwan & radio tunes.',
  orchard: 'Mango shade & afternoon breezes.',
};

$('scene-title').textContent = sceneTitles[state.scene] || sceneTitles.courtyard;
$('scene-note').textContent = sceneNotes[state.scene] || sceneNotes.courtyard;

// Guided 5-step first-time journey state
const journey = { sample: false, explore: false, question: false, invite: false, reply: false };
const journeyHints = {
  sample: 'New here? Click <strong>1 · Place a memory</strong> to watch Dadi’s neem tree appear in the courtyard.',
  explore: 'Walk with <strong>WASD / Arrows</strong> to a glowing gold clue (or open Studio → Memories) and press <strong>E</strong>.',
  question: 'Click <strong>3 · Follow a clue</strong> to see how Virasat turns a hearsay story into a gentle question.',
  invite: 'Open the private link in <strong>4 · Ask a relative</strong> in a second tab and send a reply.',
  reply: 'Waiting for your relative’s words — reply in the invite tab to watch it arrive here.',
  complete: '<strong>You’ve walked the whole path!</strong> Open Menu → Viewing as Mausi to see private memories stay hidden, or visit <a href="/family">Family space ↗</a>.',
};

function updateJourney() {
  if (!document.getElementById('journey-steps')) return;
  const hasReply = (snapshot?.invitations || []).some(i => (i.replies || []).length > 0);
  if (hasReply) journey.reply = true;
  const order = ['sample', 'explore', 'question', 'invite', 'reply'];
  const next = order.find(k => !journey[k]) || null;
  document.querySelectorAll('.j-step').forEach(btn => {
    const key = btn.dataset.jstep;
    btn.dataset.state = journey[key] ? 'done' : (key === next ? 'next' : '');
    const badge = btn.querySelector('span');
    if (badge) badge.textContent = journey[key] ? '✓' : String(order.indexOf(key) + 1);
  });
  $('journey-next').innerHTML = next ? journeyHints[next] : journeyHints.complete;
}

document.querySelectorAll('.j-step').forEach(btn => {
  btn.addEventListener('click', () => {
    const k = btn.dataset.jstep;
    if (k === 'sample') {
      selectTab('journal');
      setJournalView('record');
      $('example')?.click();
    } else if (k === 'explore') {
      setDrawerOpen(false);
      $('map')?.focus();
      toast('Use WASD, Arrow keys, or tap to reach a gold marker, then press E.');
    } else if (k === 'question') {
      selectTab('guide');
      $('guide-example')?.click();
      journey.question = true;
      updateJourney();
    } else if (k === 'invite') {
      selectTab('invite');
      journey.invite = true;
      updateJourney();
    } else if (k === 'reply') {
      selectTab('invite');
    }
  });
});

function feedback(message, error = false) {
  $('feedback').textContent = message;
  $('feedback').dataset.error = String(error);
}

function showQuestion(text) {
  pendingQuestion = text || '';
  $('question').textContent = pendingQuestion ? `Follow-up: ${pendingQuestion}` : '';
  $('question').hidden = !pendingQuestion;
}

function setSuggestion(next) {
  state.suggestion = next;
  if (!next) {
    $('suggestion-box').hidden = true;
    return;
  }
  $('suggestion-text').textContent = `Can’t block ${blockLabels[next.reason] || 'that spot'}. Kept the previous position — move ${next.label} to a nearby clear spot?`;
  $('suggestion-box').hidden = false;
}

function setDraftAudio(blob) {
  if (draftAudioUrl) URL.revokeObjectURL(draftAudioUrl);
  draftAudioUrl = blob ? URL.createObjectURL(blob) : '';
  $('draft-audio').hidden = !draftAudioUrl;
  $('dictate-row').hidden = !draftAudioUrl;
  $('dictate-status').textContent = '';
  if (draftAudioUrl) $('draft-audio').src = draftAudioUrl;
  else {
    $('draft-audio').removeAttribute('src');
    $('draft-audio').load();
  }
}

function toast(message) {
  if (!message) return;
  showToast(message);
}

function showCanvasNotice(message) {
  if (!message) return;
  clearTimeout(noticeTimer);
  $('listen-hint').hidden = true;
  $('notice').textContent = message;
  $('notice').hidden = false;
  noticeTimer = setTimeout(() => {
    $('notice').hidden = true;
    lastNearbyId = '';
  }, 4100);
}

// Docked Courtyard Studio drawer & Journal sub-view state
let drawerOpen = false;
let journalView = 'record';

function setDrawerOpen(open) {
  drawerOpen = Boolean(open);
  const layout = $('app-layout');
  const drawer = $('workspace-drawer');
  const btn = $('drawer-toggle');
  const quickBtn = $('quick-tools');
  if (layout) layout.dataset.drawerOpen = String(drawerOpen);
  if (drawer) drawer.hidden = !drawerOpen;
  const label = drawerOpen ? 'Close Studio' : 'Open Studio';
  if (btn) {
    btn.setAttribute('aria-expanded', String(drawerOpen));
    btn.textContent = label;
  }
  if (quickBtn) {
    quickBtn.setAttribute('aria-expanded', String(drawerOpen));
    quickBtn.textContent = label;
  }
  if (!drawerOpen) $('map')?.focus();
}

function setJournalView(view) {
  journalView = ['record', 'memories', 'evidence'].includes(view) ? view : 'record';
  const panel = $('panel-journal');
  if (panel) panel.dataset.jview = journalView;
  document.querySelectorAll('.subnav-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.jviewBtn === journalView)));
  document.querySelectorAll('.jview-pane').forEach(p => { p.hidden = p.dataset.jviewPane !== journalView; });
  if ($('evidence-empty')) $('evidence-empty').hidden = Boolean(inspectedItem);
}

function selectTab(target, { openDrawer = true } = {}) {
  if (openDrawer) setDrawerOpen(true);
  document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === target)));
  document.querySelectorAll('.tab-panel').forEach(p => { p.hidden = p.id !== `panel-${target}`; });
}

function applyPendingHashTab() {
  if (pendingHashTab === 'photos') {
    pendingHashTab = '';
    selectTab('journal');
    setJournalView('memories');
  } else if (pendingHashTab === 'guide') {
    pendingHashTab = '';
    selectTab('guide');
  }
}

$('drawer-toggle')?.addEventListener('click', () => setDrawerOpen(!drawerOpen));
$('drawer-close')?.addEventListener('click', () => setDrawerOpen(false));
$('quick-tools')?.addEventListener('click', () => setDrawerOpen(!drawerOpen));
$('quick-record')?.addEventListener('click', () => {
  selectTab('journal');
  setJournalView('record');
  $('record')?.click();
});
$('quick-inspect')?.addEventListener('click', () => triggerInspectNearest());

// Temporary floating movement hint on canvas (auto-dismisses after 35s or on ×)
(() => {
  const hint = $('move-hint');
  const closeBtn = $('move-hint-close');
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
$('journey-minimize')?.addEventListener('click', () => {
  const body = $('journey-body');
  const btn = $('journey-minimize');
  const nextHidden = !body.hidden;
  body.hidden = nextHidden;
  btn.setAttribute('aria-expanded', String(!nextHidden));
  btn.textContent = nextHidden ? 'Show guide' : 'Hide';
});
$('open-journey-help')?.addEventListener('click', () => {
  $('journey-body').hidden = false;
  $('journey-minimize').setAttribute('aria-expanded', 'true');
  $('journey-minimize').textContent = 'Hide';
  $('journey-next').scrollIntoView({ behavior: document.documentElement.dataset.reducedMotion === 'true' ? 'auto' : 'smooth', block: 'center' });
  $('journey-next').focus({ preventScroll: true });
});

document.querySelectorAll('.subnav-btn').forEach(btn => {
  btn.addEventListener('click', () => setJournalView(btn.dataset.jviewBtn));
});

document.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => selectTab(btn.dataset.tab, { openDrawer: true }));
});

// Shared shell initialization (navbar, left menu drawer, era/motion/sound toggles, semantic search, Sarvam key modal)
const shell = initShell({
  pageId: 'courtyard',
  isDemo: true,
  onEraChange(era) {
    state.era = era;
    if (era === '1940s') toast('Viewing in 1940s heirloom tone (imagined layout).');
  },
  onMotionChange(reduced) {
    state.reducedMotion = reduced;
  },
  onSoundChange(soundOff) {
    state.soundOff = soundOff;
    if (soundOff) {
      $('audio')?.pause();
      $('draft-audio')?.pause();
    }
  },
  onViewerChange(nextViewerId) {
    viewerId = nextViewerId;
    resetDraft();
    inspectedItem = null;
    state.inspectedId = null;
    $('evidence').hidden = true;
    if ($('evidence-empty')) $('evidence-empty').hidden = false;
    worldConn.switchViewer(viewerId);
  },
  onSearchHit(hit, vId) {
    const asParam = `?as=${encodeURIComponent(vId)}`;
    if (hit.tab === 'stories') {
      location.href = `/stories${asParam}#story-${encodeURIComponent(hit.id)}`;
      return;
    }
    if (hit.tab === 'capsules') {
      location.href = `/capsules${asParam}#capsule-${encodeURIComponent(hit.id)}`;
      return;
    }
    if (hit.tab === 'guide') {
      selectTab('guide');
      return;
    }
    if (hit.type === 'photo') {
      selectTab('journal');
      setJournalView('memories');
      return;
    }
    if (hit.type === 'memory') {
      if (hit.scene && state.destinations.some(d => d.id === hit.scene) && state.scene !== hit.scene) {
        setScene(hit.scene);
      }
      const item = state.saved.find(o => o.memoryId === hit.id);
      if (item) {
        if (item.revealed) inspect(item);
        else {
          selectTab('journal');
          setJournalView('memories');
          toast('Walk to the gold marker to reveal this memory.');
        }
      } else {
        selectTab('journal');
        setJournalView('memories');
      }
    }
  },
  onKeyStatus(configured) {
    keyReady = configured;
    if (configured && $('feedback')?.textContent === 'Set up Sarvam to record live.') {
      feedback('Record a memory to start.');
    }
  },
});

viewerId = shell.getViewerId();
state.era = shell.getEra();
state.reducedMotion = shell.isReducedMotion();
state.soundOff = shell.isSoundOff();
keyReady = shell.isKeyReady();

applyPendingHashTab();
window.addEventListener('hashchange', () => {
  parseHashDeepLink();
  applyPendingHashTab();
  if (pendingMemoryHash && snapshot) resolveMemoryHash();
});

let sceneWipeEl = null;
let sceneWipeTimer = 0;

function playSceneTransition(title, note) {
  if (state.reducedMotion) return;
  const frame = document.querySelector('.frame');
  if (!frame) return;
  if (!sceneWipeEl) {
    sceneWipeEl = document.createElement('div');
    sceneWipeEl.className = 'scene-wipe';
    sceneWipeEl.setAttribute('aria-hidden', 'true');
    sceneWipeEl.innerHTML = '<strong class="scene-wipe-title"></strong><span class="scene-wipe-note"></span>';
    frame.appendChild(sceneWipeEl);
  }
  const tEl = sceneWipeEl.querySelector('.scene-wipe-title');
  const nEl = sceneWipeEl.querySelector('.scene-wipe-note');
  if (tEl) tEl.textContent = title;
  if (nEl) nEl.textContent = note;
  clearTimeout(sceneWipeTimer);
  sceneWipeEl.classList.remove('is-active');
  void sceneWipeEl.offsetWidth;
  sceneWipeEl.classList.add('is-active');
  sceneWipeTimer = window.setTimeout(() => {
    sceneWipeEl?.classList.remove('is-active');
  }, 780);
}

function setScene(next) {
  const dest = state.destinations.find(d => d.id === next);
  if (!dest) return;
  const changed = next !== state.scene;
  state.scene = next;
  const title = sceneTitles[next] || dest.label || 'The ancestral home';
  const note = sceneNotes[next] || (dest.year || 'Custom family place');
  $('scene-title').textContent = title;
  $('scene-note').textContent = note;
  if (changed) playSceneTransition(title, note);
  $('evidence').hidden = true;
  if ($('evidence-empty')) $('evidence-empty').hidden = false;
  inspectedItem = null;
  state.inspectedId = null;

  const nextUrl = new URL(location.href);
  if (['courtyard', 'station', 'lahore', 'kitchen', 'ghat', 'terrace', 'veranda', 'orchard'].includes(next)) {
    nextUrl.pathname = next === 'courtyard' ? '/' : `/${next}`;
    nextUrl.searchParams.delete('place');
  } else {
    nextUrl.pathname = '/';
    nextUrl.searchParams.set('place', next);
  }
  nextUrl.searchParams.delete('scene');
  nextUrl.searchParams.set('as', viewerId);
  history.replaceState(null, '', nextUrl);

  renderDestinations();
  paintJournal();
  sendMove({
    scene: next,
    x: next === 'station' ? 60 : next === 'lahore' ? 200 : 204,
    y: next === 'station' ? 154 : next === 'lahore' ? 196 : 188,
    facing: 'down',
  });
  $('map')?.focus();
}

function renderDestinations() {
  const shortLabels = {
    courtyard: 'Courtyard',
    station: 'Station',
    lahore: 'Shop',
    kitchen: 'Rasoi',
    ghat: 'Ghat',
    terrace: 'Chhat',
    veranda: 'Baithak',
    orchard: 'Bagh',
  };
  const canDeletePlace = d => Boolean(d.custom && (d.ownerId === viewerId || snapshot?.viewer?.role === 'organizer'));
  $('destinations').replaceChildren(...state.destinations.map(d => {
    const label = shortLabels[d.id] || d.label;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dest-btn';
    b.textContent = label;
    b.title = d.year ? `${d.label} (${d.year})` : d.label;
    if (d.id === state.scene) b.setAttribute('aria-current', 'page');
    b.addEventListener('click', () => setScene(d.id));
    if (!canDeletePlace(d)) return b;

    const wrap = document.createElement('span');
    wrap.className = 'dest-pill-wrap';
    if (d.id === state.scene) wrap.dataset.active = 'true';
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'dest-del';
    del.textContent = '×';
    del.title = `Delete ${d.label}`;
    del.setAttribute('aria-label', `Delete ${d.label}`);
    del.addEventListener('click', async e => {
      e.stopPropagation();
      del.disabled = true;
      try {
        const r = await fetch(`/api/places/${encodeURIComponent(d.id)}?as=${encodeURIComponent(viewerId)}`, { method: 'DELETE' });
        const payload = await r.json().catch(() => ({}));
        if (!r.ok) {
          toast(payload.error || 'Could not delete place.');
          del.disabled = false;
          return;
        }
        if (state.scene === d.id) state.scene = 'courtyard';
        if (payload.world) applySnapshot(payload.world);
        toast(`Removed “${d.label}”.`);
      } catch {
        toast('Could not delete place.');
        del.disabled = false;
      }
    });
    wrap.append(b, del);
    return wrap;
  }));

  document.querySelectorAll('.nav-drawer-links [data-scene]').forEach(link => {
    const id = link.dataset.scene;
    const allowed = state.destinations.some(d => d.id === id);
    link.hidden = !allowed;
    if (id === state.scene) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

// Add new place dialog (with smart layout auto-pick from Hindi/Hinglish/English name)
function guessPlaceLayout(name) {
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
$('place-name')?.addEventListener('input', () => {
  const guessed = guessPlaceLayout($('place-name').value);
  if (guessed && $('place-layout')) $('place-layout').value = guessed;
});
const addPlaceDialog = $('add-place-dialog');
$('add-place-btn')?.addEventListener('click', () => {
  if (!addPlaceDialog) return;
  if ($('place-status')) $('place-status').textContent = '';
  if (!addPlaceDialog.open) addPlaceDialog.showModal();
  $('place-name')?.focus();
});
$('close-add-place')?.addEventListener('click', () => addPlaceDialog?.close());
$('add-place-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const label = $('place-name')?.value.trim() || '';
  const year = $('place-year')?.value.trim() || '';
  const layout = $('place-layout')?.value || 'courtyard';
  const audience = $('place-audience')?.value || 'family';
  const statusEl = $('place-status');
  const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
  if (!label) {
    if (statusEl) statusEl.textContent = 'Enter a name for this place.';
    return;
  }
  if (submitBtn) submitBtn.disabled = true;
  if (statusEl) statusEl.textContent = 'Adding place…';
  try {
    const r = await fetch(`/api/places?as=${encodeURIComponent(viewerId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, year, layout, audience }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Could not add place.');
    if (d.world) applySnapshot(d.world);
    $('place-name').value = '';
    $('place-year').value = '';
    addPlaceDialog?.close();
    if (d.place?.id) setScene(d.place.id);
    toast(`Added “${d.place?.label || label}” to your places.`);
  } catch (err) {
    if (statusEl) statusEl.textContent = err.message;
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

document.querySelectorAll('.nav-drawer-links a[data-scene]').forEach(link => {
  link.addEventListener('click', e => {
    const id = link.dataset.scene;
    if (!id || !state.destinations.some(d => d.id === id)) return;
    e.preventDefault();
    setScene(id);
    shell.closeNavMenu({ restoreFocus: false });
  });
});

function resolveMemoryHash() {
  if (!pendingMemoryHash) return;
  const targetMemoryId = pendingMemoryHash;
  const item = state.saved.find(o => o.memoryId === targetMemoryId);
  pendingMemoryHash = '';
  if (!item) return;
  if (item.scene && state.destinations.some(d => d.id === item.scene) && state.scene !== item.scene) {
    setScene(item.scene);
  }
  if (item.revealed) {
    inspect(item);
  } else {
    selectTab('journal');
    setJournalView('memories');
    toast('Walk to the gold marker to reveal this memory.');
  }
}

function applySnapshot(data) {
  snapshot = data;
  viewerId = data.viewer.id;
  state.viewerColor = data.viewer.color;
  state.destinations = data.destinations || [];

  shell.populateViewerSelect(data.members || []);
  shell.setViewerId(viewerId, { notify: false });
  shell.syncDestinations(state.destinations);

  // Permission fallback: if active scene is inaccessible to this viewer, return to Courtyard
  if (!state.destinations.some(d => d.id === state.scene)) {
    state.scene = 'courtyard';
    $('scene-title').textContent = sceneTitles.courtyard;
    $('scene-note').textContent = sceneNotes.courtyard;
    const fallbackUrl = new URL(location.href);
    fallbackUrl.pathname = '/';
    fallbackUrl.searchParams.delete('scene');
    fallbackUrl.searchParams.delete('place');
    fallbackUrl.searchParams.set('as', viewerId);
    history.replaceState(null, '', fallbackUrl);
    worldConn?.send?.({ event: 'move', scene: 'courtyard', x: 200, y: 210, facing: 'down' });
  }

  state.saved = data.objects || [];

  // Apply accessible veranda shutter colour if present (e.g. Dadi's blue shutters vs green version)
  const shutterObj = state.saved.find(o => /shutter/i.test(o.label || ''));
  if (shutterObj) {
    const activeVer = shutterObj.versions?.find(v => v.id === selectedShutterVersionId) || shutterObj.versions?.[shutterObj.versions.length - 1];
    state.shutterColor = activeVer?.color || shutterObj.color || '';
  } else {
    state.shutterColor = '';
  }

  if (inspectedItem) {
    const stillThere = state.saved.find(o => o.id === inspectedItem.id);
    if (!stillThere) {
      inspectedItem = null;
      state.inspectedId = null;
      $('evidence').hidden = true;
      if ($('evidence-empty')) $('evidence-empty').hidden = false;
    } else {
      inspectedItem = stillThere;
    }
  }

  renderDestinations();
  paintJournal();
  renderPhotos();
  renderGuide();
  renderInvites();
  updateJourney();
  resolveMemoryHash();
}

const worldConn = connectDemoWorld({
  getViewerId: () => shell.getViewerId(),
  scene: () => state.scene,
  onSnapshot: applySnapshot,
  onPresence(peers) {
    state.peers = (peers || []).filter(p => p.viewerId !== viewerId);
    const count = state.peers.length + 1;
    $('peers-badge').textContent = `${count} online`;
  },
});

function sendMove(pos) {
  worldConn.send({ event: 'move', ...pos });
}

function controls() {
  $('mapmode').textContent = { explore: 'Explore', remember: 'Remember', refine: 'Refine' }[state.mode];
  if ($('app-layout')) $('app-layout').dataset.mode = state.mode;
  $('record').disabled = connecting || finishing;
  $('record').lastChild.textContent = connecting ? ' Opening microphone…' : finishing ? ' Finishing transcript…' : recording ? ' Stop recording' : ' Record a memory';
  $('interpret').disabled = pending || connecting || Boolean(recording) || finishing;
  $('transcript').readOnly = Boolean(recording) || finishing;
  $('example').disabled = connecting || Boolean(recording) || finishing;
  $('confirm').disabled = !state.draft.length || pending || Boolean(recording) || finishing || $('transcript').value.trim() !== appliedTranscript;
  $('undo').disabled = !undo.length || Boolean(recording) || finishing;
  $('draft-controls').hidden = !state.draft.length;
  const selected = state.draft.find(item => item.id === state.selected);
  $('properties').hidden = !selected;
  if (selected) {
    $('color').value = selected.color;
    const notes = [];
    if (selected.age) notes.push(`Age: ${selected.age}`);
    if (selected.manualColor) notes.push('edited colour');
    if (selected.fixed) notes.push('moved by hand');
    else if (selected.approximate) notes.push('approximate spot');
    if (selected.customSprite) notes.push('custom pixel art accepted');
    $('prop-note').textContent = notes.length ? `${notes.join(' · ')} · Drag on the map to move.` : 'Drag the selected object on the map to move it.';
    $('art-box').hidden = selected.kind !== 'unknown';
    if (selected.kind !== 'unknown') $('art-preview').hidden = true;
  } else {
    $('art-box').hidden = true;
  }
  $('objects').replaceChildren(...state.draft.map(item => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'outline object';
    button.textContent = item.label + (item.offMap ? ' · journal only' : item.uncertain ? '?' : '');
    button.title = item.quote || item.label;
    button.setAttribute('aria-pressed', String(item.id === state.selected));
    button.addEventListener('click', () => {
      state.selected = item.id;
      controls();
      $('color').focus();
    });
    return button;
  }));
}

function paintJournal() {
  const visibleHere = state.saved.filter(item => (item.scene || 'courtyard') === state.scene);
  $('count').textContent = visibleHere.length;
  const entries = visibleHere.map(item => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'outline discovery';
    const vis = item.audience === 'private' ? ' · Private' : Array.isArray(item.audience) ? ' · Shared subset' : '';
    button.textContent = (item.revealed ? '◈ ' : '◇ ') + item.label + (item.revealed ? '' : ' · Follow the clue') + vis;
    button.addEventListener('click', () => {
      if (item.revealed) inspect(item);
      else {
        $('map').focus();
        toast('Walk to the gold marker to reveal this memory.');
      }
    });
    return button;
  });
  if (!entries.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No visible memories in this space yet.';
    entries.push(empty);
  }
  $('discoveries').replaceChildren(...entries);
}

function formatSec(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function renderPhotos() {
  const photos = snapshot?.photos || [];
  $('photos-section').hidden = !photos.length;
  $('photos-grid').replaceChildren(...photos.map(p => {
    const card = document.createElement('div');
    card.className = 'photo-card';
    const img = document.createElement('img');
    img.src = p.photoUrl;
    img.alt = p.caption || 'Family photo';
    const cap = document.createElement('small');
    cap.textContent = p.caption || p.ownerName;
    card.append(img, cap);
    if (p.linkedLabel) {
      const link = document.createElement('div');
      link.className = 'photo-link';
      link.textContent = `◈ ${p.linkedLabel}`;
      card.appendChild(link);
    }
    return card;
  }));
}

function renderEvidence(item) {
  translationRevision++;
  evidenceTranslation = null;
  inspectedItem = item;
  state.inspectedId = item.id;
  if ($('evidence-empty')) $('evidence-empty').hidden = true;
  $('evidence').hidden = false;
  const evTr = $('ev-translation');
  evTr.hidden = true;
  evTr.dataset.state = '';
  evTr.replaceChildren();
  $('evidence-title').textContent = item.label;
  $('evidence-origin').textContent = [item.ownerName, item.origin, item.language ? `Saaras ${item.language}` : ''].filter(Boolean).join(' · ');
  $('evidence-photo').hidden = !item.photoUrl;
  if (item.photoUrl) $('evidence-photo').src = item.photoUrl;
  const quote = item.quote || '';
  $('evidence-quote').textContent = quote ? `“${quote}”` : '';
  $('evidence-quote').hidden = !quote;

  const segs = (item.segments && item.segments.length) ? item.segments : [];
  const fallbackLines = !segs.length && item.audioUrl && item.transcript ? item.transcript.split(/(?<=[.!?।])\s+/).filter(Boolean) : [];
  const linesWrap = $('evidence-lines');
  if (segs.length) {
    linesWrap.hidden = false;
    linesWrap.replaceChildren(...segs.map(seg => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'line-btn';
      b.innerHTML = `<span class="line-ts">${formatSec(seg.startSec)}</span><span>${escapeHtml(seg.text)}</span>`;
      b.addEventListener('click', () => {
        const a = $('audio');
        if (!a.src) return;
        a.currentTime = Math.max(0, seg.startSec || 0);
        a.play().catch(() => {});
      });
      return b;
    }));
  } else if (fallbackLines.length > 1) {
    linesWrap.hidden = false;
    linesWrap.replaceChildren(...fallbackLines.map((ln, idx) => {
      const line = document.createElement('p');
      line.className = 'line-btn';
      line.innerHTML = `<span class="line-ts">#${idx + 1}</span><span>${escapeHtml(ln)}</span>`;
      return line;
    }));
  } else {
    linesWrap.hidden = true;
  }

  const tags = [];
  const addTag = (text, kind = 'speech') => {
    const s = document.createElement('span');
    s.className = 'tag';
    s.dataset.kind = kind;
    s.textContent = text;
    tags.push(s);
  };
  if (item.kind === 'unknown') addTag('Custom keepsake', 'speech');
  if (item.age) addTag(item.age === 'old' ? 'Older piece' : 'Newer piece', 'speech');
  if (item.manualColor) addTag(`Edited colour: ${item.inferredColor || 'natural'} → ${item.color || 'natural'}`, 'edit');
  else if (item.color) addTag(`Colour: ${item.color}`, 'speech');
  if (item.fixed) addTag('Placed by hand', 'edit');
  else if (item.approximate) addTag('Approximate spot', 'speech');
  if (item.corrected) addTag('Transcript edited', 'edit');
  if (item.audience === 'private') addTag('Private', 'edit');
  else if (Array.isArray(item.audience)) addTag(`Only: ${item.audience.join(', ')}`, 'edit');
  if (item.audioUrl) addTag('Original audio attached', 'speech');
  $('evidence-tags').replaceChildren(...tags);

  if (item.corrected && item.recordedTranscript) {
    $('evidence-transcript').textContent = `Original speech: “${item.recordedTranscript}”`;
    $('evidence-transcript').hidden = false;
  } else {
    $('evidence-transcript').hidden = true;
  }

  if ($('ev-prism-out')) {
    $('ev-prism-out').hidden = true;
    $('ev-prism-out').dataset.state = '';
    $('ev-prism-out').replaceChildren();
  }

  const vBox = $('ev-versions-box');
  const vList = $('ev-versions-list');
  if (vBox && vList) {
    const isDetail = Boolean(item.versions?.length || /shutter/i.test(item.label || ''));
    vBox.hidden = !isDetail;
    if (isDetail) {
      const vers = item.versions?.length ? item.versions : [{ id: 'orig', ownerName: item.ownerName, color: item.color || 'blue', quote: item.quote || item.transcript }];
      vList.replaceChildren(...vers.map(v => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.title = v.quote || '';
        b.textContent = `${v.ownerName}: ${v.color}`;
        if (/shutter/i.test(item.label || '') && (v.id === selectedShutterVersionId || (!selectedShutterVersionId && v === vers[vers.length - 1]))) {
          b.style.borderColor = 'var(--gold)';
        }
        b.addEventListener('click', () => {
          if (/shutter/i.test(item.label || '')) {
            selectedShutterVersionId = v.id;
            state.shutterColor = v.color;
          }
          renderEvidence(item);
          $('evidence-quote').hidden = false;
          $('evidence-quote').textContent = `“${v.quote}” — ${v.ownerName} (${v.color})`;
        });
        return b;
      }));
    }
  }

  if (item.replyCount > 0) {
    const badge = document.createElement('span');
    badge.className = 'tag';
    badge.dataset.kind = 'speech';
    badge.textContent = `✦ ${item.replyCount} new repl${item.replyCount === 1 ? 'y' : 'ies'}`;
    $('evidence-tags').appendChild(badge);
  }

  $('ev-owner-controls').hidden = !item.canWithdraw;
  if (item.canWithdraw) {
    $('ev-audience').value = item.audience === 'private' ? 'private' : 'family';
  }
}

$('ev-translate').addEventListener('click', async () => {
  if (!inspectedItem) return;
  const text = inspectedItem.quote || inspectedItem.transcript;
  const item = inspectedItem;
  const viewer = viewerId;
  const target = $('ev-language').value;
  const revision = ++translationRevision;
  evidenceTranslation = null;
  if (!shell.isKeyReady()) {
    shell.openKeyDialog();
    return;
  }
  const trOut = $('ev-translation');
  trOut.hidden = false;
  trOut.dataset.state = 'loading';
  trOut.innerHTML = '<div class="ev-card-head"><span class="ev-card-label">Mayura Translation</span></div><p class="ev-card-loading">Translating…</p>';
  try {
    const r = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, target }),
    });
    const d = await r.json();
    if (revision !== translationRevision || viewer !== viewerId || !inspectedItem || inspectedItem.memoryId !== item.memoryId || inspectedItem.id !== item.id) return;
    if (!r.ok) throw new Error(d.error);
    if (!d.translatedText) throw new Error('Translation returned no text. Try again.');
    evidenceTranslation = { text: d.translatedText, language: target };
    const langLabel = languages.find(([code]) => code === target)?.[1] || target;
    trOut.dataset.state = 'ready';
    trOut.innerHTML = `<div class="ev-card-head"><span class="ev-card-label">Translation</span><span class="ev-card-pill">${escapeHtml(langLabel)}</span></div><p class="ev-card-text">${escapeHtml(d.translatedText)}</p>`;
  } catch (err) {
    if (revision === translationRevision && viewer === viewerId && inspectedItem?.id === item.id) {
      trOut.dataset.state = 'error';
      trOut.innerHTML = `<div class="ev-card-head"><span class="ev-card-label">Translation</span></div><p class="ev-card-text">${escapeHtml(err.message)}</p>`;
    }
  }
});

$('ev-prism')?.addEventListener('click', async () => {
  if (!inspectedItem) return;
  const text = inspectedItem.quote || inspectedItem.transcript;
  if (!text) return;
  if (!shell.isKeyReady()) {
    shell.openKeyDialog();
    return;
  }
  const out = $('ev-prism-out');
  out.hidden = false;
  out.dataset.state = 'loading';
  out.innerHTML = '<div class="ev-card-head"><span class="ev-card-label">Sarvam Prism · Certainty</span></div><p class="ev-card-loading">Checking claim certainty…</p>';
  try {
    const r = await fetch('/api/prism/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    const kindRaw = String(d.memoryKind?.choice || 'Recall').replace(/_/g, ' ');
    const kind = kindRaw.charAt(0).toUpperCase() + kindRaw.slice(1);
    const confNum = typeof d.memoryKind?.confidence === 'number' ? Math.max(0, Math.min(100, Math.round(d.memoryKind.confidence * 100))) : null;
    const placeNum = typeof d.hasSpecificPlace === 'number' ? Math.max(0, Math.min(100, Math.round(d.hasSpecificPlace * 100))) : null;
    const latency = typeof d.elapsedMs === 'number' ? `<span class="ev-card-pill ev-mono">${d.elapsedMs}ms</span>` : '';
    const rows = [];
    if (confNum !== null) {
      rows.push(`<div class="ev-meter-row"><span class="ev-meter-name">${escapeHtml(kind)}</span><div class="ev-meter-track"><div class="ev-meter-fill" data-k="conf" style="width:${confNum}%"></div></div><strong class="ev-meter-val">${confNum}%</strong></div>`);
    } else {
      rows.push(`<p class="ev-card-text">${escapeHtml(kind)}</p>`);
    }
    if (placeNum !== null) {
      rows.push(`<div class="ev-meter-row"><span class="ev-meter-name">Specific place</span><div class="ev-meter-track"><div class="ev-meter-fill" data-k="place" style="width:${placeNum}%"></div></div><strong class="ev-meter-val">${placeNum}%</strong></div>`);
    }
    out.dataset.state = 'ready';
    out.innerHTML = `<div class="ev-card-head"><span class="ev-card-label">Sarvam Prism · Certainty</span>${latency}</div><div class="ev-meters">${rows.join('')}</div>`;
  } catch (err) {
    out.dataset.state = 'error';
    out.innerHTML = `<div class="ev-card-head"><span class="ev-card-label">Sarvam Prism</span></div><p class="ev-card-text">${escapeHtml(err.message)}</p>`;
  }
});

$('ev-ver-add')?.addEventListener('click', async () => {
  if (!inspectedItem) return;
  const quote = $('ev-ver-quote').value.trim();
  const color = $('ev-ver-color').value;
  if (!quote) {
    toast('Add a short note describing the colour you remember.');
    return;
  }
  const r = await fetch(`/api/memories/version?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memoryId: inspectedItem.memoryId, color, quote }),
  });
  if (r.ok) {
    const d = await r.json();
    $('ev-ver-quote').value = '';
    selectedShutterVersionId = d.version?.id || null;
    if (/shutter/i.test(inspectedItem.label || '')) state.shutterColor = color;
    toast(`Saved ${color} version alongside earlier accounts.`);
  } else {
    toast((await r.json()).error);
  }
});

$('ev-replay')?.addEventListener('click', () => {
  if (!inspectedItem) return;
  inspectedItem.revealedAt = performance.now();
  toast(`Replaying reveal for ${inspectedItem.label}.`);
});

$('ev-close')?.addEventListener('click', () => {
  $('evidence').hidden = true;
  inspectedItem = null;
  state.inspectedId = null;
  setJournalView('memories');
  $('map').focus();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('search-results')?.hidden) {
    $('search-results').hidden = true;
    return;
  }
  if ($('api-dialog')?.open) return;
  const navDrawer = document.getElementById('nav-menu-drawer');
  if (navDrawer && !navDrawer.hidden) return;
  if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  if (!$('evidence')?.hidden && drawerOpen) {
    $('evidence').hidden = true;
    inspectedItem = null;
    state.inspectedId = null;
    setJournalView('memories');
    $('map').focus();
    return;
  }
  if (drawerOpen) setDrawerOpen(false);
});

$('retry-preview')?.addEventListener('click', () => {
  $('retry-preview').hidden = true;
  interpret($('transcript').value);
});

$('ev-ask')?.addEventListener('click', async () => {
  if (!inspectedItem) return;
  const label = inspectedItem.label || 'this memory';
  const q = `Who remembers more about “${label}”${inspectedItem.scene ? ` in ${inspectedItem.scene}` : ''}?`;
  const r = await fetch(`/api/invitations?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: q, context: `Follow-up about ${label}. Your reply stays private to the audience you choose.` }),
  });
  if (r.ok) {
    const d = await r.json();
    journey.question = true;
    journey.invite = true;
    updateJourney();
    toast(`Invite link ready: ${d.link}`);
    selectTab('invite');
  }
});

$('ev-language').addEventListener('change', () => {
  translationRevision++;
  evidenceTranslation = null;
  const evTr = $('ev-translation');
  evTr.hidden = true;
  evTr.dataset.state = '';
  evTr.replaceChildren();
});

$('ev-speak').addEventListener('click', async () => {
  if (!inspectedItem) return;
  const item = inspectedItem;
  const text = evidenceTranslation?.text || item.quote || item.transcript;
  const speechLanguage = evidenceTranslation?.language || languageCode(item.language);
  if (!speechLanguage) {
    $('ev-translation').hidden = false;
    $('ev-translation').textContent = 'Translate to a supported language before listening.';
    return;
  }
  await speakText(text, speechLanguage, $('ev-speak'));
});

$('ev-audience').addEventListener('change', async () => {
  if (!inspectedItem) return;
  const r = await fetch(`/api/memories/audience?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memoryId: inspectedItem.memoryId, audience: $('ev-audience').value }),
  });
  if (!r.ok) {
    feedback((await r.json()).error, true);
    return;
  }
  toast('Updated audience. Other relatives’ views refreshed.');
});

$('ev-withdraw').addEventListener('click', async () => {
  if (!inspectedItem) return;
  const r = await fetch(`/api/memories/withdraw?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memoryId: inspectedItem.memoryId }),
  });
  if (!r.ok) {
    feedback((await r.json()).error, true);
    return;
  }
  inspectedItem = null;
  $('evidence').hidden = true;
  toast('Memory withdrawn. Clouds restored where no other source remains.');
});

function inspect(item) {
  if (!item) return;
  journey.explore = true;
  updateJourney();
  selectTab('journal');
  setJournalView('evidence');
  renderEvidence(item);
  const note = item.quote || item.transcript;
  feedback(`${item.label} · ${note}${item.approximate ? ' · Approximate placement.' : ''}`);
  if (currentAudioUrl) {
    URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = '';
  }
  if (item.audioUrl) {
    $('audio').src = item.audioUrl;
    $('audio').hidden = false;
    if (!shell.isSoundOff()) $('audio').play().catch(() => {});
  } else {
    $('audio').hidden = true;
    $('audio').removeAttribute('src');
    $('audio').load();
  }
}

async function reveal(id, timestamp) {
  const item = state.saved.find(entry => entry.id === id);
  if (!item || item.revealed) return;
  item.revealed = true;
  item.revealedAt = timestamp || performance.now();
  journey.explore = true;
  updateJourney();
  showCanvasNotice(`${item.label} revealed · Press E to listen`);
  paintJournal();
  fetch(`/api/memories/reveal?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memoryId: item.memoryId, objectId: item.id }),
  }).catch(() => {});
}

// Guide tab
let guideDraft = null;

async function analyzeGuideText(text) {
  const r = await fetch(`/api/onboarding/parse?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!r.ok) {
    toast((await r.json()).error || 'Could not analyse.');
    return;
  }
  const data = await r.json();
  guideDraft = { ...data, rawText: text };
  $('guide-preview').hidden = false;
  $('guide-people').replaceChildren(...(data.people || []).map(p => {
    const s = document.createElement('span');
    s.className = 'chip';
    s.textContent = `${p.name} · ${p.roleInStory === 'source' ? 'source' : 'in story'}`;
    return s;
  }));
  const certaintyLabel = data.certainty === 'unconfirmed' ? 'Unconfirmed memory' : data.certainty === 'open-question' ? 'Open question for family' : 'Recalled detail';
  $('guide-claim').textContent = `${certaintyLabel}${data.claim ? `: “${data.claim}”` : ''}${data.place ? ` · Place: ${data.place}` : ''}`;
  $('guide-followup').textContent = data.followUp;
  $('guide-rel-q').value = data.questionForRelative || '';
  journey.question = true;
  updateJourney();
}

$('guide-example').addEventListener('click', () => {
  const sample = 'Mum said Nana might have had a shop in Lahore.';
  $('guide-input').value = sample;
  analyzeGuideText(sample);
});

$('guide-idk').addEventListener('click', () => {
  $('guide-input').value = 'I don’t know';
  analyzeGuideText('I don’t know');
});

$('guide-form').addEventListener('submit', e => {
  e.preventDefault();
  const text = $('guide-input').value.trim();
  if (!text) return;
  analyzeGuideText(text);
});

$('guide-save').addEventListener('click', async () => {
  if (!guideDraft) return;
  const r = await fetch(`/api/onboarding/save?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...guideDraft, questionForRelative: $('guide-rel-q').value.trim() }),
  });
  if (r.ok) {
    $('guide-preview').hidden = true;
    guideDraft = null;
    $('guide-input').value = '';
    toast('First discovery saved with its source and question.');
  }
});

$('guide-ask').addEventListener('click', async () => {
  const q = $('guide-rel-q').value.trim();
  if (!q) return;
  const r = await fetch(`/api/invitations?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: q, context: 'Reply without installing an app. You choose who hears your reply.' }),
  });
  if (r.ok) {
    const d = await r.json();
    journey.question = true;
    journey.invite = true;
    updateJourney();
    toast(`Invite link ready in Invite tab: ${d.link}`);
    selectTab('invite');
  }
});

function renderGuide() {
  const nodes = snapshot?.familyNodes || [];
  $('family-nodes').replaceChildren(...(nodes.length ? nodes.map(n => {
    const s = document.createElement('span');
    s.className = 'chip';
    s.textContent = `${n.nickname || n.name} (${n.unidentified ? 'unidentified' : n.relation})`;
    return s;
  }) : [Object.assign(document.createElement('small'), { textContent: 'Private to family circle.' })]));
  const discs = snapshot?.discoveries || [];
  $('guide-saved').replaceChildren(...discs.map(d => {
    const el = document.createElement('div');
    el.className = 'acct';
    el.innerHTML = `<strong>${escapeHtml(d.certainty.toUpperCase())}${d.source ? ' · Source: ' + escapeHtml(d.source) : ''}</strong>
      <p>${escapeHtml(d.claim || d.rawText)}</p>
      <small>Ask: ${escapeHtml(d.questionForRelative)}</small>`;
    return el;
  }));
}

// Sarvam Dictate custom-vocabulary pass on the recorded draft clip
$('dictate-btn')?.addEventListener('click', async () => {
  if (!sourceAudio) {
    toast('Record a voice clip first.');
    return;
  }
  if (!shell.isKeyReady()) {
    shell.openKeyDialog();
    return;
  }
  $('dictate-btn').disabled = true;
  $('dictate-status').textContent = 'Cleaning with family vocabulary…';
  try {
    const audioBase64 = await blobToBase64(sourceAudio);
    const r = await fetch('/api/dictate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64, mime: sourceAudio.type || 'audio/wav', language: language || 'auto' }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    if (d.text) {
      $('transcript').value = d.text;
      interpret(d.text);
    }
    const fixed = d.corrections?.length || 0;
    $('dictate-status').textContent = `Dictate (${d.elapsedMs}ms · ${d.vocabularyCount} terms · ${fixed} correction${fixed === 1 ? '' : 's'})`;
  } catch (err) {
    $('dictate-status').textContent = err.message;
  } finally {
    $('dictate-btn').disabled = false;
  }
});

// Hybrid pixel-art proposal for unfamiliar ("unknown") memory objects
let pendingSprite = null;
let artRequestRev = 0;

$('propose-art')?.addEventListener('click', async () => {
  const selected = state.draft.find(item => item.id === state.selected);
  if (!selected) return;
  const reqRev = ++artRequestRev;
  const reqId = selected.id;
  const reqDraftVer = version;
  $('propose-art').disabled = true;
  $('art-source').textContent = 'Designing 12×12 transparent pixel art…';
  $('art-preview').hidden = false;
  try {
    const r = await fetch('/api/art/propose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: selected.label, quote: selected.quote || '' }),
    });
    const d = await r.json();
    if (reqRev !== artRequestRev || reqDraftVer !== version || state.selected !== reqId || !state.draft.some(i => i.id === reqId)) return;
    if (!r.ok) throw new Error(d.error);
    pendingSprite = d.grid;
    $('art-img').src = spriteToDataUrl(d.grid, 4);
    $('art-source').textContent = `Proposed via ${d.source}${d.elapsedMs ? ` (${d.elapsedMs}ms)` : ''} · preview before accepting`;
  } catch (err) {
    if (reqRev === artRequestRev) {
      $('art-source').textContent = err.message;
      pendingSprite = null;
    }
  } finally {
    if (reqRev === artRequestRev) $('propose-art').disabled = false;
  }
});

$('accept-art')?.addEventListener('click', () => {
  const selected = state.draft.find(item => item.id === state.selected);
  if (!selected || !pendingSprite) return;
  rememberEdit();
  selected.customSprite = pendingSprite;
  pendingSprite = null;
  artRequestRev++;
  $('art-preview').hidden = true;
  controls();
  toast(`Applied custom pixel art for ${selected.label}.`);
});

$('reject-art')?.addEventListener('click', () => {
  pendingSprite = null;
  artRequestRev++;
  $('art-preview').hidden = true;
  toast('Kept labelled memory marker.');
});

// Invitations tab
function renderInvites() {
  const list = snapshot?.invitations || [];
  $('invites-list').replaceChildren(...list.map(i => {
    const box = document.createElement('div');
    box.className = 'card-box mt-6';
    const fullUrl = `${location.origin}/invite/${encodeURIComponent(i.token)}`;
    box.innerHTML = `<h4>${escapeHtml(i.question)}</h4>
      <small>Asked by ${escapeHtml(i.ownerName)} · ${i.replies.length} ${i.replies.length === 1 ? 'reply' : 'replies'}</small>
      <a class="invite-link" href="${escapeHtml(fullUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(fullUrl)}</a>`;
    const btnRow = document.createElement('div');
    btnRow.className = 'vote-row';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mini';
    copyBtn.textContent = 'Copy link';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard?.writeText(fullUrl).then(() => toast('Invitation link copied.')).catch(() => toast(fullUrl));
      journey.invite = true;
      updateJourney();
    });
    const openBtn = document.createElement('a');
    openBtn.className = 'mini';
    openBtn.href = fullUrl;
    openBtn.target = '_blank';
    openBtn.rel = 'noopener noreferrer';
    openBtn.textContent = 'Open invite ↗';
    openBtn.addEventListener('click', () => {
      journey.invite = true;
      updateJourney();
    });
    btnRow.append(copyBtn, openBtn);
    box.appendChild(btnRow);
    for (const rep of i.replies) {
      const el = document.createElement('div');
      el.className = 'acct';
      el.innerHTML = `<strong>${escapeHtml(rep.speakerName)}</strong><p>${escapeHtml(rep.text)}</p>`;
      if (rep.audioUrl) {
        const a = document.createElement('audio');
        a.controls = true;
        a.src = rep.audioUrl;
        el.appendChild(a);
      }
      box.appendChild(el);
    }
    return box;
  }));
}

$('invite-form').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('inv-question').value.trim();
  if (!q) return;
  const r = await fetch(`/api/invitations?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: q, context: 'Reply without installing an app. You choose who hears your reply.' }),
  });
  if (r.ok) {
    const d = await r.json();
    $('inv-question').value = '';
    $('inv-status').textContent = `Created link: ${location.origin}${d.link}`;
    journey.invite = true;
    updateJourney();
  }
});

// Courtyard Canvas & Movement Controls
const world = createWorld(
  $('map'),
  () => state,
  reveal,
  item => {
    const nextId = item?.id || '';
    if (nextId === lastNearbyId) return;
    lastNearbyId = nextId;
    const hint = $('listen-hint');
    if (item && $('notice').hidden) {
      hint.textContent = `Press E · Listen to ${item.label}`;
      hint.hidden = false;
    } else {
      hint.hidden = true;
    }
    if ($('quick-inspect')) {
      $('quick-inspect').disabled = !item;
      $('quick-inspect').textContent = item ? `Inspect ${item.label} (E)` : 'Inspect nearby (E)';
    }
  },
  sendMove,
  portal => {
    currentPortal = portal || null;
    const key = portal ? `${portal.to || portal.action}:${portal.label}` : '';
    if (key === lastPortalKey) return;
    lastPortalKey = key;
    const btn = $('portal-btn');
    if (portal) {
      btn.textContent = portal.action === 'ride-boat'
        ? `⛵ ${portal.label}`
        : portal.action === 'dock-boat'
          ? `⚓ ${portal.label}`
          : `→ ${portal.label}`;
      btn.onclick = () => {
        if (portal.action === 'ride-boat' || portal.action === 'dock-boat') {
          world.toggleBoatRide?.();
        } else {
          setScene(portal.to);
        }
      };
      btn.hidden = false;
    } else {
      btn.hidden = true;
    }
  },
);

world.setPortalHandler?.(target => {
  if (target === 'right-gate') {
    setScene(state.destinations.some(d => d.id === 'kitchen') ? 'kitchen' : 'station');
  } else {
    setScene(target);
  }
});

// Touch D-pad controls
document.querySelectorAll('#mobile-dpad [data-dx]').forEach(btn => {
  const dx = Number(btn.dataset.dx);
  const dy = Number(btn.dataset.dy);
  const start = e => { e.preventDefault(); world.setDirection(dx, dy); };
  const stop = () => world.setDirection(0, 0);
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointerleave', stop);
  btn.addEventListener('pointercancel', stop);
});
$('dpad-inspect')?.addEventListener('click', () => triggerInspectNearest());

// Tap-to-walk on courtyard canvas in Explore mode
$('map')?.addEventListener('pointerup', e => {
  if (state.mode !== 'explore' || drag) return;
  const rect = $('map').getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const tx = (e.clientX - rect.left) * (WIDTH / rect.width);
  const ty = (e.clientY - rect.top) * (HEIGHT / rect.height);
  if (world.interactAt?.(tx, ty)) return;
  world.stepTo(tx, ty);
});

function triggerInspectNearest() {
  if (world.isRidingBoat?.()) {
    world.toggleBoatRide?.();
    return;
  }
  const closest = state.saved
    .filter(x => (x.scene || 'courtyard') === state.scene && x.revealed && !x.offMap)
    .map(item => ({ item, distance: Math.hypot(item.x - world.x, item.y - world.y) }))
    .sort((a, b) => a.distance - b.distance)[0];
  if (closest?.distance < 46) inspect(closest.item);
  else if (currentPortal) {
    if (currentPortal.action === 'ride-boat' || currentPortal.action === 'dock-boat') world.toggleBoatRide?.();
    else setScene(currentPortal.to);
  }
  else toast('Walk closer to a revealed memory to inspect it.');
}

window.addEventListener('keydown', event => {
  if (
    event.key.toLowerCase() !== 'e'
    || event.repeat
    || document.querySelector?.('#nav-menu-drawer:not([hidden]):not(.nav-docked), dialog[open]')
    || event.target?.closest?.('input,textarea,button,dialog,select,[data-drawer]')
  ) return;
  triggerInspectNearest();
});

for (const [value, label] of [['', 'Natural'], ...Object.keys(colors).map(v => [v, v[0].toUpperCase() + v.slice(1)])]) {
  $('color').add(new Option(label, value));
}

function cancelRequest() {
  version++;
  requestController?.abort();
  pending = false;
}

function resetDraft() {
  cancelRequest();
  artRequestRev++;
  pendingSprite = null;
  if ($('art-preview')) $('art-preview').hidden = true;
  if ($('retry-preview')) $('retry-preview').hidden = true;
  state.draft = [];
  state.selected = null;
  state.mode = 'explore';
  setSuggestion(null);
  showQuestion('');
  setDraftAudio(null);
  if ($('draft-photo')) $('draft-photo').value = '';
  undo.length = 0;
  sourceAudio = null;
  recordedTranscript = '';
  recordedSegments = [];
  appliedTranscript = '';
  draftOrigin = '';
  language = '';
  lastTimingMs = null;
}

function preview(items, origin, transcript, question = '') {
  const old = state.draft;
  const normalized = normalizeObjects(items);
  state.draft = arrange(normalized, old, state.saved.filter(i => (i.scene || 'courtyard') === state.scene));
  for (const item of state.draft) {
    const previous = matchPrevious(item, normalized, old);
    if (previous?.manualColor && previous.inferredColor === item.color) {
      item.inferredColor = item.color;
      item.color = previous.color;
      item.manualColor = true;
    }
  }
  if (!state.draft.some(item => item.id === state.selected)) state.selected = state.draft[0]?.id ?? null;
  draftOrigin = origin;
  appliedTranscript = transcript.trim();
  showQuestion(question);
  setSuggestion(null);
  state.mode = recording || connecting || finishing ? 'remember' : 'refine';
  if (!state.draft.length) state.mode = recording || finishing ? 'remember' : 'explore';
  controls();
}

async function interpret(transcript, { quiet = false } = {}) {
  transcript = transcript.trim();
  if (!transcript) {
    feedback('Say or type a memory first.');
    return;
  }
  if (!shell.isKeyReady()) {
    shell.openKeyDialog();
    return;
  }
  requestController?.abort();
  requestController = new AbortController();
  const revision = ++version;
  pending = true;
  if (!quiet) feedback('Finding the objects in your memory…');
  controls();
  try {
    const started = performance.now();
    const response = await fetch('/api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript }),
      signal: requestController.signal,
    });
    const result = await response.json();
    if (revision !== version) return;
    if (!response.ok) throw new Error(result.error);
    lastTimingMs = Math.round(result.elapsedMs ?? (performance.now() - started));
    if ($('retry-preview')) $('retry-preview').hidden = true;
    preview(result.objects, 'Sarvam 105B', transcript, result.question || '');
    const timing = lastTimingMs ? ` · ${(lastTimingMs / 1000).toFixed(1)}s` : '';
    feedback(result.objects.length
      ? `${result.objects.length} ${result.objects.length === 1 ? 'object' : 'objects'} • ${language ? 'Saaras ' + language + ' · ' : ''}Sarvam 105B${timing}`
      : 'No placeable objects found. Try adding a detail about what was there.');
  } catch (error) {
    if (revision === version && error.name !== 'AbortError') {
      feedback(error.message, true);
      if ($('retry-preview')) $('retry-preview').hidden = false;
    }
  } finally {
    if (revision === version) {
      pending = false;
      controls();
    }
  }
}

$('editor').addEventListener('submit', event => event.preventDefault());
$('transcript').addEventListener('input', () => {
  cancelRequest();
  setSuggestion(null);
  feedback('Preview the edited text before confirming.');
  controls();
});
$('interpret').addEventListener('click', () => interpret($('transcript').value));

$('example').addEventListener('click', () => {
  selectTab('journal');
  setJournalView('record');
  resetDraft();
  $('transcript').value = exampleText;
  preview(exampleObjects, 'Sample', exampleText);
  journey.sample = true;
  updateJourney();
  feedback('Built-in sample • Click Confirm, or drag/recolour the charpai first.');
  $('map').focus();
});

$('record').addEventListener('click', async () => {
  if (recording) {
    finishing = true;
    recording.stop();
    controls();
    return;
  }
  if (!shell.isKeyReady()) {
    shell.openKeyDialog();
    return;
  }
  resetDraft();
  $('transcript').value = '';
  connecting = true;
  state.mode = 'remember';
  feedback('Waiting for your microphone and Saaras…');
  controls();
  try {
    recording = await listen({
      partial(text) {
        $('transcript').value = text;
      },
      pause(text, heard, segs) {
        $('transcript').value = text;
        language = heard || language;
        if (Array.isArray(segs)) recordedSegments = segs;
        if (text && !finishing) interpret(text, { quiet: true });
      },
      finish(text, audio, error, segs) {
        recording = null;
        finishing = false;
        if (Array.isArray(segs)) recordedSegments = segs;
        sourceAudio = audio.size > 44 ? audio : null;
        setDraftAudio(sourceAudio);
        recordedTranscript = text.trim();
        $('transcript').value = recordedTranscript;
        if (error) feedback(error, true);
        if (recordedTranscript && appliedTranscript !== recordedTranscript) interpret(recordedTranscript);
        else if (recordedTranscript && state.draft.length) {
          state.mode = 'refine';
          if (!error) feedback('Review your memory, then confirm.');
        } else {
          state.mode = 'explore';
          if (!error) feedback('No speech detected. Try recording again.');
        }
        controls();
      },
    });
    feedback('Saaras is listening. Pause briefly to see a preview.');
  } catch (error) {
    state.mode = 'explore';
    feedback(error.message, true);
  } finally {
    connecting = false;
    controls();
  }
});

function rememberEdit() {
  undo.push(structuredClone(state.draft));
}

$('undo').addEventListener('click', () => {
  if (!undo.length) return;
  state.draft = undo.pop();
  if (!state.draft.some(item => item.id === state.selected)) state.selected = state.draft[0]?.id ?? null;
  setSuggestion(null);
  controls();
});

$('color').addEventListener('change', event => {
  const item = state.draft.find(entry => entry.id === state.selected);
  if (!item) return;
  rememberEdit();
  if (!item.manualColor) item.inferredColor = item.color;
  item.color = event.target.value;
  item.manualColor = true;
  controls();
});

$('apply-suggestion').addEventListener('click', () => {
  const sug = state.suggestion;
  if (!sug) return;
  const item = state.draft.find(entry => entry.id === sug.id);
  if (!item) {
    setSuggestion(null);
    return;
  }
  rememberEdit();
  item.x = sug.x;
  item.y = sug.y;
  item.fixed = true;
  item.approximate = false;
  state.selected = item.id;
  setSuggestion(null);
  feedback(`Moved ${item.label} to the clear spot.`);
  controls();
});

$('dismiss-suggestion').addEventListener('click', () => setSuggestion(null));

$('discard').addEventListener('click', () => {
  if (recording) {
    feedback('Stop recording before discarding.');
    return;
  }
  resetDraft();
  $('transcript').value = '';
  feedback('Draft discarded.');
  controls();
  $('map').focus();
});

$('confirm').addEventListener('click', async () => {
  if ($('confirm').disabled) return;
  const transcript = $('transcript').value.trim();
  const origin = draftOrigin;
  const payload = {
    scene: state.scene,
    audience: $('draft-audience').value,
    origin,
    language,
    transcript,
    recordedTranscript,
    corrected: Boolean(sourceAudio && transcript !== recordedTranscript),
    segments: recordedSegments,
    objects: state.draft,
  };
  if (sourceAudio) {
    payload.audioBase64 = await blobToBase64(sourceAudio);
    payload.audioMime = 'audio/wav';
  }
  const photoFile = $('draft-photo')?.files?.[0];
  if (photoFile) {
    payload.photoBase64 = await blobToBase64(photoFile);
    payload.photoMime = photoFile.type || 'image/jpeg';
  }
  const r = await fetch(`/api/memories?as=${encodeURIComponent(viewerId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) {
    feedback((await r.json()).error, true);
    return;
  }
  resetDraft();
  $('transcript').value = '';
  feedback(`${origin} saved to the shared world. Walk to the gold marker.`);
  controls();
  $('map').focus();
});

const canvas = $('map');
function point(event) {
  const rect = canvas.getBoundingClientRect();
  return [(event.clientX - rect.left) * WIDTH / rect.width, (event.clientY - rect.top) * HEIGHT / rect.height];
}

canvas.addEventListener('pointerdown', event => {
  if (state.mode !== 'refine') return;
  const [x, y] = point(event);
  const item = [...state.draft].reverse().find(entry => !entry.offMap && Math.abs(entry.x - x) < 19 && y > entry.y - catalog[entry.kind].height && y < entry.y + 9);
  if (!item) return;
  state.selected = item.id;
  setSuggestion(null);
  drag = { id: item.id, x: item.x, y: item.y, dx: item.x - x, dy: item.y - y, lastAttempt: null, before: structuredClone(state.draft) };
  canvas.setPointerCapture(event.pointerId);
  controls();
});

canvas.addEventListener('pointermove', event => {
  if (!drag) return;
  const item = state.draft.find(entry => entry.id === drag.id);
  if (!item) return;
  const [x, y] = point(event);
  const nextX = Math.round(x + drag.dx);
  const nextY = Math.round(y + drag.dy);
  drag.lastAttempt = [nextX, nextY];
  const others = [...state.saved.filter(i => (i.scene || 'courtyard') === state.scene), ...state.draft]
    .filter(entry => entry !== item && !entry.offMap)
    .map(entry => [entry.x, entry.y, catalog[entry.kind].radius]);
  if (canPlace(nextX, nextY, catalog[item.kind].radius, others)) {
    item.x = nextX;
    item.y = nextY;
    item.fixed = true;
    item.approximate = false;
    if (state.suggestion) setSuggestion(null);
  }
});

canvas.addEventListener('pointerup', () => {
  if (!drag) return;
  const item = state.draft.find(entry => entry.id === drag.id);
  const attempt = drag.lastAttempt;
  if (item && (item.x !== drag.x || item.y !== drag.y)) undo.push(drag.before);
  if (item && attempt && Math.hypot(attempt[0] - item.x, attempt[1] - item.y) > 16) {
    const radius = catalog[item.kind].radius;
    const others = [...state.saved.filter(i => (i.scene || 'courtyard') === state.scene), ...state.draft]
      .filter(entry => entry !== item && !entry.offMap)
      .map(entry => [entry.x, entry.y, catalog[entry.kind].radius]);
    const reason = blockReason(attempt[0], attempt[1], radius, others);
    if (['doorway', 'gate', 'well', 'object'].includes(reason)) {
      const spot = findNearbyClearSpot(attempt[0], attempt[1], radius, others);
      if (spot && (spot[0] !== item.x || spot[1] !== item.y)) {
        setSuggestion({ id: item.id, label: item.label, reason, x: spot[0], y: spot[1], radius });
      }
    }
  }
  drag = null;
  controls();
});

canvas.addEventListener('pointercancel', () => {
  if (drag) state.draft = drag.before;
  drag = null;
  controls();
});

controls();
