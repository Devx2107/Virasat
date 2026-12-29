import { initShell, connectDemoWorld, escapeHtml, showToast } from './shell.js';

const $ = id => document.getElementById(id);

let snapshot = null;
let lastHighlightedHash = '';

const shell = initShell({
  pageId: 'capsules',
  isDemo: true,
  onViewerChange(nextViewerId) {
    lastHighlightedHash = '';
    worldConn.switchViewer(nextViewerId);
  },
});

const worldConn = connectDemoWorld({
  getViewerId: () => shell.getViewerId(),
  scene: 'courtyard',
  onSnapshot(data) {
    applySnapshot(data);
  },
});

function highlightCapsuleFromHash() {
  const hash = location.hash || '';
  if (!hash.startsWith('#capsule-')) return;
  const target = document.getElementById(hash.slice(1));
  if (!target) return;
  if (lastHighlightedHash === hash) return;
  lastHighlightedHash = hash;
  target.scrollIntoView({ behavior: shell.isReducedMotion() ? 'auto' : 'smooth', block: 'center' });
  target.classList.add('is-highlighted');
  setTimeout(() => target.classList.remove('is-highlighted'), 2400);
}

window.addEventListener('hashchange', () => {
  lastHighlightedHash = '';
  highlightCapsuleFromHash();
});

function applySnapshot(data) {
  snapshot = data;
  shell.populateViewerSelect(data.members || []);
  shell.syncDestinations(data.destinations || []);

  const nonGuest = (data.members || []).filter(m => m.role !== 'guest');
  const sig = nonGuest.map(m => m.id).join(',');

  const recSel = $('cap-recipient');
  if (recSel && recSel.dataset.sig !== sig) {
    recSel.replaceChildren(...nonGuest.map(m => new Option(m.name, m.id)));
    recSel.dataset.sig = sig;
    if (nonGuest.some(m => m.id === 'ananya')) recSel.value = 'ananya';
  }

  const guardSel = $('cap-guardian');
  if (guardSel && guardSel.dataset.sig !== sig) {
    guardSel.replaceChildren(...nonGuest.map(m => new Option(m.name, m.id)));
    guardSel.dataset.sig = sig;
    if (nonGuest.some(m => m.id === 'papa')) guardSel.value = 'papa';
  }

  updateCapFields();
  renderCapsules();
  highlightCapsuleFromHash();
}

