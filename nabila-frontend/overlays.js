/* ==========================================================================
 * SentinelX — in-page warning UI
 * File: extension/ui/overlays.js
 *
 * Public API (also available as window.SentinelXOverlays):
 *   showFormWarning({ fromDomain, toDomain, onContinue, onCancel })
 *   showPasteWarning({ kind, onMask, onPasteAnyway })
 *   showHighlightLabels(listOfFlaggedElements)
 *   clearHighlights()
 *
 * Plain JS, no dependencies. Every overlay lives in its own Shadow DOM so the
 * host page's CSS cannot touch it. All untrusted strings (domains, kind) are
 * written with textContent, never innerHTML.
 * ========================================================================== */
(() => {
  'use strict';

  if (globalThis.__sentinelxOverlaysLoaded) return; // safe against double injection
  globalThis.__sentinelxOverlaysLoaded = true;

  /* ------------------------------------------------------------------------
   * Design tokens
   * ---------------------------------------------------------------------- */
  const CSS = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }

    .sx {
      --obsidian: #0B0F19;
      --surface:  #161E31;
      --red:      #DC2626;
      --red-soft: #FCA5A5;
      --text:     #E5E7EB;
      --muted:    #94A3B8;
      --line:     rgba(255, 255, 255, 0.08);
      --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;

      font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 14px;
      line-height: 1.5;
      color: var(--text);
      -webkit-font-smoothing: antialiased;
      text-align: left;
    }

    /* ---------- Buttons ---------- */
    .btn {
      appearance: none;
      -webkit-appearance: none;
      border: 1px solid transparent;
      cursor: pointer;
      font: inherit;
      font-weight: 600;
      font-size: 14px;
      line-height: 1.2;
      padding: 11px 18px;
      border-radius: 10px;
      white-space: nowrap;
      transition: background-color .15s ease, border-color .15s ease, transform .05s ease;
    }
    .btn:active { transform: translateY(1px); }
    .btn:focus-visible { outline: 2px solid #60A5FA; outline-offset: 2px; }
    .btn.primary { background: #F8FAFC; color: var(--obsidian); }
    .btn.primary:hover { background: #FFFFFF; }
    .btn.secondary {
      background: transparent;
      color: #CBD5E1;
      border-color: rgba(255, 255, 255, 0.16);
      font-weight: 500;
    }
    .btn.secondary:hover { background: rgba(255, 255, 255, 0.06); border-color: rgba(255, 255, 255, 0.28); }

    /* ---------- Modal (form warning) ---------- */
    .backdrop {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      pointer-events: auto;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: rgba(5, 8, 15, 0.74);
      -webkit-backdrop-filter: blur(6px);
      backdrop-filter: blur(6px);
      animation: sx-fade .18s ease-out;
    }
    .modal {
      width: 100%;
      max-width: 460px;
      max-height: 100%;
      overflow: auto;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 28px;
      box-shadow: 0 24px 64px rgba(0, 0, 0, .6), 0 0 0 1px rgba(220, 38, 38, .22);
      animation: sx-pop .22s cubic-bezier(.2, .9, .3, 1.15);
    }
    .icon-wrap {
      width: 56px; height: 56px;
      display: flex; align-items: center; justify-content: center;
      border-radius: 50%;
      background: rgba(220, 38, 38, .12);
      border: 1px solid rgba(220, 38, 38, .35);
      margin-bottom: 18px;
    }
    .title {
      margin: 0 0 6px;
      font-size: 19px;
      line-height: 1.3;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: #F8FAFC;
    }
    .sub { margin: 0 0 20px; color: var(--muted); font-size: 14px; }

    .route {
      background: var(--obsidian);
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 14px 16px;
      margin-bottom: 22px;
    }
    .route-label {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: .08em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 2px;
    }
    .domain {
      font-family: var(--mono);
      font-size: 14px;
      color: var(--text);
      word-break: break-all;
      overflow-wrap: anywhere;
    }
    .domain.danger { color: var(--red-soft); }
    .route-arrow { display: flex; justify-content: center; margin: 8px 0; color: var(--red); }

    .actions { display: flex; gap: 10px; }
    .actions .btn { flex: 1; }

    /* ---------- Bottom bar (paste warning) ---------- */
    .bar-wrap {
      position: fixed;
      left: 0; right: 0; bottom: 20px;
      display: flex;
      justify-content: center;
      padding: 0 16px;
      pointer-events: none;
    }
    .bar {
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: 14px;
      width: 100%;
      max-width: 780px;
      background: var(--obsidian);
      border: 1px solid rgba(220, 38, 38, .45);
      border-left: 4px solid var(--red);
      border-radius: 14px;
      padding: 12px 14px 12px 16px;
      box-shadow: 0 16px 48px rgba(0, 0, 0, .55);
      animation: sx-rise .25s cubic-bezier(.2, .9, .3, 1.1);
    }
    .bar-icon { flex: none; display: flex; }
    .bar-text { flex: 1; min-width: 0; }
    .bar-title { font-weight: 600; color: #F8FAFC; font-size: 14px; overflow-wrap: anywhere; }
    .bar-sub { color: var(--muted); font-size: 12.5px; }
    .bar-actions { flex: none; display: flex; gap: 8px; }
    .bar .btn { padding: 9px 14px; font-size: 13.5px; }

    @media (max-width: 560px) {
      .modal { padding: 22px; }
      .actions { flex-direction: column-reverse; }
      .bar { flex-wrap: wrap; }
      .bar-actions { width: 100%; }
      .bar-actions .btn { flex: 1; }
    }

    /* ---------- Highlights ---------- */
    .hl-layer { position: fixed; top: 0; left: 0; width: 0; height: 0; pointer-events: none; }
    .hl-box {
      position: absolute;
      top: 0; left: 0;
      border: 3px solid #DC2626;
      border-radius: 4px;
      pointer-events: none;
      display: none;
    }
    .hl-tag {
      position: absolute;
      left: -3px;
      bottom: 100%;
      margin-bottom: 3px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #DC2626;
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: .02em;
      line-height: 1.4;
      padding: 3px 8px;
      border-radius: 6px 6px 0 0;
      white-space: nowrap;
      box-shadow: 0 2px 8px rgba(0, 0, 0, .35);
    }
    .hl-box.flip .hl-tag {
      bottom: auto; top: 0; left: 0; margin: 0;
      border-radius: 0 0 6px 0;
    }

    @keyframes sx-fade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes sx-pop  { from { opacity: 0; transform: translateY(8px) scale(.97); } to { opacity: 1; transform: none; } }
    @keyframes sx-rise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) {
      .backdrop, .modal, .bar { animation: none; }
      .btn { transition: none; }
    }
  `;

  /* ------------------------------------------------------------------------
   * Static inline SVGs (trusted constants — no user data is ever mixed in)
   * ---------------------------------------------------------------------- */
  const ICON_SHIELD_LG =
    '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" focusable="false">' +
    '<path d="M12 2 4 5v6.2c0 4.9 3.3 8.7 8 10.8 4.7-2.1 8-5.9 8-10.8V5l-8-3z" fill="#DC2626"/>' +
    '<path d="M12 7.5v5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none"/>' +
    '<circle cx="12" cy="16" r="1.25" fill="#fff"/></svg>';

  const ICON_SHIELD_SM =
    '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false">' +
    '<path d="M12 2 4 5v6.2c0 4.9 3.3 8.7 8 10.8 4.7-2.1 8-5.9 8-10.8V5l-8-3z" fill="#DC2626"/>' +
    '<path d="M12 7.5v5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none"/>' +
    '<circle cx="12" cy="16" r="1.25" fill="#fff"/></svg>';

  const ICON_ARROW_DOWN =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" ' +
    'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 4v15M6 13l6 6 6-6"/></svg>';

  const ICON_WARN_TINY =
    '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" focusable="false">' +
    '<path d="M12 3 2 21h20L12 3z" fill="#fff"/>' +
    '<path d="M12 10v5" stroke="#DC2626" stroke-width="2.4" stroke-linecap="round"/>' +
    '<circle cx="12" cy="18" r="1.3" fill="#DC2626"/></svg>';

  /* ------------------------------------------------------------------------
   * Small helpers
   * ---------------------------------------------------------------------- */
  function svg(markup) {
    const t = document.createElement('template');
    t.innerHTML = markup; // constants only
    return t.content.firstElementChild;
  }

  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v);
    }
    for (const c of kids) if (c) n.append(c);
    return n;
  }

  function call(cb) {
    if (typeof cb !== 'function') return;
    try { cb(); } catch (err) { console.error('[SentinelX] callback error:', err); }
  }

  function str(v, fallback) {
    const s = v == null ? '' : String(v).trim();
    return s || fallback;
  }

  let sharedSheet = null;
  function applyStyles(root) {
    // Constructable stylesheets are not blocked by the host page's CSP.
    try {
      if (!sharedSheet) {
        sharedSheet = new CSSStyleSheet();
        sharedSheet.replaceSync(CSS);
      }
      root.adoptedStyleSheets = [sharedSheet];
      return;
    } catch (_) { /* fall back below */ }
    const st = document.createElement('style');
    st.textContent = CSS;
    root.prepend(st);
  }

  // One full-viewport, click-through host per overlay, mounted on <html>
  // (not <body>, which pages sometimes transform and break position: fixed).
  function mountHost(kind) {
    const host = document.createElement('sentinelx-overlay');
    host.setAttribute('data-kind', kind);
    const forced = [
      ['all', 'initial'], ['display', 'block'], ['position', 'fixed'],
      ['top', '0'], ['left', '0'], ['right', '0'], ['bottom', '0'],
      ['z-index', '2147483647'], ['pointer-events', 'none'],
    ];
    for (const [p, v] of forced) host.style.setProperty(p, v, 'important');
    const root = host.attachShadow({ mode: 'open' });
    applyStyles(root);
    (document.documentElement || document.body).appendChild(host);
    return { host, root };
  }

  // Ignore synthetic events: an open shadow root means a hostile page script
  // could otherwise call .click() on "Continue anyway".
  const trusted = (e) => e && e.isTrusted === true;

  /* ------------------------------------------------------------------------
   * 1) Form warning modal
   * ---------------------------------------------------------------------- */
  let modal = null; // { cleanup }

  function closeModal() {
    if (!modal) return;
    const m = modal;
    modal = null;
    m.cleanup();
  }

  function showFormWarning(opts) {
    const { fromDomain, toDomain, onContinue, onCancel } = opts || {};
    closeModal();

    const prevFocus = document.activeElement;
    const { host, root } = mountHost('form-warning');
    let done = false;

    const cancelBtn = el('button', { class: 'btn primary', type: 'button', text: 'Cancel' });
    const continueBtn = el('button', { class: 'btn secondary', type: 'button', text: 'Continue anyway' });

    const dialog = el('div', {
      class: 'modal', role: 'alertdialog', 'aria-modal': 'true',
      'aria-labelledby': 'sx-title', 'aria-describedby': 'sx-desc',
    },
      el('div', { class: 'icon-wrap' }, svg(ICON_SHIELD_LG)),
      el('h2', { class: 'title', id: 'sx-title', text: 'This form is sending your data to a different site' }),
      el('p', { class: 'sub', id: 'sx-desc', text: 'Only continue if you trust the destination.' }),
      el('div', { class: 'route' },
        el('div', { class: 'route-label', text: 'You are on' }),
        el('div', { class: 'domain', text: str(fromDomain, '(unknown site)') }),
        el('div', { class: 'route-arrow' }, svg(ICON_ARROW_DOWN)),
        el('div', { class: 'route-label', text: 'Your data will be sent to' }),
        el('div', { class: 'domain danger', text: str(toDomain, '(unknown site)') }),
      ),
      el('div', { class: 'actions' }, cancelBtn, continueBtn),
    );

    root.append(el('div', { class: 'sx backdrop' }, dialog));

    const finish = (cb) => {
      if (done) return;
      done = true;
      closeModal();
      call(cb);
    };

    cancelBtn.addEventListener('click', (e) => { if (trusted(e)) finish(onCancel); });
    continueBtn.addEventListener('click', (e) => { if (trusted(e)) finish(onContinue); });

    const focusables = [cancelBtn, continueBtn];
    const onKey = (e) => {
      if (!trusted(e)) return;
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        finish(onCancel);
      } else if (e.key === 'Tab') {
        e.preventDefault(); e.stopPropagation();
        let i = focusables.indexOf(root.activeElement);
        if (e.shiftKey) i = i <= 0 ? focusables.length - 1 : i - 1;
        else i = i === focusables.length - 1 ? 0 : i + 1;
        focusables[i].focus();
      }
    };
    const onFocusIn = (e) => { if (e.target !== host) cancelBtn.focus(); };

    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocusIn, true);

    modal = {
      cleanup() {
        document.removeEventListener('keydown', onKey, true);
        document.removeEventListener('focusin', onFocusIn, true);
        host.remove();
        try { if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true }); } catch (_) {}
      },
    };

    // Safe default: Enter/Space on the focused button = Cancel.
    cancelBtn.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------------
   * 2) Paste warning bar
   * ---------------------------------------------------------------------- */
  let bar = null; // { cleanup }

  function closeBar() {
    if (!bar) return;
    const b = bar;
    bar = null;
    b.cleanup();
  }

  function describeKind(kind) {
    const k = typeof kind === 'string' ? kind.trim() : '';
    if (!k) return 'an API key';
    if (/^(a|an|the|some|your)\s/i.test(k)) return k;
    return (/^[aeiou]/i.test(k) ? 'an ' : 'a ') + k;
  }

  function showPasteWarning(opts) {
    const { kind, onMask, onPasteAnyway } = opts || {};
    closeBar();

    const { host, root } = mountHost('paste-warning');
    let done = false;

    const maskBtn = el('button', { class: 'btn primary', type: 'button', text: 'Mask it' });
    const pasteBtn = el('button', { class: 'btn secondary', type: 'button', text: 'Paste anyway' });

    const barEl = el('div', { class: 'bar', role: 'alert' },
      el('div', { class: 'bar-icon' }, svg(ICON_SHIELD_SM)),
      el('div', { class: 'bar-text' },
        el('div', { class: 'bar-title', text: 'This paste looks like it contains ' + describeKind(kind) }),
        el('div', { class: 'bar-sub', text: 'SentinelX paused it so you can decide.' }),
      ),
      el('div', { class: 'bar-actions' }, maskBtn, pasteBtn),
    );

    root.append(el('div', { class: 'sx bar-wrap' }, barEl));

    const finish = (cb) => {
      if (done) return;
      done = true;
      closeBar();
      call(cb);
    };

    maskBtn.addEventListener('click', (e) => { if (trusted(e)) finish(onMask); });
    pasteBtn.addEventListener('click', (e) => { if (trusted(e)) finish(onPasteAnyway); });

    // Deliberately no focus stealing: the user's text field keeps focus so the
    // engine can insert the (masked or original) text where the caret is.
    bar = { cleanup() { host.remove(); } };
  }

  /* ------------------------------------------------------------------------
   * 3 + 4) Highlights
   * ---------------------------------------------------------------------- */
  let hl = null; // { cleanup }

  function toElements(list) {
    if (!list) return [];
    let arr;
    if (list.nodeType === 1) arr = [list];
    else if (typeof list.length === 'number' && typeof list !== 'string') arr = Array.from(list);
    else if (typeof list[Symbol.iterator] === 'function') arr = Array.from(list);
    else arr = [list];

    const out = new Set();
    for (const item of arr) {
      const node = item && item.nodeType === 1 ? item
        : item && (item.element || item.el || item.node);
      if (node && node.nodeType === 1) out.add(node);
    }
    return [...out];
  }

  function clearHighlights() {
    if (!hl) return;
    const h = hl;
    hl = null;
    h.cleanup();
  }

  function showHighlightLabels(listOfFlaggedElements) {
    clearHighlights();
    const targets = toElements(listOfFlaggedElements);
    if (!targets.length) return;

    const { host, root } = mountHost('highlights');
    const layer = el('div', { class: 'sx hl-layer' });
    root.append(layer);

    const items = targets.map((target) => {
      const tag = el('span', { class: 'hl-tag' }, svg(ICON_WARN_TINY), el('span', { text: 'Hidden instruction' }));
      const box = el('div', { class: 'hl-box' }, tag);
      layer.append(box);
      return { target, box };
    });

    const MIN = 12;   // keep 1px / tiny hidden text visible
    const BORDER = 3; // matches .hl-box border width
    let raf = 0;

    const update = () => {
      raf = 0;
      for (const { target, box } of items) {
        if (!target.isConnected) { box.style.display = 'none'; continue; }
        const r = target.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) { box.style.display = 'none'; continue; } // display:none etc.
        const w = Math.max(r.width, MIN);
        const h = Math.max(r.height, MIN);
        const x = r.left - (w - r.width) / 2 - BORDER;
        const y = r.top - (h - r.height) / 2 - BORDER;
        box.style.display = 'block';
        box.style.width = (w + BORDER * 2) + 'px';
        box.style.height = (h + BORDER * 2) + 'px';
        box.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        box.classList.toggle('flip', y < 26); // no room above → put the tag inside
      }
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(schedule);
      items.forEach(({ target }) => ro.observe(target));
      ro.observe(document.documentElement);
    }
    const timer = setInterval(schedule, 400); // catches layout shifts with no scroll/resize

    update();

    hl = {
      cleanup() {
        window.removeEventListener('scroll', schedule, true);
        window.removeEventListener('resize', schedule);
        if (ro) ro.disconnect();
        clearInterval(timer);
        if (raf) cancelAnimationFrame(raf);
        host.remove();
      },
    };
  }

  /* ------------------------------------------------------------------------
   * Exports — same isolated world as the engine, so these are callable by
   * name when overlays.js is listed before the engine in content_scripts.
   * ---------------------------------------------------------------------- */
  const api = { showFormWarning, showPasteWarning, showHighlightLabels, clearHighlights };
  Object.assign(globalThis, api);
  globalThis.SentinelXOverlays = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();