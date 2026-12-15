// Isolated-world coordinator for SentinelX
(function () {
  'use strict';

  const BRIDGE_SOURCE = 'sentinelx-injected';
  const INVISIBLE_RE = /[\u200B\u200C\u200D\u2060\uFEFF\u{E0000}-\u{E007F}]/gu;

  function sendEvent(event) {
    if (!event) return;
    try {
      chrome.runtime.sendMessage({ type: 'ADD_EVENT', event }, () => {
        // Ignore runtime.lastError if service worker is waking up or context closed
        void chrome.runtime.lastError;
      });
    } catch {
      // Extension context may be invalidated on reload
    }
  }

  // 1) Initialize guards
  if (window.SentinelXFormGuard) {
    window.SentinelXFormGuard.init(sendEvent);
  }
  if (window.SentinelXNetGuard) {
    window.SentinelXNetGuard.init(sendEvent);
  }
  if (window.SentinelXPasteGuard) {
    window.SentinelXPasteGuard.init(sendEvent);
  }

  // 2) Listen for page-world bridge messages (source: 'sentinelx-injected')
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.source !== BRIDGE_SOURCE) {
      return;
    }
    const payload = e.data.payload;
    if (!payload) return;

    if (payload.kind === 'form_submit') {
      if (window.SentinelXFormGuard) {
        window.SentinelXFormGuard.handleInjectedFormSubmit(payload);
      }
    } else if (window.SentinelXNetGuard) {
      window.SentinelXNetGuard.handleSignal(payload);
    }
  });

  // 3) Run hidden text & Unicode scans on DOMContentLoaded and load, plus MutationObserver
  function runScan() {
    if (window.SentinelXHiddenText) {
      window.SentinelXHiddenText.scanPage(sendEvent);
      window.SentinelXHiddenText.startObserver(sendEvent);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runScan, { once: true });
  } else {
    runScan();
  }
  window.addEventListener('load', runScan, { once: true });

  // 4) Build Compare & Safe Copy data
  function collectAiReadable() {
    const parts = [];
    const root = document.body || document.documentElement;
    if (!root) return '';

    parts.push((root.textContent || '').replace(/\s+/g, ' ').trim());

    // Include alt, aria-label, and title attributes
    const attrNodes = root.querySelectorAll('[alt], [aria-label], [title]');
    attrNodes.forEach((el) => {
      ['alt', 'aria-label', 'title'].forEach((attr) => {
        const v = el.getAttribute(attr);
        if (v && v.trim()) parts.push(`[${attr}: ${v.trim()}]`);
      });
    });

    // Include HTML comments
    const commentWalker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    let c;
    while ((c = commentWalker.nextNode())) {
      const val = (c.nodeValue || '').trim();
      if (val) parts.push(`<!-- ${val} -->`);
    }

    return parts.join('\n').trim();
  }

  function getHiddenBlocks() {
    if (!window.SentinelXHiddenText) return [];
    return window.SentinelXHiddenText.scanPage(null) || [];
  }

  function buildCompare() {
    const visible = document.body ? (document.body.innerText || '').trim() : '';
    const aiReadable = collectAiReadable();
    const blocks = getHiddenBlocks().map((b) => ({
      text: b.text,
      reason: b.reason,
      location: b.location
    }));
    return { visible, aiReadable, hiddenBlocks: blocks };
  }

  function buildSafeCopy() {
    const blocks = getHiddenBlocks();
    let text = document.body ? document.body.innerText || '' : '';

    // Remove any hidden block text that leaked into innerText
    let removedHidden = 0;
    blocks.forEach((b) => {
      if (b.text && text.includes(b.text)) {
        text = text.split(b.text).join('');
        removedHidden++;
      } else {
        removedHidden++;
      }
    });

    const matches = text.match(INVISIBLE_RE);
    const removedInvisible = matches ? matches.length : 0;
    const cleanText = text.replace(INVISIBLE_RE, '').replace(/\n{3,}/g, '\n\n').trim();

    return {
      cleanText,
      removedCounts: {
        hiddenBlocks: removedHidden,
        invisibleChars: removedInvisible
      }
    };
  }

  // 5) Answer commands relayed from background/popup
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
      if (window.SentinelXOverlays) {
        if (msg.on) {
          window.SentinelXOverlays.showHighlightLabels(getHiddenBlocks());
        } else {
          window.SentinelXOverlays.clearHighlights();
        }
      }
      sendResponse({ ok: true, on: Boolean(msg.on) });
      return false;
    }

    return false;
  });
})();
