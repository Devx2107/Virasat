import { initShell, connectDemoWorld, escapeHtml, blobToBase64, showToast } from './shell.js';
import { arrange, normalizeObjects } from './model.js';

const $ = id => document.getElementById(id);

const BONFIRE_POS = { scene: 'courtyard', x: 242, y: 208 };

let snapshot = null;
let peers = [];
let micMuted = true;
let localVoiceStream = null;
let voiceCtx = null;
const peerConns = new Map(); // peerId -> { pc, gain, audio }

let rewindRecorder = null;
let rewindStream = null;
let rewindChunks = [];
let rewindClipBlob = null;
let draftAudioUrl = '';
let rewindDraftObjects = [];
let rewindAppliedTranscript = '';

const shell = initShell({
  pageId: 'gather',
  isDemo: true,
  onEraChange() {
    renderGather();
  },
  onSoundChange(soundOff) {
    if (soundOff) {
      for (const entry of peerConns.values()) {
        if (entry.gain) entry.gain.gain.value = 0;
        if (entry.audio) entry.audio.muted = true;
      }
    } else {
      for (const entry of peerConns.values()) {
        if (entry.audio) entry.audio.muted = false;
      }
      updateProximityAudio();
    }
  },
  onViewerChange(nextViewerId) {
    micMuted = true;
    stopLocalMic();
    clearRewindBuffer(false);
    resetRewindReview();
    const promptOut = $('gather-prompt-out');
    if (promptOut) {
      promptOut.hidden = true;
      promptOut.textContent = '';
    }
    for (const entry of peerConns.values()) {
      try { entry.pc.close(); } catch {}
    }
    peerConns.clear();
    renderGather();
    worldConn.switchViewer(nextViewerId);
  },
});

const worldConn = connectDemoWorld({
  getViewerId: () => shell.getViewerId(),
  scene: BONFIRE_POS.scene,
  onOpen(ws) {
    ws.send(JSON.stringify({ event: 'move', ...BONFIRE_POS, facing: 'down' }));
  },
  onSnapshot(data) {
    snapshot = data;
    shell.populateViewerSelect(data.members || []);
    shell.syncDestinations(data.destinations || []);
    renderGather();
  },
  onPresence(nextPeers) {
    const viewerId = shell.getViewerId();
    peers = (nextPeers || []).filter(p => p.viewerId !== viewerId);
    updateProximityAudio();
    renderGather();
  },
  onRtcSignal(msg) {
    handleRtcSignal(msg).catch(() => {});
  },
});

function setRewindReviewStatus(msg, isError = false) {
  const el = $('rewind-review-status');
  if (!el) return;
  el.textContent = msg;
  el.dataset.error = String(isError);
}

function setDraftAudio(blob) {
  if (draftAudioUrl) URL.revokeObjectURL(draftAudioUrl);
  draftAudioUrl = blob ? URL.createObjectURL(blob) : '';
  const el = $('draft-audio');
  if (!el) return;
  el.hidden = !draftAudioUrl;
  if (draftAudioUrl) {
    el.src = draftAudioUrl;
  } else {
    el.removeAttribute('src');
    el.load();
  }
}

function resetRewindReview() {
  rewindClipBlob = null;
  rewindDraftObjects = [];
  rewindAppliedTranscript = '';
  setDraftAudio(null);
  if ($('rewind-transcript')) $('rewind-transcript').value = '';
  if ($('rewind-objects')) $('rewind-objects').replaceChildren();
  setRewindReviewStatus('');
  if ($('rewind-review')) $('rewind-review').hidden = true;
}

function renderGather() {
  const viewerId = shell.getViewerId();
  const g = snapshot?.gathering;
  if (!g) return;

  const peerSelect = $('private-peer');
  if (peerSelect && snapshot?.members) {
    const others = snapshot.members.filter(m => m.id !== viewerId);
    const sig = others.map(m => m.id).join(',');
    if (peerSelect.dataset.sig !== sig) {
      peerSelect.replaceChildren(...others.map(m => new Option(m.name, m.id)));
      peerSelect.dataset.sig = sig;
    }
  }

  const inPrivate = Boolean(g.privateCall?.members?.includes(viewerId));
  const myConsent = Boolean(g.consents?.[viewerId]);
  const modeLabel = {
    off: 'Recording off',
    solo: 'Solo mic',
    rewind: 'Memory rewind buffer',
    group: 'Group + AI curation',
  }[g.mode] || 'Recording off';

  const bar = $('gather-status');
  if (bar) {
    bar.textContent = `${micMuted ? 'Mic muted' : 'Mic live'} · ${modeLabel}${inPrivate ? ' · In private call' : ''}${g.pausedReason ? ' — ' + g.pausedReason : ''}`;
    bar.dataset.alert = String(Boolean(g.pausedReason));
  }

  // Update animated bonfire clearing art
  const meName = snapshot?.viewer?.name || 'You';
  const bonfirePeople = [
    { id: viewerId, name: meName, isSelf: true, speaking: !micMuted },
    ...peers.map(p => ({ id: p.id || p.peerId || p.name, name: p.name || 'Relative', isSelf: false, speaking: false })),
  ];
  const fireLit = !micMuted || myConsent || peers.length > 0 || g.mode !== 'off';
  updateBonfireScene({ people: bonfirePeople, fireLit, era: shell.getEra() });

  if ($('gather-mic')) {
    $('gather-mic').textContent = micMuted ? 'Unmute (listen-only)' : 'Mute mic';
  }
  if ($('gather-consent')) {
    $('gather-consent').textContent = myConsent ? 'Withdraw consent' : 'Grant recording consent';
  }
  if ($('gather-ai')) {
    $('gather-ai').textContent = `AI guide: ${g.aiGuide ? 'ON' : 'OFF'}`;
  }
  if ($('gather-suggest')) {
    $('gather-suggest').disabled = !g.aiGuide;
  }
  if ($('private-end')) {
    $('private-end').hidden = !inPrivate;
  }

  if ($('rewind-note')) {
    $('rewind-note').textContent = g.mode === 'rewind'
      ? 'Rolling buffer records strictly AFTER consent. Leaving rewind or withdrawing consent wipes unsaved audio immediately.'
      : 'Ordinary calls and bonfire chats start with recording OFF.';
  }

  const showRewind = g.mode === 'rewind';
  if ($('rewind-controls')) $('rewind-controls').hidden = !showRewind;
  if (!showRewind || !myConsent) clearRewindBuffer(false);
  if ($('rewind-arm')) $('rewind-arm').disabled = !showRewind || !myConsent || Boolean(rewindRecorder);
  if ($('rewind-save')) $('rewind-save').disabled = !rewindChunks.length;
  if ($('rewind-status')) {
    $('rewind-status').hidden = !showRewind;
    if (showRewind && !myConsent) {
      $('rewind-status').textContent = 'Grant recording consent first to start the 60s rolling buffer.';
    }
  }

  const nearby = peers
    .filter(p => p.scene === BONFIRE_POS.scene && Math.hypot(p.x - BONFIRE_POS.x, p.y - BONFIRE_POS.y) < 68)
    .map(p => p.name);

  if ($('gather-earshot')) {
    $('gather-earshot').textContent = inPrivate
      ? 'Private call active: nearby listeners cannot hear either side.'
      : nearby.length
        ? `Who can hear you nearby: ${nearby.join(', ')}`
        : 'No other relatives within earshot right now.';
  }

  if ($('gather-peers')) {
    if (!peers.length) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = 'Only you around the bonfire right now';
      $('gather-peers').replaceChildren(chip);
    } else {
      $('gather-peers').replaceChildren(...peers.map(p => {
        const chip = document.createElement('span');
        chip.className = 'chip';
        const dist = p.scene === BONFIRE_POS.scene
          ? Math.round(Math.hypot(p.x - BONFIRE_POS.x, p.y - BONFIRE_POS.y))
          : null;
        const inEar = dist !== null && dist < 68;
        chip.textContent = dist !== null
          ? `${p.name} · ${p.scene}${inEar ? ' (earshot)' : ` (${dist}px away)`}`
          : `${p.name} · ${p.scene || 'courtyard'}`;
        return chip;
      }));
    }
  }

  document.querySelectorAll('[data-recmode]').forEach(btn => {
    const active = btn.dataset.recmode === g.mode;
    btn.style.borderColor = active ? 'var(--gold)' : '';
    btn.setAttribute('aria-pressed', String(active));
  });

  renderCurationDrafts();
}

