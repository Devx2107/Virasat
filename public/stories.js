import { initShell, connectDemoWorld, escapeHtml, blobToBase64, showToast, speakText } from './shell.js';

const $ = id => document.getElementById(id);

let snapshot = null;
let lastHighlightedHash = '';
let storyFilter = 'all';
let storyQuery = '';
let storySort = 'default';

const shell = initShell({
  pageId: 'stories',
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

function highlightStoryFromHash() {
  const hash = location.hash || '';
  if (!hash.startsWith('#story-')) return;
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
  highlightStoryFromHash();
});

function applySnapshot(data) {
  snapshot = data;
  shell.populateViewerSelect(data.members || []);
  shell.syncDestinations(data.destinations || []);
  renderStories();
  highlightStoryFromHash();
}

function renderStories() {
  const viewerId = shell.getViewerId();
  const list = snapshot?.stories || [];
  const memoryList = $('investigation-memories');
  if (memoryList) {
    const chosen = new Set([...memoryList.querySelectorAll('input:checked')].map(input => input.value));
    const accessible = (snapshot?.memories || []).filter(m => m.transcript?.trim());
    memoryList.replaceChildren(...accessible.map(memory => {
      const label = document.createElement('label');
      label.className = 'mem-check-item';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = memory.id;
      input.checked = chosen.has(memory.id);
      const text = document.createElement('span');
      const raw = memory.transcript.trim();
      const snippet = raw.length > 92 ? `${raw.slice(0, 92).replace(/\s+\S*$/, '')}…` : raw;
      text.textContent = `${memory.ownerName} · ${snippet}`;
      label.append(input, text);
      return label;
    }));
  }

  const storiesWrap = $('stories-list');
  if (!storiesWrap) return;

  const matchesFilter = (s, f) => {
    if (f === 'open') return s.theoryState !== 'endorsed';
    if (f === 'disputed') return Boolean(s.theoryState === 'disputed' || (s.voteCounts?.dispute || 0) > 0 || /disput/i.test(s.title || ''));
    if (f === 'audio') return (s.accounts || []).some(a => Boolean(a.audioUrl));
    return true;
  };
  for (const f of ['all', 'open', 'disputed', 'audio']) {
    const badge = document.querySelector(`[data-count-for="${f}"]`);
    if (badge) badge.textContent = String(list.filter(s => matchesFilter(s, f)).length);
  }

  const q = storyQuery.trim().toLowerCase();
  let filtered = list.filter(s => {
    if (!matchesFilter(s, storyFilter)) return false;
    if (q) {
      const hay = [
        s.title,
        s.neutralQuestion,
        s.proposedLink,
        ...(s.accounts || []).flatMap(a => [a.ownerName, a.quote, a.translation, a.place, a.dateLabel]),
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (storySort === 'voices') {
    filtered = [...filtered].sort((a, b) => (b.accounts?.length || 0) - (a.accounts?.length || 0));
  } else if (storySort === 'title') {
    filtered = [...filtered].sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  }

  const countEl = $('stories-count');
  if (countEl) countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'story' : 'stories'}`;

  if (!filtered.length) {
    storiesWrap.innerHTML = list.length
      ? '<div class="sp-empty">No stories match this filter. <button type="button" class="mini" id="stories-clear-filter" style="margin-left:8px">Clear filters</button></div>'
      : '<div class="sp-empty">No visible stories for this viewer yet.</div>';
    $('stories-clear-filter')?.addEventListener('click', () => {
      storyFilter = 'all';
      storyQuery = '';
      storySort = 'default';
      if ($('stories-filter-q')) $('stories-filter-q').value = '';
      if ($('stories-sort')) { $('stories-sort').value = 'default'; $('stories-sort').dispatchEvent(new Event('change')); }
      document.querySelectorAll('[data-sfilter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sfilter === 'all')));
      renderStories();
    });
    return;
  }

  storiesWrap.replaceChildren(...filtered.map(s => {
    const box = document.createElement('article');
    box.className = 'sp-story-card';
    box.id = `story-${s.id}`;
    box.innerHTML = `<div class="card-box"><h4>${escapeHtml(s.title)}</h4>
      <div class="neutral-q">${escapeHtml(s.neutralQuestion)}</div></div>`;

    const headBox = box.querySelector('.card-box');
    const qRow = document.createElement('div');
    qRow.className = 'vote-row';

    const speakQ = document.createElement('button');
    speakQ.type = 'button';
    speakQ.className = 'mini';
    speakQ.textContent = 'Listen';
    speakQ.title = 'Read question aloud via Bulbul v3';
    speakQ.addEventListener('click', () => speakText(s.neutralQuestion, 'en-IN', speakQ));

    const inviteOut = document.createElement('div');
    inviteOut.className = 'story-invite-box';
    inviteOut.hidden = true;

    const askLink = document.createElement('button');
    askLink.type = 'button';
    askLink.className = 'mini';
    askLink.textContent = 'Ask a relative';
    askLink.addEventListener('click', async () => {
      const r = await fetch(`/api/invitations?as=${encodeURIComponent(viewerId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: s.suggestedQuestion || s.neutralQuestion,
          context: 'Share your recollection in your own words. All earlier accounts stay preserved.',
          storyId: s.linkedMemories ? s.id : null,
        }),
      });
      if (r.ok) {
        const d = await r.json();
        const fullUrl = `${location.origin}${d.link}`;
        showToast(`Invite link ready: ${d.link}`);
        inviteOut.hidden = false;
        inviteOut.innerHTML = `<small><strong>Private invitation link ready:</strong></small>
          <a class="invite-link" href="${escapeHtml(fullUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(fullUrl)}</a>
          <div class="vote-row">
            <button type="button" class="mini" data-copy-inv>Copy link</button>
            <a class="mini" href="${escapeHtml(fullUrl)}" target="_blank" rel="noopener noreferrer">Open invite ↗</a>
          </div>`;
        inviteOut.querySelector('[data-copy-inv]')?.addEventListener('click', () => {
          navigator.clipboard?.writeText(fullUrl).then(() => showToast('Invitation link copied.')).catch(() => showToast(fullUrl));
        });
      } else {
        const err = await r.json().catch(() => ({}));
        showToast(err.error || 'Could not create invitation.');
      }
    });

    const cmpBtn = document.createElement('button');
    cmpBtn.type = 'button';
    cmpBtn.className = 'mini';
    cmpBtn.textContent = 'Compare accounts';
    cmpBtn.title = 'Compare accessible accounts via Sarvam 105B + Prism';

    const cmpBox = document.createElement('p');
    cmpBox.className = 'evidence-sub';
    cmpBox.hidden = true;

    const prismBox = document.createElement('div');
    prismBox.className = 'prism-bars';
    prismBox.hidden = true;

    cmpBtn.addEventListener('click', async () => {
      if (!shell.isKeyReady()) {
        shell.openKeyDialog();
        return;
      }
      cmpBtn.disabled = true;
      cmpBox.hidden = false;
      prismBox.hidden = true;
      cmpBox.textContent = 'Comparing accessible accounts with Sarvam 105B & Prism…';
      try {
        const r = await fetch(`/api/stories/compare?as=${encodeURIComponent(viewerId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ storyId: s.id }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          if (r.status === 409) shell.openKeyDialog();
          throw new Error(d.error || 'Could not compare accounts.');
        }
        cmpBox.textContent = `${d.comparison}${d.neutralQuestion ? ' · Ask: ' + d.neutralQuestion : ''}${d.elapsedMs ? ` (${d.elapsedMs}ms)` : ''}`;
        if (d.prism?.probabilities) {
          const p = d.prism.probabilities;
          const pct = v => `${Math.max(0, Math.min(100, Math.round((Number(v) || 0) * 100)))}%`;
          const settles = typeof d.prism.settlesFact === 'number' ? `Settles fact: ${pct(d.prism.settlesFact)}` : '';
          prismBox.innerHTML = `<div class="prism-head"><span>Sarvam Prism · ${escapeHtml(String(d.prism.choice || '').replace('_', ' '))}</span><span>${escapeHtml(settles)}</span></div>
            <div class="prism-row"><span>Open question</span><div class="prism-track"><div class="prism-fill" data-k="open" style="width:${pct(p.open_question)}"></div></div><span>${pct(p.open_question)}</span></div>
            <div class="prism-row"><span>Conflict</span><div class="prism-track"><div class="prism-fill" data-k="conflict" style="width:${pct(p.conflict)}"></div></div><span>${pct(p.conflict)}</span></div>
            <div class="prism-row"><span>Agree</span><div class="prism-track"><div class="prism-fill" data-k="agree" style="width:${pct(p.agree)}"></div></div><span>${pct(p.agree)}</span></div>`;
          prismBox.hidden = false;
        }
      } catch (err) {
        cmpBox.textContent = err.message;
      } finally {
        cmpBtn.disabled = false;
      }
    });

    qRow.append(speakQ, askLink, cmpBtn);
    headBox.append(qRow, inviteOut, cmpBox, prismBox);

    for (const acc of s.accounts || []) {
      const el = document.createElement('div');
      el.className = 'acct';
      el.innerHTML = `<strong>${escapeHtml(acc.ownerName)}${acc.dateLabel ? ' · ' + escapeHtml(acc.dateLabel) : ''}${acc.place ? ' · ' + escapeHtml(acc.place) : ''}</strong>
        <p>“${escapeHtml(acc.quote)}”</p>
        ${acc.translation ? `<small>${escapeHtml(acc.translation)}</small>` : ''}`;
      const tools = document.createElement('div');
      tools.className = 'vote-row';

      const trBtn = document.createElement('button');
      trBtn.type = 'button';
      trBtn.className = 'mini';
      trBtn.textContent = 'Translate';
      trBtn.title = 'Translate via Mayura v1';

      const trOut = document.createElement('small');
      trOut.hidden = true;

      trBtn.addEventListener('click', async () => {
        if (!shell.isKeyReady()) {
          shell.openKeyDialog();
          return;
        }
        trOut.hidden = false;
        trOut.textContent = 'Translating…';
        try {
          const r = await fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: acc.quote, target: 'en-IN' }),
          });
          const d = await r.json();
          if (!r.ok) {
            if (r.status === 409) shell.openKeyDialog();
            throw new Error(d.error);
          }
          trOut.textContent = `Mayura: ${d.translatedText}`;
        } catch (err) {
          trOut.textContent = err.message;
        }
      });

      const spBtn = document.createElement('button');
      spBtn.type = 'button';
      spBtn.className = 'mini';
      spBtn.textContent = 'Listen';
      spBtn.title = 'Read aloud via Bulbul v3';
      spBtn.addEventListener('click', () => speakText(acc.quote, acc.language || 'en-IN', spBtn));

      tools.append(trBtn, spBtn);
      if (acc.audioUrl) {
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = 'none';
        audio.src = acc.audioUrl;
        audio.setAttribute('aria-label', `Original recording by ${acc.ownerName}`);
        el.appendChild(audio);
      }
      el.append(tools, trOut);
      box.appendChild(el);
    }

    if (s.proposedLink) {
      const prop = document.createElement('p');
      prop.className = 'evidence-sub';
      const stateTag = s.theoryState === 'rejected'
        ? (s.hasFreshEvidence ? 'rejected · fresh evidence available' : 'rejected · dismissed')
        : s.theoryState;
      prop.innerHTML = `<strong>Possible explanation (${escapeHtml(stateTag)}):</strong> ${escapeHtml(s.proposedLink)}`;
      box.appendChild(prop);
    }

    if (s.suggestedQuestion) {
      const question = document.createElement('p');
      question.className = 'evidence-sub';
      question.textContent = `Suggested question: ${s.suggestedQuestion}`;
      box.appendChild(question);
    }

    const votes = document.createElement('div');
    votes.className = 'vote-row';
    for (const [v, lbl] of [
      ['endorse', `Endorse (${s.voteCounts?.endorse ?? 0})`],
      ['dispute', `Dispute (${s.voteCounts?.dispute ?? 0})`],
      ['open', 'Leave open'],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = v === 'endorse' ? 'mini approve' : (v === 'dispute' ? 'mini danger' : 'mini');
      b.setAttribute('aria-pressed', String(s.myVote === v));
      b.textContent = lbl;
      b.addEventListener('click', async () => {
        await fetch(`/api/stories/vote?as=${encodeURIComponent(viewerId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ storyId: s.id, vote: v }),
        });
      });
      votes.appendChild(b);
    }
    if (!s.linkedMemories || s.proposedLink) box.appendChild(votes);

    if (!s.linkedMemories) {
      const addDetails = document.createElement('details');
      addDetails.className = 'sp-inline-toggle';
      const addSummary = document.createElement('summary');
      addSummary.textContent = 'Add perspective';
      addDetails.appendChild(addSummary);

      const form = document.createElement('form');
      form.className = 'card-form';
      form.style.borderTop = '0';
      form.style.marginTop = '0';
      form.style.paddingTop = '4px';
      form.innerHTML = `<input name="quote" maxlength="500" placeholder="Share what you remember…">
        <div class="owner-row mt-6">
          <input name="date" placeholder="Year" style="max-width:90px">
          <input name="place" placeholder="Place">
          <button type="submit" class="primary" style="padding:7px 14px;font-size:12px">Add</button>
          <button type="button" class="mini" data-separate>Separate story</button>
        </div>`;

      form.querySelector('[data-separate]')?.addEventListener('click', async () => {
        const q = form.quote.value.trim();
        if (!q) {
          showToast('Write a recollection first.');
          return;
        }
        const r = await fetch(`/api/stories/separate?as=${encodeURIComponent(viewerId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            quote: q,
            dateLabel: form.date.value.trim(),
            place: form.place.value.trim(),
            sourceStoryTitle: s.title,
          }),
        });
        if (r.ok) {
          form.reset();
          addDetails.open = false;
          showToast('Saved as a separate story; original question stays open.');
        } else {
          showToast((await r.json().catch(() => ({}))).error || 'Could not save story.');
        }
      });

      form.addEventListener('submit', async e => {
        e.preventDefault();
        const q = form.quote.value.trim();
        if (!q) return;
        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        try {
          const r = await fetch(`/api/stories/account?as=${encodeURIComponent(viewerId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              storyId: s.id,
              quote: q,
              dateLabel: form.date.value.trim(),
              place: form.place.value.trim(),
            }),
          });
          if (r.ok) {
            form.reset();
            addDetails.open = false;
          } else showToast((await r.json().catch(() => ({}))).error || 'Could not add perspective.');
        } catch {
          showToast('Network error. Your draft is still here.');
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
      addDetails.appendChild(form);
      box.appendChild(addDetails);

      // Scan a wedding invitation / family letter with Sarvam Document AI (collapsed until needed)
      const docDetails = document.createElement('details');
      docDetails.className = 'sp-inline-toggle';
      const docSummary = document.createElement('summary');
      docSummary.textContent = 'Scan invitation or letter (Document AI)';
      docDetails.appendChild(docSummary);

      const docWrap = document.createElement('div');
      docWrap.innerHTML = `<input type="file" accept="application/pdf,image/png,image/jpeg">
        <div class="vote-row">
          <button type="button" class="mini" data-doc-sample>Try sample 1978 invite</button>
          <button type="button" class="mini" data-doc-save hidden>Save as document source</button>
        </div>
        <p class="sp-hint" hidden></p>`;

      const docInput = docWrap.querySelector('input');
      const docSample = docWrap.querySelector('[data-doc-sample]');
      const docSave = docWrap.querySelector('[data-doc-save]');
      const docOut = docWrap.querySelector('p');
      let scannedDoc = null;

      async function runDocScan(fileBase64, mimeType, fileName) {
        if (!shell.isKeyReady()) {
          shell.openKeyDialog();
          return;
        }
        docOut.hidden = false;
        docOut.textContent = 'Scanning document with Sarvam Document AI…';
        docSave.hidden = true;
        try {
          const r = await fetch('/api/documents/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fileBase64, mimeType, fileName }),
          });
          const d = await r.json();
          if (!r.ok) {
            if (r.status === 409) shell.openKeyDialog();
            throw new Error(d.error);
          }
          scannedDoc = d;
          const dateNote = d.plannedDate ? ` · Planned date: ${d.plannedDate}` : '';
          docOut.textContent = `Document AI (${d.elapsedMs}ms)${dateNote}: ${d.text || 'No text found.'}`;
          docSave.hidden = !d.text;
        } catch (err) {
          docOut.textContent = err.message;
        }
      }

      docInput?.addEventListener('change', async () => {
        const file = docInput.files?.[0];
        if (!file) return;
        await runDocScan(await blobToBase64(file), file.type || 'application/pdf', file.name);
      });

      docSample?.addEventListener('click', async () => {
        const samplePdf = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n4 0 obj << /Length 145 >> stream\nBT /F1 18 Tf 72 700 Td (Wedding Invitation) Tj 0 -30 Td (12 February 1978 - Delhi) Tj 0 -30 Td (Family Celebration at 7 PM) Tj ET\nendstream endobj\n5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000438 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n508\n%%EOF`;
        await runDocScan(btoa(samplePdf), 'application/pdf', 'wedding-invite-1978.pdf');
      });

      docSave?.addEventListener('click', async () => {
        if (!scannedDoc?.text) return;
        docSave.disabled = true;
        try {
          const r = await fetch(`/api/stories/account?as=${encodeURIComponent(viewerId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              storyId: s.id,
              quote: `[Document · ${scannedDoc.fileName}] ${scannedDoc.text.replace(/\s+/g, ' ').slice(0, 420)}`,
              dateLabel: scannedDoc.plannedDate ? `Planned: ${scannedDoc.plannedDate}` : 'Document',
              place: '',
            }),
          });
          if (r.ok) {
            scannedDoc = null;
            docSave.hidden = true;
            if (docInput) docInput.value = '';
            showToast('Added as a document source (kept separate from spoken memories).');
          } else {
            showToast((await r.json().catch(() => ({}))).error || 'Could not save document source.');
          }
        } catch {
          showToast('Network error while saving document source.');
        } finally {
          docSave.disabled = false;
        }
      });

      docDetails.appendChild(docWrap);
      box.appendChild(docDetails);
    }

    return box;
  }));
}

