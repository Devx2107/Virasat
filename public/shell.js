import { initDadi } from './dadi.js';
import { initCharacterPicker } from './characters.js';
import { phosphorIcon } from './icons.js';

const VALID_ERAS = new Set(['twilight', '1940s', 'afternoon']);
const ERA_THEME_COLORS = {
  twilight: '#101420',
  '1940s': '#0f0f0f',
  afternoon: '#f5efe3',
};
const DEMO_ROUTES = new Set(['/', '/courtyard', '/station', '/lahore', '/kitchen', '/ghat', '/terrace', '/veranda', '/orchard', '/gather', '/stories', '/capsules', '/verandah-dash']);

const shellState = {
  soundOff: false,
  keyReady: false,
  openKeyDialog: null,
};

let toastTimer = null;
let welcomeTimer = null;
let activeSpokenAudio = null;

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function showToast(message) {
  if (!message) return;
  let el = document.getElementById('shell-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'shell-toast';
    el.className = 'shell-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 4100);
}

function readPref(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function writePref(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch { /* Ignore storage restrictions in private browsing */ }
}

export async function speakText(text, language = 'en-IN', btn = null) {
  if (!text) return;
  if (shellState.soundOff) {
    showToast('Sound is off — click Sound off toggle to enable playback.');
    return;
  }
  if (!shellState.keyReady) {
    shellState.openKeyDialog?.();
    return;
  }
  const origText = btn?.textContent;
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Speaking…';
  }
  try {
    const r = await fetch('/api/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Could not generate audio.');
    if (d.audioBase64) {
      if (activeSpokenAudio) {
        try { activeSpokenAudio.pause(); } catch {}
      }
      const audioSrc = `data:audio/wav;base64,${d.audioBase64}`;
      const audioEl = document.getElementById('audio');
      const a = new Audio(audioSrc);
      activeSpokenAudio = a;
      try {
        await a.play();
      } catch {
        if (audioEl) {
          audioEl.src = audioSrc;
          audioEl.hidden = false;
          audioEl.play().catch(() => {});
        }
      }
    }
  } catch (err) {
    showToast(err.message || 'Playback failed.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
}

export function showWelcomeBanner(title, subtitle = '', durationMs = 3200) {
  if (typeof document === 'undefined' || !title) return;
  let el = document.getElementById('welcome-flash');
  if (!el) {
    el = document.createElement('div');
    el.id = 'welcome-flash';
    el.className = 'welcome-flash';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<span class="welcome-flash-mark" aria-hidden="true">✦</span>
      <div class="welcome-flash-copy">
        <strong id="welcome-flash-title"></strong>
        <small id="welcome-flash-sub"></small>
      </div>
      <span class="welcome-flash-bar" aria-hidden="true"></span>`;
    el.addEventListener('click', () => {
      clearTimeout(welcomeTimer);
      el.classList.remove('is-visible');
      window.setTimeout(() => { el.hidden = true; }, 260);
    });
    document.body.appendChild(el);
  }
  const titleEl = el.querySelector('#welcome-flash-title');
  const subEl = el.querySelector('#welcome-flash-sub');
  const barEl = el.querySelector('.welcome-flash-bar');
  if (titleEl) titleEl.textContent = title;
  if (subEl) {
    subEl.textContent = subtitle;
    subEl.hidden = !subtitle;
  }
  if (barEl) {
    barEl.style.animation = 'none';
    void barEl.offsetWidth;
    barEl.style.animation = `welcome-drain ${durationMs}ms linear forwards`;
  }
  el.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-visible')));
  clearTimeout(welcomeTimer);
  welcomeTimer = window.setTimeout(() => {
    el.classList.remove('is-visible');
    window.setTimeout(() => { el.hidden = true; }, 260);
  }, durationMs);
}

export function initShell(options = {}) {
  const {
    pageId = '',
    isDemo = true,
    onEraChange,
    onMotionChange,
    onSoundChange,
    onViewerChange,
    onSearchHit,
    onKeyStatus,
  } = options;

  let currentViewerId = isDemo ? (new URLSearchParams(location.search).get('as') || 'ananya') : '';
  const storedEra = readPref('virasat_era', 'afternoon');
  let currentEra = VALID_ERAS.has(storedEra) ? storedEra : 'afternoon';
  let reducedMotion = readPref('virasat_motion', 'false') === 'true';
  let soundOff = readPref('virasat_sound', 'false') === 'true';
  let raining = readPref('virasat_rain', 'false') === 'true';
  let diwali = readPref('virasat_diwali', 'false') === 'true';
  let rainCtx = null;
  let rainGain = null;
  let rainSource = null;
  window.__virasatRain = raining;
  window.__virasatDiwali = diwali;

  function syncRainAudio() {
    if (!stageFrame || !raining || soundOff) {
      if (rainGain && rainCtx) {
        try { rainGain.gain.setTargetAtTime(0, rainCtx.currentTime, 0.12); } catch {}
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!rainCtx) {
      try {
        rainCtx = new AC();
        const len = rainCtx.sampleRate * 2;
        const buf = rainCtx.createBuffer(1, len, rainCtx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.04 * white) / 1.04;
          data[i] = last * 1.8;
        }
        rainSource = rainCtx.createBufferSource();
        rainSource.buffer = buf;
        rainSource.loop = true;
        const flt = rainCtx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = 950;
        flt.Q.value = 0.6;
        rainGain = rainCtx.createGain();
        rainGain.gain.value = 0;
        rainSource.connect(flt).connect(rainGain).connect(rainCtx.destination);
        rainSource.start();
      } catch {
        return;
      }
    }
    if (rainCtx.state === 'suspended') rainCtx.resume().catch(() => {});
    try { rainGain.gain.setTargetAtTime(0.055, rainCtx.currentTime, 0.18); } catch {}
  }

  let rainBtn = null;
  let diwaliBtn = null;
  const stageFrame = document.querySelector('.frame');
  const topControlsEl = document.querySelector('.top-controls');
  let weatherHost = topControlsEl;
  if (stageFrame) {
    let hudTr = stageFrame.querySelector('.frame-hud-tr');
    if (!hudTr) {
      hudTr = document.createElement('div');
      hudTr.className = 'frame-hud-tr';
      stageFrame.appendChild(hudTr);
    }
    const existingPortal = stageFrame.querySelector('#portal-btn');
    if (existingPortal && existingPortal.parentNode !== hudTr) {
      hudTr.appendChild(existingPortal);
    }
    let weatherDock = hudTr.querySelector('.frame-weather');
    if (!weatherDock) {
      weatherDock = document.createElement('div');
      weatherDock.className = 'frame-weather';
      weatherDock.setAttribute('role', 'group');
      weatherDock.setAttribute('aria-label', 'Weather and festival toggles');
      hudTr.appendChild(weatherDock);
    }
    weatherHost = weatherDock;
  }
  if (weatherHost && !document.getElementById('toggle-diwali')) {
    diwaliBtn = document.createElement('button');
    diwaliBtn.type = 'button';
    diwaliBtn.id = 'toggle-diwali';
    diwaliBtn.className = stageFrame ? 'frame-weather-btn diwali-toggle' : 'emoji-toggle diwali-toggle';
    diwaliBtn.setAttribute('aria-pressed', String(diwali));
    diwaliBtn.innerHTML = phosphorIcon('flame', 16);
    diwaliBtn.title = diwali ? 'Diwali lantern night ON (click to dim)' : 'Toggle Diwali lantern night';
    diwaliBtn.setAttribute('aria-label', diwaliBtn.title);
    if (stageFrame) weatherHost.appendChild(diwaliBtn);
    else {
      const motionBtn = document.getElementById('toggle-motion');
      if (motionBtn && motionBtn.parentNode === weatherHost) motionBtn.before(diwaliBtn);
      else weatherHost.appendChild(diwaliBtn);
    }
  }
  if (stageFrame && weatherHost && !document.getElementById('toggle-rain')) {
    rainBtn = document.createElement('button');
    rainBtn.type = 'button';
    rainBtn.id = 'toggle-rain';
    rainBtn.className = 'frame-weather-btn rain-toggle';
    rainBtn.setAttribute('aria-pressed', String(raining));
    rainBtn.innerHTML = phosphorIcon(raining ? 'cloud-rain' : 'moon-stars', 16);
    rainBtn.title = raining ? 'Monsoon rain ON (click for clear sky)' : 'Clear sky (click for Monsoon rain)';
    rainBtn.setAttribute('aria-label', rainBtn.title);
    weatherHost.appendChild(rainBtn);
  }

  function applyDiwali(next, { notify = true } = {}) {
    diwali = Boolean(next);
    window.__virasatDiwali = diwali;
    document.documentElement.dataset.diwali = String(diwali);
    writePref('virasat_diwali', String(diwali));
    if (diwaliBtn) {
      diwaliBtn.setAttribute('aria-pressed', String(diwali));
      diwaliBtn.title = diwali ? 'Diwali lantern night ON (click to dim)' : 'Toggle Diwali lantern night';
      diwaliBtn.setAttribute('aria-label', diwaliBtn.title);
    }
    if (notify) window.dispatchEvent(new CustomEvent('virasat:diwali-change', { detail: diwali }));
  }
  diwaliBtn?.addEventListener('click', () => applyDiwali(!diwali, { notify: true }));

  function applyRain(next, { notify = true } = {}) {
    raining = Boolean(next);
    window.__virasatRain = Boolean(stageFrame) && raining;
    document.documentElement.dataset.rain = String(window.__virasatRain);
    writePref('virasat_rain', String(raining));
    if (rainBtn) {
      rainBtn.setAttribute('aria-pressed', String(raining));
      rainBtn.innerHTML = phosphorIcon(raining ? 'cloud-rain' : 'moon-stars', 16);
      rainBtn.title = raining ? 'Monsoon rain ON (click for clear sky)' : 'Clear sky (click for Monsoon rain)';
      rainBtn.setAttribute('aria-label', rainBtn.title);
    }
    syncRainAudio();
    if (notify) window.dispatchEvent(new CustomEvent('virasat:rain-change', { detail: raining }));
  }
  rainBtn?.addEventListener('click', () => applyRain(!raining, { notify: true }));
  let keyReady = false;
  let invalidateSearch = () => {};

  // Mark active nav link when pageId matches
  if (pageId) {
    document.querySelectorAll(`[data-nav="${pageId}"]`).forEach(el => {
      el.setAttribute('aria-current', 'page');
    });
  }

  // Integrated Left Sidebar (#nav-menu-drawer) — stays open until physically closed
  const navDrawer = document.getElementById('nav-menu-drawer');
  const navBackdrop = document.getElementById('nav-menu-backdrop');
  const navToggle = document.getElementById('nav-menu-toggle');
  const navClose = document.getElementById('nav-menu-close');
  const desktopNav = matchMedia('(min-width: 900px)');
  let navOpen = readPref('virasat_nav_open', 'false') === 'true';
  let navHideTimer = 0;

  if (navDrawer) navDrawer.setAttribute('data-drawer', '');
  if (navToggle) navToggle.innerHTML = phosphorIcon('list', 18);
  document.querySelectorAll('.help-icon-btn').forEach(btn => {
    btn.innerHTML = phosphorIcon('question', 17);
  });
  document.querySelectorAll('.search-icon').forEach(el => {
    const tmp = document.createElement('span');
    tmp.innerHTML = phosphorIcon('magnifying-glass', 15);
    const svg = tmp.firstElementChild;
    if (svg) {
      svg.classList.add('search-icon');
      el.replaceWith(svg);
    }
  });
  const settingsIconBtn = document.getElementById('settings');
  if (settingsIconBtn) {
    settingsIconBtn.innerHTML = `${phosphorIcon('gear', 15)} <span>Sarvam API key</span>`;
  }

  function syncNavLayout({ animate = true } = {}) {
    if (!navDrawer) return;
    clearTimeout(navHideTimer);
    const isDesktop = desktopNav.matches;
    if (navOpen) {
      const docked = isDesktop;
      navDrawer.hidden = false;
      document.body.classList.toggle('nav-sidebar-open', docked);
      navDrawer.classList.toggle('nav-docked', docked);
      if (navBackdrop) {
        navBackdrop.hidden = docked;
        navBackdrop.classList.toggle('is-open', !docked);
      }
      if (animate && !reducedMotion) {
        requestAnimationFrame(() => requestAnimationFrame(() => navDrawer.classList.add('is-open')));
      } else {
        navDrawer.classList.add('is-open');
      }
    } else {
      navDrawer.classList.remove('is-open');
      document.body.classList.remove('nav-sidebar-open');
      navDrawer.classList.remove('nav-docked');
      if (navBackdrop) {
        navBackdrop.classList.remove('is-open');
        navBackdrop.hidden = true;
      }
      if (animate && !reducedMotion && !navDrawer.hidden) {
        navHideTimer = window.setTimeout(() => {
          if (!navOpen) navDrawer.hidden = true;
        }, 280);
      } else {
        navDrawer.hidden = true;
      }
    }
    navToggle?.setAttribute('aria-expanded', String(navOpen));
  }

  function openNavMenu() {
    if (!navDrawer) return;
    navOpen = true;
    writePref('virasat_nav_open', 'true');
    syncNavLayout({ animate: true });
    if (!desktopNav.matches) navClose?.focus();
  }

  function closeNavMenu({ restoreFocus = true } = {}) {
    if (!navDrawer) return;
    const wasOpen = navOpen || !navDrawer.hidden;
    navOpen = false;
    writePref('virasat_nav_open', 'false');
    syncNavLayout({ animate: true });
    if (wasOpen && restoreFocus) navToggle?.focus();
  }

  if (navDrawer) {
    desktopNav.addEventListener('change', () => syncNavLayout({ animate: false }));
    syncNavLayout({ animate: false });
  }

  navToggle?.addEventListener('click', () => {
    if (navOpen) closeNavMenu({ restoreFocus: true });
    else openNavMenu();
  });
  navClose?.addEventListener('click', () => closeNavMenu({ restoreFocus: true }));
  navBackdrop?.addEventListener('click', () => {
    if (!desktopNav.matches) closeNavMenu({ restoreFocus: true });
  });

  // Keep the current space visible and use the existing menu for switching.
  const topLeft = document.querySelector('.top-left');
  if (topLeft && navDrawer && navToggle) {
    const spaceButton = document.createElement('button');
    spaceButton.type = 'button';
    spaceButton.className = 'space-switcher';
    spaceButton.setAttribute('aria-controls', 'nav-menu-drawer');
    spaceButton.setAttribute('aria-label', 'Open space and account menu');
    const familySelect = document.getElementById('families');
    const updateSpace = () => {
      const signedIn = document.getElementById('nav-auth-signedin');
      const option = familySelect?.selectedOptions?.[0];
      const name = !isDemo && signedIn && !signedIn.hidden && familySelect?.value
        ? option?.textContent?.trim() : '';
      spaceButton.textContent = isDemo ? 'Demo museum ▾' : `${name || 'Family space'} ▾`;
      spaceButton.setAttribute('aria-expanded', String(!navDrawer.hidden));
    };
    topLeft.append(spaceButton);
    spaceButton.addEventListener('click', () => {
      if (navDrawer.hidden) openNavMenu();
      else closeNavMenu({ restoreFocus: false });
      updateSpace();
    });
    familySelect?.addEventListener('change', updateSpace);
    const observer = new MutationObserver(updateSpace);
    observer.observe(navDrawer, { attributes: true, childList: true, subtree: true, attributeFilter: ['hidden', 'selected'] });
    updateSpace();
  }

  document.addEventListener('keydown', e => {
    if (!e.defaultPrevented && e.key === 'Escape' && navDrawer && !navDrawer.hidden &&
        !document.querySelector('dialog[open]') && !desktopNav.matches) {
      e.stopPropagation();
      e.stopImmediatePropagation();
      closeNavMenu({ restoreFocus: true });
    }
  });

  // Era lighting, Reduced Motion, and Sound toggles
  function applyEra(era, { notify = true } = {}) {
    currentEra = VALID_ERAS.has(era) ? era : 'afternoon';
    document.documentElement.dataset.era = currentEra;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta && ERA_THEME_COLORS[currentEra]) {
      themeMeta.setAttribute('content', ERA_THEME_COLORS[currentEra]);
    }
    writePref('virasat_era', currentEra);
    const themeSelect = document.getElementById('theme-select');
    if (themeSelect && themeSelect.value !== currentEra) themeSelect.value = currentEra;
    document.querySelectorAll('.era-btn').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.era === currentEra));
    });
    if (notify) onEraChange?.(currentEra);
  }

  function applyMotion(next, { notify = true } = {}) {
    reducedMotion = Boolean(next);
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    writePref('virasat_motion', String(reducedMotion));
    const btn = document.getElementById('toggle-motion');
    if (btn) {
      btn.setAttribute('aria-pressed', String(reducedMotion));
      btn.innerHTML = phosphorIcon(reducedMotion ? 'pause' : 'sparkle', 17);
      btn.title = reducedMotion ? 'Still mode ON (click for animations)' : 'Animations ON (click for Still mode)';
      btn.setAttribute('aria-label', btn.title);
    }
    if (notify) onMotionChange?.(reducedMotion);
  }

  function applySound(nextOff, { notify = true } = {}) {
    soundOff = Boolean(nextOff);
    shellState.soundOff = soundOff;
    writePref('virasat_sound', String(soundOff));
    const btn = document.getElementById('toggle-sound');
    if (btn) {
      btn.setAttribute('aria-pressed', String(soundOff));
      btn.innerHTML = phosphorIcon(soundOff ? 'speaker-slash' : 'speaker-high', 17);
      btn.title = soundOff ? 'Sound OFF (click to unmute)' : 'Sound ON (click to mute)';
      btn.setAttribute('aria-label', btn.title);
    }
    if (soundOff) {
      for (const id of ['audio', 'draft-audio', 'nearby-audio', 'voice-preview']) {
        const el = document.getElementById(id);
        if (el && typeof el.pause === 'function') {
          try { el.pause(); } catch {}
        }
      }
      if (activeSpokenAudio) {
        try { activeSpokenAudio.pause(); } catch {}
      }
    }
    syncRainAudio();
    if (notify) onSoundChange?.(soundOff);
  }

  document.getElementById('theme-select')?.addEventListener('change', e => {
    applyEra(e.target.value, { notify: true });
  });
  document.querySelectorAll('.era-btn').forEach(btn => {
    btn.addEventListener('click', () => applyEra(btn.dataset.era, { notify: true }));
  });
  document.getElementById('toggle-motion')?.addEventListener('click', () => {
    applyMotion(!reducedMotion, { notify: true });
  });
  document.getElementById('toggle-sound')?.addEventListener('click', () => {
    applySound(!soundOff, { notify: true });
  });

  // Restore persisted preferences on boot
  applyEra(currentEra, { notify: false });
  applyMotion(reducedMotion, { notify: false });
  applySound(soundOff, { notify: false });
  applyRain(raining, { notify: false });
  applyDiwali(diwali, { notify: false });

  function syncDemoLinks(v = currentViewerId) {
    if (!isDemo || !v) return;
    document.querySelectorAll('a[href]').forEach(a => {
      const rawHref = a.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:')) return;
      let parsed;
      try {
        parsed = new URL(rawHref, location.origin);
      } catch {
        return;
      }
      if (parsed.origin !== location.origin) return;
      if (!DEMO_ROUTES.has(parsed.pathname) && !a.hasAttribute('data-demo-link')) return;
      parsed.searchParams.set('as', v);
      a.setAttribute('href', parsed.pathname + parsed.search + parsed.hash);
    });
  }

  function syncDestinations(destinations = []) {
    const hasLahore = destinations.some(d => d.id === 'lahore');
    document.querySelectorAll('[data-scene="lahore"]').forEach(el => {
      el.hidden = !hasLahore;
    });
  }

  function setViewerId(nextId, { notify = false } = {}) {
    if (!isDemo || !nextId) return;
    if (nextId !== currentViewerId) invalidateSearch();
    currentViewerId = nextId;
    const sel = document.getElementById('viewer');
    if (sel && sel.value !== currentViewerId) sel.value = currentViewerId;
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set('as', currentViewerId);
    history.replaceState(null, '', nextUrl);
    syncDemoLinks(currentViewerId);
    if (notify) onViewerChange?.(currentViewerId);
  }

  function populateViewerSelect(members = []) {
    const sel = document.getElementById('viewer');
    if (!sel || !members.length) return;
    const sig = members.map(m => m.id).join(',');
    if (sel.dataset.membersSig !== sig) {
      sel.replaceChildren(...members.map(m => new Option(`${m.name} · ${m.relation}`, m.id)));
      sel.dataset.membersSig = sig;
    }
    if (members.some(m => m.id === currentViewerId)) {
      sel.value = currentViewerId;
    } else if (members[0]) {
      invalidateSearch();
      currentViewerId = members[0].id;
      sel.value = currentViewerId;
    }
    syncDemoLinks(currentViewerId);
  }

  if (isDemo) {
    syncDemoLinks(currentViewerId);
    const viewerSelect = document.getElementById('viewer');
    viewerSelect?.addEventListener('change', () => {
      setViewerId(viewerSelect.value, { notify: true });
    });
  }

  // Sarvam connection status & #api-dialog (demo pages)
  const apiDialog = document.getElementById('api-dialog');
  const settingsBtn = document.getElementById('settings');
  const connBadge = document.getElementById('connection');

  function setKeyReady(configured) {
    keyReady = Boolean(configured);
    shellState.keyReady = keyReady;
    if (connBadge) {
      connBadge.textContent = keyReady ? 'Voice ready' : 'Offline mode';
      connBadge.title = keyReady
        ? 'Sarvam AI connected (Saaras · 105B · Prism · Dictate · Embeddings · Mayura · Bulbul · Document AI)'
        : 'Connect a Sarvam API key to enable live voice and AI';
      connBadge.dataset.ready = String(keyReady);
    }
    onKeyStatus?.(keyReady);
  }

  function openKeyDialog() {
    if (!apiDialog) return;
    if (!desktopNav.matches) closeNavMenu({ restoreFocus: false });
    if (!apiDialog.open) apiDialog.showModal();
  }
  shellState.openKeyDialog = openKeyDialog;

  if (isDemo) {
    settingsBtn?.addEventListener('click', openKeyDialog);
    document.getElementById('close-settings')?.addEventListener('click', () => apiDialog?.close());
    apiDialog?.addEventListener('close', () => {
      const keyInput = document.getElementById('api-key');
      const keyStatus = document.getElementById('key-status');
      if (keyInput) keyInput.value = '';
      if (keyStatus) keyStatus.textContent = '';
    });

    async function updateKey(newKey) {
      const keyStatus = document.getElementById('key-status');
      try {
        const r = await fetch('/api/key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: newKey }),
        });
        if (!r.ok) {
          const err = await r.json().catch(() => ({}));
          throw new Error(err.error || 'The local server could not set the key.');
        }
        const d = await r.json();
        setKeyReady(d.configured);
        const keyInput = document.getElementById('api-key');
        if (keyInput) keyInput.value = '';
        apiDialog?.close();
        showToast(keyReady ? 'Key set. Sarvam AI is ready.' : 'Sarvam key cleared.');
      } catch (err) {
        if (keyStatus) keyStatus.textContent = err.message;
      }
    }

    document.getElementById('key-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const val = document.getElementById('api-key')?.value.trim() || '';
      const keyStatus = document.getElementById('key-status');
      if (!val) {
        if (keyStatus) keyStatus.textContent = 'Paste your Sarvam API key first.';
        return;
      }
      updateKey(val);
    });
    document.getElementById('remove-key')?.addEventListener('click', () => updateKey(''));
    document.getElementById('test-key')?.addEventListener('click', async () => {
      const keyStatus = document.getElementById('key-status');
      if (keyStatus) keyStatus.textContent = 'Checking live Sarvam 105B access…';
      try {
        const r = await fetch('/api/check-sarvam', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        if (keyStatus) keyStatus.textContent = `Connected! ${d.model} responded in ${d.elapsedMs}ms.`;
      } catch (err) {
        if (keyStatus) keyStatus.textContent = err.message;
      }
    });

    fetch('/api/status')
      .then(r => r.json())
      .then(d => {
        setKeyReady(d.configured);
        if (d.canEditKey === false && settingsBtn) settingsBtn.hidden = true;
      })
      .catch(() => setKeyReady(false));
  }

  // Right-side Semantic Search (#global-search, #search-semantic, #search-results)
  const searchInput = document.getElementById('global-search');
  const semanticBtn = document.getElementById('search-semantic');
  const searchPop = document.getElementById('search-results');
  let searchTimer = null;
  let semanticSearch = false;
  let searchGeneration = 0;
  invalidateSearch = () => {
    searchGeneration++;
    clearTimeout(searchTimer);
    if (searchPop) { searchPop.hidden = true; searchPop.replaceChildren(); }
  };

  function defaultSearchHitNavigate(hit, vId) {
    const asParam = `?as=${encodeURIComponent(vId)}`;
    if (hit.tab === 'stories') {
      const targetId = `story-${hit.id}`;
      if (location.pathname === '/stories') {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
          el.classList.add('is-highlighted');
          setTimeout(() => el.classList.remove('is-highlighted'), 2200);
          return;
        }
      }
      location.href = `/stories${asParam}#story-${encodeURIComponent(hit.id)}`;
      return;
    }
    if (hit.tab === 'capsules') {
      const targetId = `capsule-${hit.id}`;
      if (location.pathname === '/capsules') {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
          el.classList.add('is-highlighted');
          setTimeout(() => el.classList.remove('is-highlighted'), 2200);
          return;
        }
      }
      location.href = `/capsules${asParam}#capsule-${encodeURIComponent(hit.id)}`;
      return;
    }
    if (hit.tab === 'guide') {
      location.href = `/${asParam}#guide`;
      return;
    }
    if (hit.type === 'photo') {
      location.href = `/${asParam}#photos`;
      return;
    }
    const scenePath = hit.scene && hit.scene !== 'courtyard' ? `/${encodeURIComponent(hit.scene)}` : '/';
    location.href = `${scenePath}${asParam}#memory=${encodeURIComponent(hit.id)}`;
  }

  async function runSearch() {
    if (!searchInput || !searchPop) return;
    const q = searchInput.value.trim();
    const viewer = currentViewerId, modeAtStart = semanticSearch, generation = ++searchGeneration;
    if (!q) {
      searchPop.hidden = true;
      return;
    }
    const modeParam = semanticSearch ? '&mode=semantic' : '';
    try {
      const r = await fetch(`/api/search?as=${encodeURIComponent(currentViewerId)}&q=${encodeURIComponent(q)}${modeParam}`);
      if (generation !== searchGeneration || viewer !== currentViewerId || q !== searchInput.value.trim() || semanticSearch !== modeAtStart) return;
      if (!r.ok) {
        searchPop.hidden = true;
        return;
      }
      const { results = [], mode, elapsedMs } = await r.json();
      if (generation !== searchGeneration || viewer !== currentViewerId || q !== searchInput.value.trim() || semanticSearch !== modeAtStart) return;
      if (!results.length) {
        searchPop.innerHTML = '<small style="padding:8px 10px;display:block">No accessible matches found.</small>';
        searchPop.hidden = false;
        return;
      }
      const badge = mode === 'semantic' ? ` · EmbeddingGemma 2 (${elapsedMs || 0}ms)` : '';
      searchPop.replaceChildren(...results.map(hit => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'search-hit';
        const scoreTxt = typeof hit.score === 'number' ? ` · ${Math.round(hit.score * 100)}%` : '';
        b.innerHTML = `<strong>${escapeHtml(hit.title)}</strong><small>${escapeHtml(String(hit.type || '').toUpperCase())}${scoreTxt} · ${escapeHtml(hit.subtitle || '')}${escapeHtml(badge)}</small>`;
        b.addEventListener('click', () => {
          searchGeneration++;
          searchPop.hidden = true;
          searchInput.value = '';
          if (typeof onSearchHit === 'function') onSearchHit(hit, currentViewerId);
          else defaultSearchHitNavigate(hit, currentViewerId);
        });
        return b;
      }));
      searchPop.hidden = false;
    } catch {
      if (generation === searchGeneration) searchPop.hidden = true;
    }
  }

  if (isDemo && searchInput && searchPop) {
    searchInput.title = 'Search memories (Ctrl+K or Command+K)';
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (navDrawer && !navDrawer.hidden && !desktopNav.matches) closeNavMenu({ restoreFocus: false });
        searchInput.focus(); searchInput.select();
      }
    });
    semanticBtn?.addEventListener('click', () => {
      semanticSearch = !semanticSearch;
      semanticBtn.setAttribute('aria-pressed', String(semanticSearch));
      semanticBtn.textContent = semanticSearch ? '✦ AI ON' : '✦ AI';
      searchInput.placeholder = semanticSearch ? 'Search by meaning (10 langs)…' : 'Search memories…';
      if (searchInput.value.trim()) runSearch();
    });
    searchInput.addEventListener('input', () => {
      searchGeneration++;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(runSearch, 160);
    });
    searchInput.addEventListener('keydown', e => {
      if (e.key === 'Escape') { searchGeneration++; searchPop.hidden = true; }
      if (e.key === 'ArrowDown' && !searchPop.hidden) {
        const first = searchPop.querySelector('button');
        if (first) { e.preventDefault(); first.focus(); }
      }
    });
    searchPop.addEventListener('keydown', e => {
      const items = [...searchPop.querySelectorAll('button')];
      const index = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { searchGeneration++; searchPop.hidden = true; searchInput.focus(); }
      else if (e.key === 'ArrowDown' && index < items.length - 1) { e.preventDefault(); items[index + 1].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (index > 0) items[index - 1].focus(); else searchInput.focus(); }
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('.search-wrap')) { searchGeneration++; searchPop.hidden = true; }
    });
  }

  // Animated custom dropdown enhancer (keeps native <select> intact & synced)
  enhanceSelects();

  // Persistent Dadi Ji pixel-art guide chatbot (Namaste when open, cursor-tracking idle, disco Easter egg)
  initDadi({
    getEra: () => currentEra,
    isReducedMotion: () => reducedMotion,
    isSoundOff: () => soundOff,
  });

  // 6-character pixel-art avatar picker (boy, girl, uncle, aunty, dada, dadi)
  initCharacterPicker({ getEra: () => currentEra });

  // Brief 3.2s rectangular floating welcome banner once per tab session
  try {
    if (sessionStorage.getItem('virasat_welcomed') !== 'true') {
      sessionStorage.setItem('virasat_welcomed', 'true');
      showWelcomeBanner(
        isDemo ? 'Namaste · Welcome to Virasat' : 'Welcome to Family Space',
        isDemo ? 'Walk the courtyard, listen to voices, or tap 🥚 for a surprise.' : 'Your private family courtyard awaits.',
        3200
      );
    }
  } catch {}

  // On pages without connectDemoWorld (e.g. /family), verify any active call in sessionStorage
  if (!isDemo) {
    restoreActiveCallFromServer();
  }

  return {
    getViewerId: () => currentViewerId,
    setViewerId,
    getEra: () => currentEra,
    isReducedMotion: () => reducedMotion,
    isSoundOff: () => soundOff,
    isRaining: () => raining,
    isDiwali: () => diwali,
    isKeyReady: () => keyReady,
    openKeyDialog,
    closeNavMenu,
    populateViewerSelect,
    syncDestinations,
    syncDemoLinks,
    speakText,
  };
}

