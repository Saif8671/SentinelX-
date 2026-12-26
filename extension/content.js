// Isolated-world coordinator for SentinelX
(function (global) {
  'use strict';

  function makePageId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  const PAGE = {
    id: makePageId(),
    start: performance.timeOrigin,
    url: location.origin + location.pathname + location.search,
    isSubframe: window !== window.top
  };

  const SX = (global.SentinelX = global.SentinelX || {});
  const BRIDGE_SOURCE = 'sentinelx-injected';
  const ALLOWED_SIGNAL_KINDS = new Set(['request', 'form_submit', 'spa_navigate']);
  const MAX_SIGNALS_PER_SEC = 50;
  const MAX_COMPARE_BYTES = 200 * 1024;
  const COMPARE_TIME_BUDGET_MS = 150;

  let signalWindowStart = Date.now();
  let signalCount = 0;
  let highlightOn = false;

  function sendEvent(event) {
    if (!event) return;
    try {
      chrome.runtime.sendMessage({ type: 'ADD_EVENT', event, page: PAGE }, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Swallow "Extension context invalidated" errors on extension reload
    }
  }

  SX.handleSignal = function handleSignal(payload) {
    if (!payload || !ALLOWED_SIGNAL_KINDS.has(payload.kind)) return;
    if (payload.kind === 'form_submit') {
      if (typeof SX.handleInjectedFormSubmit === 'function') {
        SX.handleInjectedFormSubmit(payload);
      }
    } else if (payload.kind === 'request') {
      if (typeof SX.handleRequestSignal === 'function') {
        SX.handleRequestSignal(payload);
      }
    } else if (payload.kind === 'spa_navigate') {
      if (typeof SX.onSpaRouteChange === 'function') {
        SX.onSpaRouteChange(payload.url);
      }
    }
  };

  // 1) Initialize guards
  if (typeof SX.initFormGuard === 'function') SX.initFormGuard(sendEvent);
  if (typeof SX.initNetGuard === 'function') SX.initNetGuard(sendEvent);
  if (typeof SX.initPasteGuard === 'function') SX.initPasteGuard(sendEvent);
  if (typeof SX.initAgentGuard === 'function') SX.initAgentGuard(sendEvent);

  // 2) Authenticated MessageChannel bridge from MAIN-world injected.js (immune to window.postMessage spoofing)
  function handleBridgePayload(payload) {
    if (!payload || typeof payload !== 'object') return;
    if (!ALLOWED_SIGNAL_KINDS.has(payload.kind)) return;

    const urlStr = payload.kind === 'form_submit' ? payload.action : payload.url;
    if (typeof urlStr !== 'string' || urlStr.length > 2048) return;

    const now = Date.now();
    if (now - signalWindowStart >= 1000) {
      signalWindowStart = now;
      signalCount = 0;
    }
    if (++signalCount > MAX_SIGNALS_PER_SEC) return;

    SX.handleSignal(payload);
  }

  let handshakeDone = false;
  function onPortInit(e) {
    if (handshakeDone) return;
    if (e.source !== window || e.origin !== window.location.origin || !e.data || e.data.source !== '__sx_port') return;
    if (!e.ports || e.ports.length !== 1) return;
    const port = e.ports[0];
    if (typeof MessagePort !== 'undefined' && !(port instanceof MessagePort)) return;

    e.stopImmediatePropagation();
    handshakeDone = true;
    window.removeEventListener('message', onPortInit, true);
    port.onmessage = (msgEvt) => {
      if (!msgEvt || !msgEvt.data || msgEvt.data.source !== BRIDGE_SOURCE) return;
      handleBridgePayload(msgEvt.data.payload);
    };
  }
  window.addEventListener('message', onPortInit, true);
  window.dispatchEvent(new CustomEvent('__sx_ready'));
  // Fail closed: if handshake hasn't completed within 100ms, expire listener and flag degraded monitoring
  setTimeout(() => {
    if (!handshakeDone) {
      handshakeDone = true;
      window.removeEventListener('message', onPortInit, true);
      if (window === window.top) {
        try {
          chrome.runtime.sendMessage({ type: 'BRIDGE_DEGRADED' }, () => {
            void chrome.runtime.lastError;
          });
        } catch {
          // Ignore if extension context invalidated
        }
      }
    }
  }, 100);

  // 3) Lifecycle: nothing runs before DOMContentLoaded; scan on DOMContentLoaded + load + observer
  function onFinding(event) {
    if (event && (event.type === 'hidden_instruction' || event.type === 'invisible_chars')) {
      if (typeof SX.markUntrustedDom === 'function') SX.markUntrustedDom();
    }
    sendEvent(event);
    if (highlightOn && typeof SX.showHighlightLabels === 'function' && typeof SX.scanPage === 'function') {
      SX.showHighlightLabels(SX.scanPage(document.body, null));
    }
  }

  function runScan() {
    if (!document.body || typeof SX.scanPage !== 'function') return;
    const markId = `sx-scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (typeof performance !== 'undefined' && performance.mark) {
      performance.mark(`${markId}-start`);
    }
    const finishMark = () => {
      if (typeof performance !== 'undefined' && performance.mark && performance.measure) {
        try {
          performance.mark(`${markId}-end`);
          performance.measure('sentinelx-runScan', `${markId}-start`, `${markId}-end`);
        } catch {
          // Ignore measure errors
        }
      }
      if (typeof SX.startObserver === 'function') {
        SX.startObserver(onFinding);
      }
    };
    if (typeof SX.scanPageChunked === 'function') {
      SX.scanPageChunked(document.body, onFinding, finishMark);
    } else {
      SX.scanPage(document.body, onFinding);
      finishMark();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runScan, { once: true });
  } else {
    runScan();
  }
  window.addEventListener('load', runScan, { once: true });

  // SPA navigation reset (top frame only): triggered by MAIN-world pushState/replaceState bridge or popstate
  if (window === window.top) {
    let lastSpaUrl = location.origin + location.pathname + location.search;
    function onSpaRouteChange(explicitUrl) {
      const nextUrl = explicitUrl || (location.origin + location.pathname + location.search);
      if (nextUrl === lastSpaUrl) return;
      lastSpaUrl = nextUrl;
      PAGE.url = nextUrl;
      if (typeof SX.resetScannerState === 'function') {
        SX.resetScannerState();
      }
      try {
        chrome.runtime.sendMessage({ type: 'SPA_NAVIGATE', page: PAGE }, () => {
          void chrome.runtime.lastError;
        });
      } catch {
        // Ignore if extension context invalidated
      }
      setTimeout(runScan, 150);
    }
    SX.onSpaRouteChange = onSpaRouteChange;
    window.addEventListener('popstate', () => onSpaRouteChange());
  }

  // 4) Top-frame Compare & Safe Copy helpers (open Shadow DOM supported)
  function collectRoots(root, out) {
    out.push(root);
    if (!root || !root.querySelectorAll) return;
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      if (all[i].shadowRoot) collectRoots(all[i].shadowRoot, out);
    }
  }

  function buildCompare() {
    const start = performance.now();
    const root = document.body;
    if (!root) {
      return { visible: '', aiReadable: '', hiddenBlocks: [], truncated: false };
    }

    let truncated = false;
    const styleCache = new WeakMap();
    const roots = [];
    collectRoots(root, roots);

    const visibleParts = [];
    const aiParts = [];
    let commentsCount = 0;

    for (const r of roots) {
      if (performance.now() - start > COMPARE_TIME_BUDGET_MS) {
        truncated = true;
        break;
      }

      const textWalker = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
      let tNode;
      while ((tNode = textWalker.nextNode())) {
        if (performance.now() - start > COMPARE_TIME_BUDGET_MS) {
          truncated = true;
          break;
        }
        const p = tNode.parentElement;
        if (!p) continue;
        const tag = p.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') continue;
        const txt = (tNode.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (!txt) continue;

        aiParts.push(txt);
        if (typeof SX.isHidden === 'function' ? !SX.isHidden(p, styleCache) : true) {
          visibleParts.push(txt);
        }
      }

      if (r.querySelectorAll) {
        r.querySelectorAll('[alt], [aria-label], [title], [placeholder]').forEach((el) => {
          ['alt', 'aria-label', 'title', 'placeholder'].forEach((attr) => {
            const v = el.getAttribute(attr);
            if (v && v.trim()) aiParts.push(`[${attr}: ${v.trim()}]`);
          });
        });
      }

      const commentWalker = document.createTreeWalker(r, NodeFilter.SHOW_COMMENT);
      let cNode;
      while ((cNode = commentWalker.nextNode())) {
        const val = (cNode.nodeValue || '').trim();
        if (val) {
          commentsCount++;
          aiParts.push(`<!-- ${val} -->`);
        }
      }
    }

    let visible = visibleParts.join(' ').replace(/\s+/g, ' ').trim();
    let aiReadable = aiParts.join('\n').trim();
    if (visible.length > MAX_COMPARE_BYTES) {
      visible = visible.slice(0, MAX_COMPARE_BYTES);
      truncated = true;
    }
    if (aiReadable.length > MAX_COMPARE_BYTES) {
      aiReadable = aiReadable.slice(0, MAX_COMPARE_BYTES);
      truncated = true;
    }

    const blocks = typeof SX.scanPage === 'function' ? SX.scanPage(document.body, null) : [];
    const hiddenBlocks = blocks.map((b) => ({
      text: b.text,
      reason: b.reason,
      location: b.location
    }));

    return { visible, aiReadable, hiddenBlocks, truncated, commentsCount };
  }

  function buildSafeCopy() {
    const cmp = buildCompare();
    let text = cmp.aiReadable;
    let removedBlocks = 0;

    for (const b of cmp.hiddenBlocks) {
      if (b.text && text.includes(b.text)) {
        text = text.split(b.text).join('');
      }
      removedBlocks++;
    }

    // Strip HTML comments
    text = text.replace(/<!--[\s\S]*?-->/g, '');

    const uni = typeof SX.scanUnicode === 'function' ? SX.scanUnicode(text) : { count: 0, stripped: text };
    const cleanText = (uni.stripped || text).replace(/\n{3,}/g, '\n\n').trim();

    return {
      cleanText,
      removed: {
        hiddenBlocks: removedBlocks,
        invisibleChars: uni.count || 0,
        comments: cmp.commentsCount || 0
      }
    };
  }

  // 5) Message handlers (top frame only)
  if (window === window.top) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || !msg.type) return false;

      if (msg.type === 'GET_COMPARE') {
        sendResponse(buildCompare());
        return false;
      }

      if (msg.type === 'SAFE_COPY') {
        sendResponse(buildSafeCopy());
        return false;
      }

      if (msg.type === 'HIGHLIGHT') {
        highlightOn = Boolean(msg.on);
        const blocks = typeof SX.scanPage === 'function' ? SX.scanPage(document.body, null) : [];
        if (highlightOn && typeof SX.showHighlightLabels === 'function') {
          SX.showHighlightLabels(blocks);
        } else if (!highlightOn && typeof SX.clearHighlights === 'function') {
          SX.clearHighlights();
        }
        sendResponse({ ok: true, count: highlightOn ? blocks.length : 0 });
        return false;
      }

      return false;
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