function renderCapsules() {
  const viewerId = shell.getViewerId();
  const list = snapshot?.capsules || [];
  const wrap = $('capsules-list');
  if (!wrap) return;

  if (!list.length) {
    wrap.innerHTML = `<div class="sp-empty">No visible capsules for ${escapeHtml(snapshot?.viewer?.name || 'you')}.</div>`;
    return;
  }

  wrap.replaceChildren(...list.map(c => {
    const box = document.createElement('article');
    box.className = 'sp-capsule-card';
    box.id = `capsule-${c.id}`;
    const trigger = c.triggerType === 'milestone'
      ? `${c.milestone} · Guardian: ${c.guardianName || 'none'}`
      : c.triggerType === 'age'
        ? `Birthday at age ${c.targetAge || ''}`
        : 'Date release';
    const fallback = c.releaseAt
      ? ` · Release: ${new Date(c.releaseAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
      : '';

    box.innerHTML = `<h4>${escapeHtml(c.title)}</h4>
      <p class="evidence-sub">From ${escapeHtml(c.ownerName)} to ${escapeHtml((c.recipientNames || []).join(', '))} · ${escapeHtml(String(c.status || '').toUpperCase())}</p>
      <p class="evidence-sub">${escapeHtml(c.visibility === 'hidden' ? 'Hidden surprise' : 'Sealed envelope')} · ${escapeHtml(trigger)}${escapeHtml(fallback)}</p>`;

    if (c.canOpen && c.contentText) {
      const sec = document.createElement('div');
      sec.className = 'cap-secret';
      sec.textContent = c.contentText;
      box.appendChild(sec);
    } else {
      const sealed = document.createElement('div');
      sealed.className = 'cap-sealed';
      sealed.textContent = c.canConfirmEvent
        ? 'As Memory Guardian, you can confirm the event below. This role grants no access to the contents.'
        : 'Contents remain sealed until release.';
      box.appendChild(sealed);
    }

    const row = document.createElement('div');
    row.className = 'vote-row';
    if (c.canConfirmEvent) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'primary';
      b.style.fontSize = '11.5px';
      b.style.padding = '5px 10px';
      b.textContent = `Confirm ${c.milestone}`;
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          const r = await fetch(`/api/capsules/confirm?as=${encodeURIComponent(viewerId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ capsuleId: c.id, token: c.guardianToken }),
          });
          const d = r.ok ? null : await r.json().catch(() => ({}));
          showToast(r.ok ? 'Event confirmed — capsule released once.' : (d?.error || 'Could not confirm event.'));
          if (!r.ok) b.disabled = false;
        } catch {
          b.disabled = false;
          showToast('Network error while confirming event.');
        }
      });
      row.appendChild(b);
    }
    if (c.canManage && c.status === 'sealed') {
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'mini danger';
      cancelBtn.textContent = 'Cancel release';
      cancelBtn.addEventListener('click', async () => {
        cancelBtn.disabled = true;
        try {
          const r = await fetch(`/api/capsules/modify?as=${encodeURIComponent(viewerId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ capsuleId: c.id, action: 'cancel' }),
          });
          const d = r.ok ? null : await r.json().catch(() => ({}));
          showToast(r.ok ? 'Capsule cancelled. Any old confirmation link is now invalid.' : (d?.error || 'Could not cancel capsule.'));
          if (!r.ok) cancelBtn.disabled = false;
        } catch {
          cancelBtn.disabled = false;
          showToast('Network error while cancelling capsule.');
        }
      });
      row.appendChild(cancelBtn);
    }
    if (row.childNodes.length) box.appendChild(row);
    return box;
  }));
}

function updateCapFields() {
  const triggerEl = $('cap-trigger');
  if (!triggerEl) return;
  const t = triggerEl.value;
  $('cap-milestone-fields').hidden = t !== 'milestone';
  $('cap-date-fields').hidden = t !== 'date';
  $('cap-age-fields').hidden = t !== 'age';

  let triggerSummary = 'upon milestone confirmation';
  if (t === 'age') {
    const dob = $('cap-dob').value;
    const age = Number($('cap-age').value || 0);
    if (/^\d{4}-\d{2}-\d{2}$/.test(dob) && age >= 1 && age <= 120) {
      const [y, m, d] = dob.split('-').map(Number);
      const checkDob = new Date(Date.UTC(y, m - 1, d));
      if (checkDob.getUTCFullYear() === y && checkDob.getUTCMonth() === m - 1 && checkDob.getUTCDate() === d) {
        const dt = new Date(Date.UTC(y + Math.floor(age), m - 1, d));
        const label = dt.toUTCString().slice(0, 16);
        $('cap-age-preview').textContent = `Opens on birthday: ${label}`;
        triggerSummary = `on birthday (${label})`;
      } else {
        $('cap-age-preview').textContent = 'Enter a valid calendar date of birth.';
        triggerSummary = 'on recipient’s birthday (invalid date)';
      }
    } else {
      $('cap-age-preview').textContent = 'Enter recipient date of birth and target age to preview release date.';
      triggerSummary = 'on recipient’s birthday (date missing)';
    }
  } else if (t === 'date') {
    triggerSummary = $('cap-date').value
      ? `on ${$('cap-date').value} (${$('cap-tz').value})`
      : `on chosen date (${$('cap-tz').value})`;
  } else {
    const gName = $('cap-guardian')?.selectedOptions[0]?.textContent || 'guardian';
    triggerSummary = `when ${gName} confirms Graduation (guardian has zero content access)`;
  }

  const vis = $('cap-visibility').value;
  const rec = $('cap-recipient')?.selectedOptions[0]?.textContent || 'recipient';
  const title = $('cap-title').value.trim() || 'Untitled capsule';
  const delay = Number($('cap-delay').value || 0);
  const fallback = delay > 0 ? ` · Fallback timer: ${delay}s.` : '';
  if ($('cap-preview-body')) {
    $('cap-preview-body').textContent = vis === 'hidden'
      ? `Hidden surprise for ${rec}: completely invisible in search, family trees, counts, AI hints, and notifications until it opens ${triggerSummary}.${fallback}`
      : `Visible envelope for ${rec}: shows “${title}” (sealed) and opens ${triggerSummary}. Contents stay private until release.${fallback}`;
  }
}

$('cap-trigger')?.addEventListener('change', updateCapFields);
$('cap-dob')?.addEventListener('input', updateCapFields);
$('cap-age')?.addEventListener('input', updateCapFields);
for (const id of ['cap-title', 'cap-recipient', 'cap-visibility', 'cap-guardian', 'cap-date', 'cap-tz', 'cap-delay']) {
  $(id)?.addEventListener('input', updateCapFields);
  $(id)?.addEventListener('change', updateCapFields);
}
updateCapFields();

$('capsule-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const viewerId = shell.getViewerId();
  const title = $('cap-title').value.trim() || 'Family time capsule';
  const contentText = $('cap-content').value.trim();
  const statusEl = $('cap-status');
  if (!contentText) {
    statusEl.textContent = 'Write a message to seal.';
    statusEl.dataset.error = 'true';
    return;
  }
  const triggerType = $('cap-trigger').value;
  const delaySec = Number($('cap-delay').value || 0);
  let releaseAt = delaySec > 0 ? new Date(Date.now() + delaySec * 1000).toISOString() : null;
  if (triggerType === 'date' && $('cap-date').value) {
    const parsedMs = Date.parse($('cap-date').value);
    if (!Number.isFinite(parsedMs)) {
      statusEl.textContent = 'Choose a valid release date.';
      statusEl.dataset.error = 'true';
      return;
    }
    releaseAt = new Date(parsedMs).toISOString();
  }
  const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const r = await fetch(`/api/capsules?as=${encodeURIComponent(viewerId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        recipientIds: [$('cap-recipient').value],
        visibility: $('cap-visibility').value,
        triggerType,
        milestone: 'Graduation',
        guardianId: $('cap-guardian').value,
        releaseAt,
        timezone: $('cap-tz').value || 'Asia/Kolkata',
        recipientDob: $('cap-dob').value,
        targetAge: $('cap-age').value,
        contentText,
      }),
    });
    if (r.ok) {
      statusEl.dataset.error = 'false';
      statusEl.textContent = delaySec > 0 ? `Sealed! Fallback opens in ${delaySec}s.` : 'Sealed.';
      $('cap-title').value = '';
      $('cap-content').value = '';
      $('cap-delay').value = '';
      updateCapFields();
    } else {
      const err = await r.json().catch(() => ({}));
      statusEl.dataset.error = 'true';
      statusEl.textContent = err.error || 'Could not seal capsule.';
    }
  } catch {
    statusEl.dataset.error = 'true';
    statusEl.textContent = 'Network error. Your draft is still here.';
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});
