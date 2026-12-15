// Sensitive secret/PII paste guard for AI chat sites
(function (global) {
  'use strict';

  const AI_HOSTS = new Set([
    'chatgpt.com',
    'claude.ai',
    'gemini.google.com',
    'copilot.microsoft.com'
  ]);

  let emitEvent = null;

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
   * Privacy: returns ONLY { found, kind }, never the matched value.
   */
  function checkPaste(text) {
    if (!text || typeof text !== 'string') {
      return { found: false, kind: null };
    }

    if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(text)) {
      return { found: true, kind: 'private key block' };
    }
    if (/\bsk-[A-Za-z0-9_-]{16,}\b/.test(text)) {
      return { found: true, kind: 'OpenAI API key (sk-)' };
    }
    if (/\bAKIA[0-9A-Z]{16}\b/.test(text)) {
      return { found: true, kind: 'AWS access key (AKIA)' };
    }
    if (/\bghp_[A-Za-z0-9]{20,}\b/.test(text)) {
      return { found: true, kind: 'GitHub token (ghp_)' };
    }
    if (/\bAIza[0-9A-Za-z_-]{20,}\b/.test(text)) {
      return { found: true, kind: 'Google API key (AIza)' };
    }
    if (/\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/i.test(text)) {
      return { found: true, kind: 'Bearer token' };
    }
    if (/\bpassword\s*=\s*\S+/i.test(text)) {
      return { found: true, kind: 'password assignment' };
    }
    if (hasLuhnCard(text)) {
      return { found: true, kind: 'payment card number' };
    }
    if (/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.test(text)) {
      return { found: true, kind: 'email address' };
    }
    if (/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/.test(text)) {
      return { found: true, kind: 'phone number' };
    }

    return { found: false, kind: null };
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
    return AI_HOSTS.has(h);
  }

  function handlePaste(e) {
    if (!isMonitoredHost(global.location.hostname)) return;
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    const res = checkPaste(text);
    if (!res.found) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    const target = e.target;
    if (emitEvent) {
      emitEvent(
        global.SentinelXRisk.makeEvent({
          type: 'paste_secret',
          risk: 'high',
          title: `Sensitive paste detected (${res.kind})`,
          reason: `Clipboard paste matched ${res.kind} on ${global.location.hostname}`,
          evidence: `Detected type: ${res.kind} (value redacted)`,
          location: global.location.hostname
        })
      );
    }

    if (global.SentinelXOverlays && typeof global.SentinelXOverlays.showPasteWarning === 'function') {
      global.SentinelXOverlays.showPasteWarning({
        kind: res.kind,
        onMask: () => insertTextAtTarget(target, `[REDACTED ${res.kind}]`),
        onPasteAnyway: () => insertTextAtTarget(target, text)
      });
    }
  }

  function init(onEvent) {
    emitEvent = onEvent;
    if (isMonitoredHost(global.location.hostname)) {
      document.addEventListener('paste', handlePaste, true);
    }
  }

  global.SentinelXPasteGuard = {
    init,
    checkPaste,
    luhnCheck
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