export function connectDemoWorld({
  getViewerId,
  scene = 'courtyard',
  onOpen,
  onSnapshot,
  onPresence,
  onRtcSignal,
} = {}) {
  let closed = false;
  let socket = null;
  let reconnectTimer = null;
  let snapshotSeq = 0;

  function resolveViewer() {
    return (typeof getViewerId === 'function' ? getViewerId() : '') || 'ananya';
  }

  function resolveScene() {
    return (typeof scene === 'function' ? scene() : scene) || 'courtyard';
  }

  async function fetchInitialWorld(viewerId) {
    const seq = ++snapshotSeq;
    try {
      const r = await fetch(`/api/world?as=${encodeURIComponent(viewerId)}`);
      if (!r.ok || closed || seq !== snapshotSeq) return;
      const data = await r.json();
      if (!closed && seq === snapshotSeq && resolveViewer() === viewerId) {
        syncActiveCallDock(data, viewerId);
        onSnapshot?.(data);
      }
    } catch { /* WebSocket will still deliver snapshot */ }
  }

  function openSocket() {
    if (closed || typeof WebSocket === 'undefined') return;
    if (socket) {
      try { socket.close(); } catch {}
    }
    const viewerId = resolveViewer();
    const activeScene = resolveScene();
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/api/world-ws?as=${encodeURIComponent(viewerId)}&scene=${encodeURIComponent(activeScene)}`);
    socket = ws;

    ws.addEventListener('open', () => {
      if (closed || socket !== ws) return;
      onOpen?.(ws);
    });

    ws.addEventListener('message', e => {
      if (closed || socket !== ws) return;
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.event === 'world') {
        snapshotSeq++;
        syncActiveCallDock(msg.data, resolveViewer());
        onSnapshot?.(msg.data);
      } else if (msg.event === 'presence') {
        onPresence?.(msg.peers || []);
      } else if (msg.event === 'rtc.offer' || msg.event === 'rtc.answer' || msg.event === 'rtc.ice') {
        onRtcSignal?.(msg);
      }
    });

    ws.addEventListener('close', () => {
      if (!closed && socket === ws) {
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          if (!closed && socket === ws) openSocket();
        }, 2000);
      }
    });
  }

  fetchInitialWorld(resolveViewer());
  openSocket();

  return {
    send(obj) {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(obj));
        return true;
      }
      return false;
    },
    switchViewer(id) {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ event: 'viewer', viewerId: id }));
      } else {
        fetchInitialWorld(id);
        openSocket();
      }
    },
    getSocket() {
      return socket;
    },
    close() {
      closed = true;
      clearTimeout(reconnectTimer);
      if (socket) {
        try { socket.close(); } catch {}
      }
      socket = null;
    },
  };
}

let activeSelectCloser = null;
const SELECT_CHEVRON = '<svg class="vs-select-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function enhanceSelects(root = document) {
  if (typeof document === 'undefined') return;
  const targets = root.querySelectorAll(
    'select#theme-select, select#viewer, select#private-peer, select#stories-sort, select#cap-recipient, select#cap-visibility, select#cap-trigger, select#cap-guardian, select#cap-tz'
  );
  targets.forEach(sel => {
    if (sel.dataset.vsEnhanced === 'true') return;
    sel.dataset.vsEnhanced = 'true';

    const wrap = document.createElement('div');
    wrap.className = 'vs-select';
    if (sel.id === 'theme-select') wrap.classList.add('is-align-right');
    if (sel.id === 'private-peer' || sel.id.startsWith('cap-')) wrap.classList.add('is-block');

    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.classList.add('vs-select-native');
    sel.setAttribute('tabindex', '-1');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'vs-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (sel.getAttribute('aria-label')) trigger.setAttribute('aria-label', sel.getAttribute('aria-label'));

    const labelSpan = document.createElement('span');
    labelSpan.className = 'vs-select-label';
    trigger.append(labelSpan);
    trigger.insertAdjacentHTML('beforeend', SELECT_CHEVRON);

    const menu = document.createElement('div');
    menu.className = 'vs-select-menu';
    menu.setAttribute('role', 'listbox');

    wrap.append(trigger, menu);

    function syncLabel() {
      const opt = sel.selectedOptions?.[0] || sel.options?.[0];
      labelSpan.textContent = opt ? opt.textContent : 'Select…';
      trigger.disabled = sel.disabled;
      menu.querySelectorAll('.vs-select-opt').forEach(b => {
        b.setAttribute('aria-selected', String(b.dataset.value === sel.value));
      });
    }

    function rebuildMenu() {
      const opts = [...sel.options];
      if (!opts.length) {
        const empty = document.createElement('span');
        empty.className = 'sp-hint';
        empty.style.cssText = 'display:block;padding:6px 10px;margin:0';
        empty.textContent = 'No options available';
        menu.replaceChildren(empty);
        syncLabel();
        return;
      }
      menu.replaceChildren(...opts.map(opt => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'vs-select-opt';
        b.setAttribute('role', 'option');
        b.dataset.value = opt.value;
        b.disabled = opt.disabled;
        b.textContent = opt.textContent;
        b.setAttribute('aria-selected', String(opt.value === sel.value));
        b.addEventListener('click', () => {
          const changed = sel.value !== opt.value;
          sel.value = opt.value;
          closeMenu(true);
          syncLabel();
          if (changed) sel.dispatchEvent(new Event('change', { bubbles: true }));
        });
        return b;
      }));
      syncLabel();
    }

    function openMenu() {
      if (trigger.disabled) return;
      if (activeSelectCloser && activeSelectCloser !== closeMenu) activeSelectCloser(false);
      wrap.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      activeSelectCloser = closeMenu;
      const cur = menu.querySelector('.vs-select-opt[aria-selected="true"]:not(:disabled)');
      if (cur) setTimeout(() => cur.focus({ preventScroll: true }), 20);
    }

    function closeMenu(restoreFocus = false) {
      wrap.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      if (activeSelectCloser === closeMenu) activeSelectCloser = null;
      if (restoreFocus) trigger.focus({ preventScroll: true });
    }

    trigger.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      if (wrap.classList.contains('is-open')) closeMenu(false);
      else openMenu();
    });

    trigger.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
    });

    menu.addEventListener('keydown', e => {
      const items = [...menu.querySelectorAll('.vs-select-opt:not(:disabled)')];
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(idx + 1) % items.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(idx - 1 + items.length) % items.length]?.focus(); }
      else if (e.key === 'Tab') { closeMenu(false); }
    });

    sel.addEventListener('change', syncLabel);
    const mo = new MutationObserver(rebuildMenu);
    mo.observe(sel, { childList: true, attributes: true, attributeFilter: ['disabled', 'selected'], subtree: true });

    rebuildMenu();
  });

  if (!document.documentElement.dataset.vsOutsideBound) {
    document.documentElement.dataset.vsOutsideBound = 'true';
    document.addEventListener('click', e => {
      if (activeSelectCloser && !e.target.closest('.vs-select')) activeSelectCloser(false);
    });
  }
}

// Persistent bottom-right active private call popup (synced with server across all pages)
const ACTIVE_CALL_KEY = 'virasat_active_call';
let callDockTimer = 0;
let callDockState = null;

function readActiveCall() {
  try {
    const raw = sessionStorage.getItem(ACTIVE_CALL_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && parsed.viewerId && parsed.peerName ? parsed : null;
  } catch {
    return null;
  }
}

function writeActiveCall(state) {
  try {
    if (state) sessionStorage.setItem(ACTIVE_CALL_KEY, JSON.stringify(state));
    else sessionStorage.removeItem(ACTIVE_CALL_KEY);
  } catch {}
}

function formatCallElapsed(startedAt) {
  const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function renderActiveCallDock(state) {
  if (typeof document === 'undefined') return;
  callDockState = state || null;
  let dock = document.getElementById('active-call-dock');
  if (!state) {
    clearInterval(callDockTimer);
    callDockTimer = 0;
    document.body.classList.remove('has-active-call');
    if (dock) dock.hidden = true;
    return;
  }
  if (!dock) {
    dock = document.createElement('aside');
    dock.id = 'active-call-dock';
    dock.className = 'active-call-dock';
    dock.setAttribute('aria-label', 'Active private call');
    dock.innerHTML = `<span class="call-dock-dot" aria-hidden="true"></span>
      <div class="call-dock-meta">
        <span class="call-dock-eyebrow">Private call</span>
        <span class="call-dock-peer" id="call-dock-peer"></span>
        <span class="call-dock-timer" id="call-dock-timer">00:00</span>
      </div>
      <div class="call-dock-actions">
        <a class="mini" id="call-dock-open" href="/gather">Bonfire</a>
        <button type="button" class="mini danger" id="call-dock-end">End</button>
      </div>`;
    document.body.appendChild(dock);

    dock.querySelector('#call-dock-end')?.addEventListener('click', async () => {
      const active = callDockState;
      if (!active) return;
      const btn = dock.querySelector('#call-dock-end');
      if (btn) btn.disabled = true;
      try {
        const r = await fetch(`/api/gathering?as=${encodeURIComponent(active.viewerId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endPrivateCall: true }),
        });
        if (!r.ok) {
          const err = await r.json().catch(() => ({}));
          throw new Error(err.error || 'Could not end private call.');
        }
        writeActiveCall(null);
        renderActiveCallDock(null);
        window.dispatchEvent(new CustomEvent('virasat:call-ended'));
        showToast('Private call ended. Mic remains muted.');
      } catch (err) {
        showToast(err.message || 'Network error while ending call.');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  const peerEl = dock.querySelector('#call-dock-peer');
  const openLink = dock.querySelector('#call-dock-open');
  const timerEl = dock.querySelector('#call-dock-timer');
  if (peerEl) peerEl.textContent = `with ${state.peerName}`;
  if (openLink) {
    openLink.href = `/gather?as=${encodeURIComponent(state.viewerId)}`;
    openLink.hidden = location.pathname === '/gather';
  }
  if (timerEl) timerEl.textContent = formatCallElapsed(state.startedAt);
  dock.hidden = false;
  document.body.classList.add('has-active-call');

  if (!callDockTimer) {
    callDockTimer = window.setInterval(() => {
      if (!callDockState) {
        clearInterval(callDockTimer);
        callDockTimer = 0;
        return;
      }
      const el = document.getElementById('call-dock-timer');
      if (el) el.textContent = formatCallElapsed(callDockState.startedAt);
    }, 1000);
  }
}

