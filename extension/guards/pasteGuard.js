// Sensitive secret/PII paste guard for AI chat sites
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});

  const AI_HOSTS = [
    'chatgpt.com',
    'claude.ai',
    'gemini.google.com',
    'copilot.microsoft.com',
    'perplexity.ai'
  ];

  let emitEvent = null;
  let pasteGuardEnabled = true;

  function luhnCheck(numStr) {
    const digits = numStr.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) return false;
    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = parseInt(digits[i], 10);
      if (shouldDouble) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      sum += d;
      shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
  }

  function hasLuhnCard(text) {
    const candidates = text.match(/\b(?:\d[ -]*?){13,19}\b/g);
    if (!candidates) return false;
    return candidates.some((c) => luhnCheck(c));
  }

  /**
   * Detect sensitive secrets or PII in pasted text.
   * Privacy: returns ONLY { found, hit, kind, risk }, never the matched value.
   */
  function checkPaste(text) {
    if (!text || typeof text !== 'string') {
      return { found: false, hit: false, kind: null, risk: null };
    }

    if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(text)) {
      return { found: true, hit: true, kind: 'private key block', risk: 'high' };
    }
    if (/\bsk-[A-Za-z0-9_-]{16,}\b/.test(text)) {
      return { found: true, hit: true, kind: 'OpenAI API key (sk-)', risk: 'high' };
    }
    if (/\bAKIA[0-9A-Z]{16}\b/.test(text)) {
      return { found: true, hit: true, kind: 'AWS access key (AKIA)', risk: 'high' };
    }
    if (/\bghp_[A-Za-z0-9]{20,}\b/.test(text)) {
      return { found: true, hit: true, kind: 'GitHub token (ghp_)', risk: 'high' };
    }
    if (/\bAIza[0-9A-Za-z_-]{20,}\b/.test(text)) {
      return { found: true, hit: true, kind: 'Google API key (AIza)', risk: 'high' };
    }
    if (/\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/i.test(text)) {
      return { found: true, hit: true, kind: 'Bearer token', risk: 'high' };
    }
    if (/\bpassword\s*=\s*\S+/i.test(text)) {
      return { found: true, hit: true, kind: 'password assignment', risk: 'high' };
    }
    if (hasLuhnCard(text)) {
      return { found: true, hit: true, kind: 'payment card number', risk: 'high' };
    }
    if (/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.test(text)) {
      return { found: true, hit: true, kind: 'email address', risk: 'medium' };
    }
    if (/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/.test(text)) {
      return { found: true, hit: true, kind: 'phone number', risk: 'medium' };
    }

    return { found: false, hit: false, kind: null, risk: null };
  }

  function insertTextAtTarget(target, text) {
    if (!target) return;
    if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') {
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? target.value.length;
      target.value = target.value.slice(0, start) + text + target.value.slice(end);
      target.selectionStart = target.selectionEnd = start + text.length;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (target.isContentEditable) {
      document.execCommand('insertText', false, text);
    }
  }

  function isMonitoredHost(hostname) {
    const h = (hostname || '').toLowerCase();
    return AI_HOSTS.includes(h);
  }

  function handlePaste(e) {
    if (!pasteGuardEnabled || !isMonitoredHost(global.location.hostname)) return;
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    const res = checkPaste(text);
    if (!res.found) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    const target = e.target;
    if (emitEvent) {
      emitEvent(
        SX.makeEvent({
          type: 'paste_secret',
          risk: res.risk || 'high',
          title: `Sensitive paste detected (${res.kind})`,
          reason: `Clipboard paste matched ${res.kind} on ${global.location.hostname}`,
          evidence: `Detected type: ${res.kind} (value redacted)`,
          location: global.location.hostname
        })
      );
    }

    const showFn =
      (typeof SX.showPasteWarning === 'function' && SX.showPasteWarning) ||
      (global.SentinelXOverlays && typeof global.SentinelXOverlays.showPasteWarning === 'function' && global.SentinelXOverlays.showPasteWarning);

    if (showFn) {
      showFn({
        kind: res.kind,
        onMask: () => insertTextAtTarget(target, `[REDACTED ${res.kind}]`),
        onPasteAnyway: () => insertTextAtTarget(target, text)
      });
    }
  }

  function loadPasteSetting() {
    try {
      if (global.chrome && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get('settings', (data) => {
          void chrome.runtime.lastError;
          if (data && data.settings && typeof data.settings.pasteGuard === 'boolean') {
            pasteGuardEnabled = data.settings.pasteGuard;
          }
        });
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === 'local' && changes.settings && changes.settings.newValue) {
            if (typeof changes.settings.newValue.pasteGuard === 'boolean') {
              pasteGuardEnabled = changes.settings.newValue.pasteGuard;
            }
          }
        });
      }
    } catch {
      // Ignore
    }
  }

  function init(onEvent) {
    emitEvent = onEvent;
    loadPasteSetting();
    if (isMonitoredHost(global.location.hostname)) {
      document.addEventListener('paste', handlePaste, true);
    }
  }

  SX.checkPaste = checkPaste;
  SX.initPasteGuard = init;

  global.SentinelXPasteGuard = {
    init,
    checkPaste,
    luhnCheck
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