$('investigation-form')?.addEventListener('submit', async event => {
  event.preventDefault();
  const viewerId = shell.getViewerId();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  const memoryIds = [...$('investigation-memories').querySelectorAll('input:checked')].map(input => input.value);
  if (memoryIds.length < 2 || memoryIds.length > 6) {
    $('investigation-status').textContent = 'Choose between two and six memories.';
    return;
  }
  button.disabled = true;
  try {
    const response = await fetch(`/api/stories/create?as=${encodeURIComponent(viewerId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: $('investigation-title').value, memoryIds }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    $('investigation-title').value = '';
    $('investigation-memories').querySelectorAll('input:checked').forEach(input => { input.checked = false; });
    applySnapshot(result.world);
    $('investigation-status').textContent = 'Investigation created. Select Compare to explore the accounts.';
  } catch (error) {
    $('investigation-status').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

// Stories toolbar: toggle + New investigation, filter pills, search & sort
$('stories-new-toggle')?.addEventListener('click', () => {
  const panel = $('stories-new-panel');
  const btn = $('stories-new-toggle');
  if (!panel || !btn) return;
  const open = panel.hidden;
  panel.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = open ? 'Close form' : '+ New investigation';
  btn.classList.toggle('primary', !open);
  btn.classList.toggle('outline', open);
  if (open) {
    panel.style.animation = 'sp-reveal 0.22s cubic-bezier(0.22, 1, 0.36, 1) both';
    $('investigation-title')?.focus();
  }
});

document.querySelectorAll('[data-sfilter]').forEach(btn => {
  btn.addEventListener('click', () => {
    storyFilter = btn.dataset.sfilter || 'all';
    document.querySelectorAll('[data-sfilter]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    renderStories();
  });
});

$('stories-filter-q')?.addEventListener('input', e => {
  storyQuery = e.target.value || '';
  renderStories();
});

$('stories-sort')?.addEventListener('change', e => {
  storySort = e.target.value || 'default';
  renderStories();
});