function renderCurationDrafts() {
  const viewerId = shell.getViewerId();
  const drafts = snapshot?.curationDrafts || [];
  const wrap = $('curation-list');
  if (!wrap) return;

  if (!drafts.length) {
    wrap.innerHTML = '<p class="evidence-sub">No active AI curation drafts yet. Turn on Group + AI mode to collect a multi-speaker bonfire draft.</p>';
    return;
  }

  wrap.replaceChildren(...drafts.map(d => {
    const box = document.createElement('div');
    box.className = 'card-box mt-6';
    const daysLeft = Math.max(0, Math.ceil((Date.parse(d.expiresAt) - Date.now()) / 86400000));
    box.innerHTML = `<h4>${escapeHtml(d.title)}</h4>
      <small>v${d.version} · ${escapeHtml(String(d.status || '').toUpperCase())} · Expires in ${daysLeft}d (from first draft)</small>
      <p class="evidence-sub">${escapeHtml(d.summary)}</p>`;

    for (const seg of d.segments || []) {
      const s = document.createElement('div');
      s.className = 'seg';
      s.dataset.state = seg.state;
      s.innerHTML = `<strong>${escapeHtml(seg.speakerName)}</strong> · <span>${escapeHtml(seg.state)}</span><p>“${escapeHtml(seg.text)}”</p>`;

      if (d.status === 'pending' && (seg.speakerId === viewerId || d.ownerId === viewerId)) {
        const row = document.createElement('div');
        row.className = 'vote-row';
        const appBtn = document.createElement('button');
        appBtn.type = 'button';
        appBtn.className = 'mini approve';
        appBtn.textContent = 'Approve';
        appBtn.addEventListener('click', () => reviewSeg(d.id, seg.id, 'approve'));

        const decBtn = document.createElement('button');
        decBtn.type = 'button';
        decBtn.className = 'mini danger';
        decBtn.textContent = 'Decline & rebuild';
        decBtn.addEventListener('click', () => reviewSeg(d.id, seg.id, 'decline'));

        const xBtn = document.createElement('button');
        xBtn.type = 'button';
        xBtn.className = 'mini';
        xBtn.textContent = seg.overlapWarning ? 'Restore clip' : 'Omit crosstalk';
        xBtn.addEventListener('click', () => reviewSeg(d.id, seg.id, 'crosstalk'));

        row.append(appBtn, decBtn, xBtn);
        s.appendChild(row);

        const maxDur = Number(seg.durationSec) || 60;
        const initStart = Number(seg.startSec ?? 0);
        const initEnd = Number(seg.endSec ?? maxDur);

        const trimRow = document.createElement('div');
        trimRow.className = 'trim-row';

        const stSlider = document.createElement('input');
        stSlider.type = 'range';
        stSlider.className = 'trim-slider';
        stSlider.min = '0';
        stSlider.max = String(Math.max(0, maxDur - 1));
        stSlider.value = String(initStart);
        stSlider.setAttribute('aria-label', 'Trim start slider');

        const stIn = document.createElement('input');
        stIn.type = 'number';
        stIn.min = '0';
        stIn.max = String(Math.max(0, maxDur - 1));
        stIn.value = String(initStart);
        stIn.setAttribute('aria-label', 'Trim start seconds');

        const enIn = document.createElement('input');
        enIn.type = 'number';
        enIn.min = '1';
        enIn.max = String(maxDur);
        enIn.value = String(initEnd);
        enIn.setAttribute('aria-label', 'Trim end seconds');

        const enSlider = document.createElement('input');
        enSlider.type = 'range';
        enSlider.className = 'trim-slider';
        enSlider.min = '1';
        enSlider.max = String(maxDur);
        enSlider.value = String(initEnd);
        enSlider.setAttribute('aria-label', 'Trim end slider');

        stSlider.addEventListener('input', () => {
          const val = Math.min(Number(stSlider.value), Math.max(0, Number(enIn.value) - 1));
          stSlider.value = String(val);
          stIn.value = String(val);
        });
        stIn.addEventListener('input', () => {
          stSlider.value = stIn.value;
        });
        enSlider.addEventListener('input', () => {
          const val = Math.max(Number(enSlider.value), Number(stIn.value) + 1);
          enSlider.value = String(val);
          enIn.value = String(val);
        });
        enIn.addEventListener('input', () => {
          enSlider.value = enIn.value;
        });

        const trimDetails = document.createElement('details');
        trimDetails.className = 'sp-inline-toggle';
        const trimSummary = document.createElement('summary');
        trimSummary.textContent = 'Trim segment';
        trimDetails.appendChild(trimSummary);

        const trBtn = document.createElement('button');
        trBtn.type = 'button';
        trBtn.className = 'mini trim-apply';
        trBtn.textContent = 'Apply trim';
        trBtn.addEventListener('click', () => reviewSeg(d.id, seg.id, 'trim', {
          startSec: Number(stIn.value),
          endSec: Number(enIn.value),
        }));

        trimRow.append('Start (s)', stSlider, stIn, 'End (s)', enSlider, enIn, trBtn);
        trimDetails.appendChild(trimRow);
        s.appendChild(trimDetails);
      }
      box.appendChild(s);
    }

    if (d.status === 'pending' && d.ownerId === viewerId) {
      const pub = document.createElement('button');
      pub.type = 'button';
      pub.className = 'primary w-full';
      pub.disabled = !d.allApproved;
      pub.textContent = d.allApproved
        ? 'Publish approved story to courtyard'
        : `Waiting for all speakers to approve v${d.version}`;
      pub.addEventListener('click', async () => {
        pub.disabled = true;
        try {
          const r = await fetch(`/api/curation/publish?as=${encodeURIComponent(viewerId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ draftId: d.id }),
          });
          const err = r.ok ? null : await r.json().catch(() => ({}));
          showToast(r.ok ? 'Approved story added to the courtyard.' : (err?.error || 'Could not publish story.'));
          if (!r.ok) pub.disabled = false;
        } catch {
          pub.disabled = false;
          showToast('Network error while publishing story.');
        }
      });
      box.appendChild(pub);
    }
    return box;
  }));
}

async function reviewSeg(draftId, segmentId, decision, extra = {}) {
  const viewerId = shell.getViewerId();
  try {
    const r = await fetch(`/api/curation/review?as=${encodeURIComponent(viewerId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftId, segmentId, decision, ...extra }),
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      showToast(err.error || 'Could not update clip.');
    } else if (decision === 'decline') showToast('Removed declined clip and rebuilt draft. Remaining speakers must approve the new version.');
    else if (decision === 'crosstalk') showToast('Updated overlapping crosstalk flag and rebuilt draft version (original 7-day expiry kept).');
    else if (decision === 'trim') showToast('Saved clip trim window and reset approvals for the new draft version.');
    else showToast('Clip approved.');
  } catch {
    showToast('Network error while reviewing clip.');
  }
}

async function postGather(body) {
  const viewerId = shell.getViewerId();
  try {
    const r = await fetch(`/api/gathering?as=${encodeURIComponent(viewerId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      showToast(err.error || 'Could not update gathering.');
    }
  } catch {
    showToast('Network error while updating gathering.');
  }
}

// Memory rewind rolling 60-second buffer (post-consent ONLY; auto-clears on revoke/exit)
function clearRewindBuffer(announce = true) {
  if (rewindRecorder && rewindRecorder.state !== 'inactive') {
    try { rewindRecorder.stop(); } catch {}
  }
  rewindStream?.getTracks().forEach(t => t.stop());
  rewindRecorder = null;
  rewindStream = null;
  rewindChunks = [];
  if ($('rewind-save')) $('rewind-save').disabled = true;
  if ($('rewind-arm')) {
    const viewerId = shell.getViewerId();
    $('rewind-arm').disabled = snapshot?.gathering?.mode !== 'rewind' || !snapshot?.gathering?.consents?.[viewerId];
  }
  if ($('rewind-status')) {
    $('rewind-status').textContent = announce ? 'Rolling buffer cleared. Unsaved audio discarded.' : '';
  }
}

$('rewind-arm')?.addEventListener('click', async () => {
  const viewerId = shell.getViewerId();
  if (!snapshot?.gathering?.consents?.[viewerId]) {
    showToast('Grant recording consent first.');
    return;
  }
  if (rewindRecorder) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    rewindStream = stream;
    rewindChunks = [];
    const mime = ['audio/webm', 'audio/ogg', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)) || 'audio/webm';
    rewindRecorder = new MediaRecorder(stream, { mimeType: mime });
    rewindRecorder.ondataavailable = e => {
      if (!e.data?.size) return;
      const activeViewer = shell.getViewerId();
      if (!snapshot?.gathering?.consents?.[activeViewer] || snapshot?.gathering?.mode !== 'rewind') {
        clearRewindBuffer(true);
        return;
      }
      const now = Date.now();
      rewindChunks.push({ blob: e.data, ts: now, mime });
      const cutoff = now - 60_000;
      rewindChunks = rewindChunks.filter(c => c.ts >= cutoff);
      const secs = Math.min(60, Math.max(1, Math.round((now - rewindChunks[0].ts) / 1000) + 1));
      if ($('rewind-status')) $('rewind-status').textContent = `Post-consent buffer active: ~${secs}s kept (max 60s).`;
      if ($('rewind-save')) $('rewind-save').disabled = false;
    };
    rewindRecorder.start(2000);
    $('rewind-arm').disabled = true;
    $('rewind-status').textContent = 'Post-consent buffer armed (starts recording now; nothing earlier included).';
  } catch {
    $('rewind-status').textContent = 'Microphone unavailable for rolling buffer.';
  }
});

$('rewind-save')?.addEventListener('click', () => {
  if (!rewindChunks.length) return;
  const mime = rewindChunks[0].mime || 'audio/webm';
  const clip = new Blob(rewindChunks.map(c => c.blob), { type: mime });
  rewindClipBlob = clip;
  rewindDraftObjects = [];
  rewindAppliedTranscript = '';
  setDraftAudio(clip);
  if ($('rewind-objects')) $('rewind-objects').replaceChildren();
  if ($('rewind-review')) $('rewind-review').hidden = false;
  setRewindReviewStatus('Clip captured from post-consent buffer. Add a note or preview objects, then save to Courtyard.');
  showToast('Saved last post-consent buffer for review below.');
});

$('rewind-clear')?.addEventListener('click', () => clearRewindBuffer(true));

$('rewind-dictate')?.addEventListener('click', async () => {
  if (!rewindClipBlob) {
    showToast('Capture a rewind clip first.');
    return;
  }
  if (!shell.isKeyReady()) {
    shell.openKeyDialog();
    return;
  }
  $('rewind-dictate').disabled = true;
  setRewindReviewStatus('Cleaning clip speech with Sarvam Dictate…');
  try {
    const audioBase64 = await blobToBase64(rewindClipBlob);
    const r = await fetch('/api/dictate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64, mime: rewindClipBlob.type || 'audio/webm', language: 'auto' }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 409) shell.openKeyDialog();
      throw new Error(d.error || 'Could not refine clip.');
    }
    if (d.text && $('rewind-transcript')) $('rewind-transcript').value = d.text;
    const fixed = d.corrections?.length || 0;
    setRewindReviewStatus(`Dictate (${d.elapsedMs}ms · ${d.vocabularyCount} terms · ${fixed} correction${fixed === 1 ? '' : 's'})`);
  } catch (err) {
    setRewindReviewStatus(err.message || 'Dictate failed.', true);
  } finally {
    $('rewind-dictate').disabled = false;
  }
});

$('rewind-interpret')?.addEventListener('click', async () => {
  const transcript = $('rewind-transcript')?.value.trim() || '';
  if (!transcript) {
    setRewindReviewStatus('Write or transcribe a memory note first.', true);
    return;
  }
  if (!shell.isKeyReady()) {
    shell.openKeyDialog();
    return;
  }
  $('rewind-interpret').disabled = true;
  setRewindReviewStatus('Finding courtyard objects with Sarvam 105B…');
  try {
    const r = await fetch('/api/interpret', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 409) shell.openKeyDialog();
      throw new Error(d.error || 'Could not interpret transcript.');
    }
    const courtyardSaved = (snapshot?.objects || []).filter(o => (o.scene || 'courtyard') === 'courtyard');
    rewindDraftObjects = arrange(normalizeObjects(d.objects), [], courtyardSaved);
    rewindAppliedTranscript = transcript;
    if ($('rewind-objects')) {
      $('rewind-objects').replaceChildren(...rewindDraftObjects.map(obj => {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = `${obj.label}${obj.color ? ` (${obj.color})` : ''}${obj.offMap ? ' · journal only' : ''}`;
        return chip;
      }));
    }
    setRewindReviewStatus(
      rewindDraftObjects.length
        ? `Preview ready: ${rewindDraftObjects.length} object${rewindDraftObjects.length === 1 ? '' : 's'} extracted via Sarvam 105B (${d.elapsedMs || 0}ms).`
        : 'No physical objects extracted — saving will place a bonfire memory marker in the Courtyard.'
    );
  } catch (err) {
    setRewindReviewStatus(err.message || 'Interpretation failed.', true);
  } finally {
    $('rewind-interpret').disabled = false;
  }
});

$('rewind-discard')?.addEventListener('click', () => {
  resetRewindReview();
  showToast('Rewind clip discarded.');
});

$('rewind-publish')?.addEventListener('click', async () => {
  const viewerId = shell.getViewerId();
  const transcript = $('rewind-transcript')?.value.trim() || '';
  if (!transcript && !rewindClipBlob) {
    setRewindReviewStatus('Add a note or clip before saving.', true);
    return;
  }
  const finalTranscript = transcript || 'Saved from 60-second bonfire memory rewind.';
  const objectsToSave = rewindAppliedTranscript === finalTranscript && rewindDraftObjects.length
    ? rewindDraftObjects
    : [{
      id: 'rewind-marker',
      kind: 'unknown',
      label: 'Bonfire clip',
      quote: finalTranscript.slice(0, 120),
      x: BONFIRE_POS.x,
      y: BONFIRE_POS.y,
      fixed: true,
      approximate: true,
    }];

  $('rewind-publish').disabled = true;
  setRewindReviewStatus('Saving rewind clip to Courtyard…');
  try {
    const payload = {
      scene: BONFIRE_POS.scene,
      audience: $('rewind-audience')?.value || 'family',
      origin: 'Memory rewind',
      language: '',
      transcript: finalTranscript,
      objects: objectsToSave,
    };
    if (rewindClipBlob) {
      payload.audioBase64 = await blobToBase64(rewindClipBlob);
      payload.audioMime = rewindClipBlob.type || 'audio/webm';
    }
    const r = await fetch(`/api/memories?as=${encodeURIComponent(viewerId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Could not save clip.');
    resetRewindReview();
    showToast('Rewind clip saved to the Courtyard.');
  } catch (err) {
    setRewindReviewStatus(err.message || 'Could not save clip.', true);
  } finally {
    $('rewind-publish').disabled = false;
  }
});

// Live WebRTC proximity voice helpers (muted by default; connects only after unmuting)
function ensureVoiceCtx() {
  if (!voiceCtx) voiceCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (voiceCtx.state === 'suspended') voiceCtx.resume().catch(() => {});
  return voiceCtx;
}

function computePeerGain(peer) {
  if (shell.isSoundOff()) return 0;
  const viewerId = shell.getViewerId();
  const g = snapshot?.gathering;
  const pc = g?.privateCall?.members;
  if (pc) {
    const amIn = pc.includes(viewerId);
    const peerIn = pc.includes(peer.viewerId);
    return amIn && peerIn ? 1 : 0; // Private call: outsiders hear neither side.
  }
  if (peer.scene !== BONFIRE_POS.scene) return 0;
  const dist = Math.hypot(peer.x - BONFIRE_POS.x, peer.y - BONFIRE_POS.y);
  if (dist <= 68) return 1;
  if (dist >= 135) return 0;
  return +(1 - (dist - 68) / (135 - 68)).toFixed(2);
}

function updateProximityAudio() {
  for (const [pid, entry] of peerConns.entries()) {
    const peer = peers.find(p => p.viewerId === pid);
    if (!peer) {
      try { entry.pc.close(); } catch {}
      peerConns.delete(pid);
      continue;
    }
    if (entry.gain) entry.gain.gain.value = computePeerGain(peer);
  }
}

function getOrCreatePeer(peerId) {
  if (peerConns.has(peerId)) return peerConns.get(peerId);
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  const entry = { pc, gain: null, audio: new Audio() };
  entry.audio.autoplay = true;
  entry.audio.muted = shell.isSoundOff();
  if (localVoiceStream) {
    for (const track of localVoiceStream.getAudioTracks()) pc.addTrack(track, localVoiceStream);
  }
  pc.onicecandidate = e => {
    if (e.candidate) {
      worldConn.send({ event: 'rtc.ice', to: peerId, data: e.candidate });
    }
  };
  pc.ontrack = e => {
    const stream = e.streams[0];
    if (!stream) return;
    try {
      const ctx = ensureVoiceCtx();
      const src = ctx.createMediaStreamSource(stream);
      const gain = ctx.createGain();
      entry.gain = gain;
      src.connect(gain);
      gain.connect(ctx.destination);
      updateProximityAudio();
    } catch {
      entry.audio.srcObject = stream;
    }
  };
  peerConns.set(peerId, entry);
  return entry;
}

async function startVoiceConnections() {
  for (const peer of peers) {
    if (peerConns.has(peer.viewerId)) continue;
    const { pc } = getOrCreatePeer(peer.viewerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    worldConn.send({ event: 'rtc.offer', to: peer.viewerId, data: offer });
  }
}

async function handleRtcSignal(msg) {
  const { event, from, data } = msg;
  const entry = getOrCreatePeer(from);
  if (event === 'rtc.offer') {
    await entry.pc.setRemoteDescription(new RTCSessionDescription(data));
    const answer = await entry.pc.createAnswer();
    await entry.pc.setLocalDescription(answer);
    worldConn.send({ event: 'rtc.answer', to: from, data: answer });
  } else if (event === 'rtc.answer') {
    await entry.pc.setRemoteDescription(new RTCSessionDescription(data));
  } else if (event === 'rtc.ice' && data) {
    await entry.pc.addIceCandidate(new RTCIceCandidate(data));
  }
}

function stopLocalMic() {
  if (localVoiceStream) {
    for (const t of localVoiceStream.getAudioTracks()) t.enabled = false;
  }
}

$('gather-mic')?.addEventListener('click', async () => {
  if (micMuted) {
    try {
      if (!localVoiceStream) {
        localVoiceStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      }
      for (const t of localVoiceStream.getAudioTracks()) t.enabled = true;
      micMuted = false;
      ensureVoiceCtx();
      await startVoiceConnections();
    } catch {
      showToast('Microphone access unavailable — staying in listen-only mode.');
      micMuted = true;
    }
  } else {
    micMuted = true;
    stopLocalMic();
  }
  renderGather();
});

$('gather-consent')?.addEventListener('click', () => {
  const viewerId = shell.getViewerId();
  const current = Boolean(snapshot?.gathering?.consents?.[viewerId]);
  postGather({ consent: !current });
});

$('gather-ai')?.addEventListener('click', () => {
  postGather({ aiGuide: !(snapshot?.gathering?.aiGuide ?? true) });
});

$('gather-suggest')?.addEventListener('click', async () => {
  const viewerId = shell.getViewerId();
  const btn = $('gather-suggest');
  const out = $('gather-prompt-out');
  if (!out) return;
  if (btn) btn.disabled = true;
  out.hidden = false;
  out.textContent = 'Finding a question grounded only in group-accessible memories…';
  try {
    const peerIds = peers.map(p => p.viewerId).filter(Boolean);
    const r = await fetch(`/api/gathering/suggest?as=${encodeURIComponent(viewerId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participants: [viewerId, ...peerIds] }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Could not suggest a prompt.');
    out.textContent = `Bonfire prompt: “${d.question}” — ${d.note}${d.elapsedMs ? ` (${d.elapsedMs}ms)` : ''}`;
  } catch (err) {
    out.textContent = err.message || 'Could not suggest a prompt.';
  } finally {
    if (btn) btn.disabled = false;
  }
});

document.querySelectorAll('[data-recmode]').forEach(btn => {
  btn.addEventListener('click', () => postGather({ mode: btn.dataset.recmode }));
});

$('private-start')?.addEventListener('click', () => {
  const peer = $('private-peer')?.value;
  if (peer) postGather({ privateCallWith: peer });
});

$('private-end')?.addEventListener('click', () => {
  micMuted = true;
  stopLocalMic();
  postGather({ endPrivateCall: true });
});

window.addEventListener('virasat:call-ended', () => {
  micMuted = true;
  stopLocalMic();
});

// =========================================================================
// Animated Pixel-Art Bonfire Clearing (shows fire intensity & seated peers)
// =========================================================================
const bonfireState = {
  people: [{ id: 'self', name: 'You', isSelf: true, speaking: false }],
  fireLit: false,
  era: shell.getEra(),
};

const BONFIRE_PALETTES = {
  twilight: {
    sky: '#18203a',
    skyLow: '#232c4c',
    ground: '#2b2834',
    clearing: '#3c3430',
    tile: '#483e38',
    star: '#ffe8b5',
    stone: '#6f7385',
    stoneHi: '#9095a8',
    log: '#5b3922',
    logHi: '#7b5030',
    labelBg: 'rgba(14,18,30,0.78)',
    labelInk: '#f8f4ec',
    selfLabelInk: '#ffd278',
  },
  '1940s': {
    sky: '#241a13',
    skyLow: '#332419',
    ground: '#32251c',
    clearing: '#463426',
    tile: '#533e2d',
    star: '#f8c978',
    stone: '#7b6b59',
    stoneHi: '#9e8b74',
    log: '#54331d',
    logHi: '#76492a',
    labelBg: 'rgba(24,18,13,0.82)',
    labelInk: '#f9eedc',
    selfLabelInk: '#f8c978',
  },
  afternoon: {
    sky: '#ead8b8',
    skyLow: '#e2cba5',
    ground: '#cfb48c',
    clearing: '#d9c098',
    tile: '#cbb086',
    star: '#fff7e2',
    stone: '#8b8072',
    stoneHi: '#aba090',
    log: '#6d4528',
    logHi: '#8d5d38',
    labelBg: 'rgba(255,252,246,0.92)',
    labelInk: '#252019',
    selfLabelInk: '#8a4b00',
  },
};

const SHIRT_COLORS = ['#d86a43', '#49a08b', '#7b6fd6', '#d6a03c', '#c95c7a', '#4f8dc4', '#8e6b4a'];

function updateBonfireScene({ people, fireLit, era }) {
  if (Array.isArray(people) && people.length) bonfireState.people = people;
  if (typeof fireLit === 'boolean') bonfireState.fireLit = fireLit;
  if (era) bonfireState.era = era;
  const countEl = $('bonfire-count');
  if (countEl) {
    const n = bonfireState.people.length;
    countEl.textContent = n === 1
      ? (bonfireState.fireLit ? '1 by the fire · lit' : '1 by the fire')
      : `${n} gathered · fire lit`;
  }
}

function drawPixelPerson(ctx, x, y, color, person, tick, pal, isBackRow = false) {
  const bob = shell.isReducedMotion() ? 0 : (Math.sin(tick * 0.08 + x * 0.1) > 0.35 ? -1 : 0);
  const py = Math.round(y) + bob;
  const px = Math.round(x);

  // Soft shadow / mat under seated figure
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(px - 7, Math.round(y) + 4, 14, 4);

  // Active speaking / self highlight rings (double expanding soundwave!)
  if (person.speaking) {
    const rMod = shell.isReducedMotion() ? 0 : (tick * 0.55) % 8;
    ctx.strokeStyle = 'rgba(86,216,186,0.92)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(px, Math.round(y) + 5, 10 + rMod, 4 + rMod * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (!shell.isReducedMotion()) {
      ctx.globalAlpha = Math.max(0, 1 - rMod / 8) * 0.65;
      ctx.strokeStyle = '#ffe082';
      ctx.beginPath();
      ctx.ellipse(px, Math.round(y) + 5, 13 + rMod * 1.15, 5 + rMod * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Seated legs / shawl base
  ctx.fillStyle = '#3b332f';
  ctx.fillRect(px - 6, py + 1, 12, 5);
  // Torso (kurta)
  ctx.fillStyle = color;
  ctx.fillRect(px - 5, py - 7, 10, 9);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(px - 4, py - 6, 3, 6);
  // Head
  ctx.fillStyle = '#d49a6a';
  ctx.fillRect(px - 4, py - 15, 8, 8);
  // Hair
  ctx.fillStyle = person.isSelf ? '#2a1d17' : '#3d2c24';
  ctx.fillRect(px - 4, py - 16, 8, 3);
  ctx.fillRect(px - 5, py - 14, 1, 4);
  ctx.fillRect(px + 4, py - 14, 1, 4);
  // Tiny eyes
  ctx.fillStyle = '#1b1410';
  ctx.fillRect(px - 2, py - 11, 1, 1);
  ctx.fillRect(px + 1, py - 11, 1, 1);

  // Name tag (above head for back-row figures so the fire never overlaps it)
  const shortName = String(person.isSelf ? 'You' : (person.name || 'Guest')).split(' ')[0].slice(0, 10);
  ctx.font = '600 8px "Instrument Sans", sans-serif';
  const tw = ctx.measureText(shortName).width;
  const tagY = isBackRow ? (py - 22) : (Math.round(y) + 14);
  ctx.fillStyle = pal.labelBg;
  ctx.fillRect(Math.round(px - tw / 2 - 4), tagY - 7, Math.round(tw + 8), 10);
  ctx.fillStyle = person.isSelf ? pal.selfLabelInk : pal.labelInk;
  ctx.textAlign = 'center';
  ctx.fillText(shortName, px, tagY + 1);
}

function drawBonfireFrame(ctx, w, h, tick) {
  const pal = BONFIRE_PALETTES[bonfireState.era] || BONFIRE_PALETTES.twilight;
  const cx = w / 2;
  const cy = 92;
  const count = bonfireState.people.length;
  const lit = bonfireState.fireLit || count > 1;
  const intensity = lit ? Math.min(1.5, 0.85 + (count - 1) * 0.22) : 0.64;
  const reduced = shell.isReducedMotion();
  const isSunlit = bonfireState.era === 'afternoon';

  // Sky band + soft moon in twilight/1940s
  ctx.fillStyle = pal.sky;
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = pal.skyLow;
  ctx.fillRect(0, 32, w, 16);

  if (!isSunlit) {
    // Glowing crescent/full moon over courtyard trees
    ctx.fillStyle = 'rgba(255, 240, 194, 0.16)';
    ctx.beginPath();
    ctx.arc(258, 18, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c8';
    ctx.beginPath();
    ctx.arc(258, 18, 6, 0, Math.PI * 2);
    ctx.fill();
    // Twinkling stars
    const stars = [[24,14],[68,22],[118,10],[186,18],[226,9],[282,24],[304,13],[44,30],[156,28],[96,24],[206,11]];
    stars.forEach(([sx, sy], i) => {
      ctx.globalAlpha = reduced ? 0.55 : (0.35 + 0.5 * Math.sin(tick * 0.09 + i * 1.7));
      ctx.fillStyle = pal.star;
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
    });
    ctx.globalAlpha = 1;
  }

  // Courtyard low wall silhouette + festive brass lantern
  ctx.fillStyle = isSunlit ? '#bfa37c' : '#1f2336';
  ctx.fillRect(0, 42, w, 10);
  for (let wx = 6; wx < w; wx += 22) {
    ctx.fillStyle = isSunlit ? '#cbb088' : '#2a3048';
    ctx.fillRect(wx, 39, 10, 4);
  }
  // Tiny distant veranda roof silhouette center-back
  ctx.fillStyle = isSunlit ? '#9d5849' : '#231f33';
  ctx.fillRect(108, 30, 104, 12);
  ctx.fillStyle = isSunlit ? '#b96e59' : '#2e2942';
  ctx.fillRect(104, 34, 112, 4);
  // Warm arched doorway glint in background
  ctx.fillStyle = 'rgba(255, 198, 96, 0.35)';
  ctx.fillRect(154, 36, 12, 8);

  // Courtyard ground & warm cobblestone clearing oval
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, 48, w, h - 48);
  // Subtle paving speckles
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = isSunlit ? 'rgba(130, 96, 62, 0.16)' : 'rgba(255, 224, 170, 0.05)';
    ctx.fillRect((i * 47 + 12) % w, 54 + ((i * 29) % 94), 8, 3);
  }
  ctx.fillStyle = pal.clearing;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 134, 48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isSunlit ? 'rgba(148, 108, 66, 0.25)' : 'rgba(255, 210, 128, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 134, 48, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Flanking silhouetted neem/mango trees around clearing edges
  const leafDark = isSunlit ? '#42663c' : '#182421';
  const leafMid = isSunlit ? '#57824a' : '#22332c';
  const trunkCol = isSunlit ? '#5c3f28' : '#201918';
  const sway = reduced ? 0 : Math.round(Math.sin(tick * 0.05) * 1);
  // Left tree
  ctx.fillStyle = trunkCol; ctx.fillRect(18, 22, 10, 56);
  ctx.fillStyle = leafDark; ctx.fillRect(0, 2, 46 + sway, 32); ctx.fillRect(0, 30, 36 + sway, 14);
  ctx.fillStyle = leafMid; ctx.fillRect(6 + sway, 6, 30, 18); ctx.fillRect(2, 24, 20, 10);
  // Right tree
  ctx.fillStyle = trunkCol; ctx.fillRect(292, 24, 10, 54);
  ctx.fillStyle = leafDark; ctx.fillRect(272 - sway, 4, 48, 30); ctx.fillRect(284 - sway, 30, 36, 14);
  ctx.fillStyle = leafMid; ctx.fillRect(280 - sway, 8, 30, 16); ctx.fillRect(296 - sway, 24, 20, 10);

  // Festive overhead string lights between left and right trees
  const sagPts = [[36,34],[72,42],[112,47],[160,49],[208,47],[248,42],[284,34]];
  ctx.strokeStyle = isSunlit ? 'rgba(90, 68, 48, 0.55)' : 'rgba(200, 180, 140, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  sagPts.forEach(([lx, ly], i) => (i ? ctx.lineTo(lx, ly) : ctx.moveTo(lx, ly)));
  ctx.stroke();
  sagPts.forEach(([lx, ly], i) => {
    const pulse = reduced ? 0.85 : (0.65 + 0.35 * Math.sin(tick * 0.14 + i * 1.1));
    ctx.globalAlpha = 0.34 * pulse;
    ctx.fillStyle = '#ffbe4f';
    ctx.beginPath(); ctx.arc(lx, ly + 1, 5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = i % 2 === 0 ? '#ffe494' : '#ffaa3b';
    ctx.fillRect(lx - 1, ly, 2, 2);
  });

  // Cozy woven charpai (left edge) & clay matka (right edge) + steaming steel chai glasses!
  ctx.fillStyle = '#5c3c26';
  ctx.fillRect(36, 70, 3, 10); ctx.fillRect(68, 70, 3, 10);
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(34, 64, 40, 7);
  ctx.fillStyle = '#c49664';
  ctx.fillRect(36, 65, 36, 5);
  ctx.fillStyle = '#9e4b45';
  ctx.fillRect(38, 66, 32, 3);
  // Two tiny steaming steel chai tumblers on the charpai corner
  for (const gx of [46, 53]) {
    ctx.fillStyle = '#cfd8df'; ctx.fillRect(gx, 60, 4, 5);
    ctx.fillStyle = '#a46438'; ctx.fillRect(gx + 1, 61, 2, 1);
    if (!reduced) {
      const st = ((tick + gx) % 24) / 24;
      ctx.globalAlpha = (1 - st) * 0.55;
      ctx.fillStyle = '#fff8ec';
      ctx.fillRect(gx + 1, Math.round(58 - st * 8), 2, 2);
      ctx.globalAlpha = 1;
    }
  }
  // Terracotta matka on right
  ctx.fillStyle = '#a4573a';
  ctx.beginPath(); ctx.ellipse(274, 73, 7, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c97856';
  ctx.fillRect(270, 66, 8, 3);
  ctx.fillStyle = '#e09a72';
  ctx.fillRect(271, 70, 2, 3);
  // Warm brass floor lantern beside charpai
  ctx.fillStyle = 'rgba(255, 200, 96, 0.28)';
  ctx.beginPath(); ctx.arc(84, 73, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c4923e'; ctx.fillRect(82, 70, 4, 6);
  ctx.fillStyle = '#fff0b2'; ctx.fillRect(83, 71, 2, 3);
  // Clickable brass firewood flash when tossed!
  if (bonfireBurst > 0) {
    ctx.fillStyle = `rgba(255, 224, 130, ${(bonfireBurst * 0.26).toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(cx, cy, 86, 36, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Warm radial firelight pool
  const glowR = (lit ? 68 : 44) * intensity + (reduced ? 0 : Math.sin(tick * 0.16) * 4);
  const grad = ctx.createRadialGradient(cx, cy - 2, 4, cx, cy, glowR);
  grad.addColorStop(0, lit ? 'rgba(255, 202, 98, 0.62)' : 'rgba(255, 168, 72, 0.44)');
  grad.addColorStop(0.55, lit ? 'rgba(244, 132, 48, 0.26)' : 'rgba(244, 118, 42, 0.16)');
  grad.addColorStop(1, 'rgba(244, 132, 48, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, glowR * 1.4, glowR * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  // Compute seat positions — when solo, sit cozily BESIDE the fire so flames always shine clear!
  const visiblePeople = bonfireState.people.slice(0, 8);
  const seats = visiblePeople.map((p, i) => {
    if (visiblePeople.length === 1) {
      return {
        person: p,
        x: cx - 50,
        y: cy + 8,
        color: SHIRT_COLORS[0],
      };
    }
    let angle;
    if (visiblePeople.length === 2) angle = i === 0 ? Math.PI : 0;
    else angle = Math.PI / 2 + (i / visiblePeople.length) * Math.PI * 2;
    const rx = visiblePeople.length <= 2 ? 56 : 84;
    const ry = visiblePeople.length <= 2 ? 6 : 28;
    return {
      person: p,
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
      color: SHIRT_COLORS[i % SHIRT_COLORS.length],
    };
  });

  // Back-row figures (behind the firepit)
  seats.filter(s => s.y < cy - 2).sort((a, b) => a.y - b.y).forEach(s => {
    drawPixelPerson(ctx, s.x, s.y, s.color, s.person, tick, pal, true);
  });

  // Stone firepit ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sx = Math.round(cx + Math.cos(a) * 14);
    const sy = Math.round(cy + Math.sin(a) * 6);
    ctx.fillStyle = i % 2 === 0 ? pal.stone : pal.stoneHi;
    ctx.fillRect(sx - 3, sy - 2, 6, 4);
  }

  // Crossed wooden logs
  ctx.fillStyle = pal.log;
  ctx.fillRect(cx - 10, cy - 2, 20, 4);
  ctx.fillRect(cx - 8, cy - 4, 16, 4);
  ctx.fillStyle = pal.logHi;
  ctx.fillRect(cx - 7, cy - 3, 14, 2);

  // Flame layers (always a cozy crackling ember fire, soaring higher when lit/unmuted!)
  const fFlicker = reduced ? 0 : Math.sin(tick * 0.35) * 3;
  const fHeight = lit ? Math.round((19 + fFlicker) * Math.min(1.28, intensity)) : Math.round(13 + fFlicker * 0.6);
  // Outer orange flame
  ctx.fillStyle = '#e85d22';
  ctx.fillRect(cx - 7, cy - 5, 14, 5);
  ctx.fillRect(cx - 5, cy - fHeight + 2, 10, Math.max(3, fHeight - 4));
  // Middle amber flame
  ctx.fillStyle = '#f8a52c';
  ctx.fillRect(cx - 4, cy - Math.max(4, fHeight - 3), 8, Math.max(3, fHeight - 5));
  // Inner bright cream core
  ctx.fillStyle = '#fff0b2';
  ctx.fillRect(cx - 2, cy - Math.max(3, Math.round(fHeight * 0.55)), 4, Math.max(2, Math.round(fHeight * 0.45)));

  // Gentle curling smoke wisps & embers (always alive when not reduced!)
  if (!reduced) {
    for (let i = 0; i < 4; i++) {
      const life = ((tick * 0.75 + i * 21) % 60) / 60;
      const sx = Math.round(cx + Math.sin(tick * 0.05 + i * 1.9) * (3 + life * 10));
      const sy = Math.round(cy - 18 - life * 48);
      ctx.globalAlpha = (1 - life) * 0.24;
      ctx.fillStyle = '#dcd7d0';
      ctx.fillRect(sx, sy, 4 + Math.floor(life * 4), 3 + Math.floor(life * 2));
    }
    for (let i = 0; i < (lit ? 9 : 5); i++) {
      const life = ((tick * 1.35 + i * 17) % 48) / 48;
      const sx = Math.round(cx + Math.sin(tick * 0.09 + i * 2.1) * (5 + life * 14));
      const sy = Math.round(cy - 10 - life * 40);
      ctx.globalAlpha = 1 - life;
      ctx.fillStyle = i % 3 === 0 ? '#fff0a8' : (i % 2 === 0 ? '#ffd05c' : '#ff8538');
      ctx.fillRect(sx, sy, i % 3 === 0 ? 1 : 2, i % 3 === 0 ? 1 : 2);
    }
    ctx.globalAlpha = 1;
  }

  // Extra spark crackle burst particles tossed on click!
  for (let i = bonfireSparks.length - 1; i >= 0; i--) {
    const sp = bonfireSparks[i];
    sp.x += sp.vx;
    sp.y += sp.vy;
    sp.vy += 0.14;
    sp.life -= 0.04;
    if (sp.life <= 0) { bonfireSparks.splice(i, 1); continue; }
    ctx.globalAlpha = sp.life;
    ctx.fillStyle = sp.col;
    ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
  }
  ctx.globalAlpha = 1;
  if (bonfireBurst > 0) bonfireBurst = Math.max(0, bonfireBurst - 0.06);

  // Subtle Diwali row of clay diyas along courtyard low wall
  if (window.__virasatDiwali) {
    for (let dx = 52; dx <= 268; dx += 36) {
      ctx.fillStyle = '#b85c3e'; ctx.fillRect(dx - 2, 41, 4, 2);
      ctx.fillStyle = 'rgba(255,204,96,0.36)';
      ctx.beginPath(); ctx.arc(dx, 39, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9a3'; ctx.fillRect(dx - 1, 39, 2, 2);
    }
  }

  // Front-row & side figures (in front of firepit)
  seats.filter(s => s.y >= cy - 2).sort((a, b) => a.y - b.y).forEach(s => {
    drawPixelPerson(ctx, s.x, s.y, s.color, s.person, tick, pal, false);
  });

  // Monsoon rain overlay when global 🌧️ mode is toggled on
  if (window.__virasatRain && !reduced) {
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 224, 248, 0.42)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 24; i++) {
      const rx = ((i * 29 + tick * 5) % (w + 30)) - 15;
      const ry = ((i * 37 + tick * 12) % (h + 20)) - 10;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 3, ry + 11);
      ctx.stroke();
    }
    ctx.restore();
  }
}

const bonfireSparks = [];
let bonfireBurst = 0;

(() => {
  const canvas = $('bonfire-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  canvas.style.cursor = 'pointer';
  canvas.title = 'Click the fire to toss crackling sparks!';
  canvas.addEventListener('click', () => {
    bonfireBurst = 1;
    const cx = canvas.width / 2;
    const cy = 84;
    for (let i = 0; i < 18; i++) {
      if (bonfireSparks.length >= 72) bonfireSparks.shift();
      const a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const s = 1.6 + Math.random() * 2.8;
      bonfireSparks.push({
        x: cx + (Math.random() - 0.5) * 14,
        y: cy,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 0.8,
        life: 1,
        col: i % 3 === 0 ? '#fff5b8' : (i % 2 === 0 ? '#ffd256' : '#ff7b36'),
      });
    }
  });
  let tick = 0;
  let lastDraw = 0;
  function loop(ts) {
    if (shell.isReducedMotion() || ts - lastDraw >= 80) {
      lastDraw = ts;
      tick++;
      drawBonfireFrame(ctx, canvas.width, canvas.height, tick);
    }
    requestAnimationFrame(loop);
  }
  updateBonfireScene({ people: bonfireState.people, fireLit: false, era: shell.getEra() });
  requestAnimationFrame(loop);
})();