export function syncActiveCallDock(worldData, viewerId) {
  if (!worldData || !viewerId) return;
  const members = worldData.gathering?.privateCall?.members;
  if (!Array.isArray(members) || !members.includes(viewerId)) {
    writeActiveCall(null);
    renderActiveCallDock(null);
    return;
  }
  const peerId = members.find(id => id !== viewerId) || '';
  const peer = (worldData.members || []).find(m => m.id === peerId);
  const peerName = peer?.name || peerId || 'Relative';
  const prev = readActiveCall();
  const startedAt = (prev && prev.viewerId === viewerId && prev.peerId === peerId && Number.isFinite(prev.startedAt))
    ? prev.startedAt
    : Date.now();
  const next = { viewerId, peerId, peerName, startedAt };
  writeActiveCall(next);
  renderActiveCallDock(next);
}

async function restoreActiveCallFromServer() {
  const saved = readActiveCall();
  if (!saved) return;
  renderActiveCallDock(saved);
  try {
    const r = await fetch(`/api/world?as=${encodeURIComponent(saved.viewerId)}`);
    if (!r.ok) {
      writeActiveCall(null);
      renderActiveCallDock(null);
      return;
    }
    const data = await r.json();
    syncActiveCallDock(data, saved.viewerId);
  } catch { /* Keep current state if momentarily offline */ }
}
