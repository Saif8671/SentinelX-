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
    if (/\bgsk_[A-Za-z0-9]{20,}\b/.test(text)) {
      return { found: true, hit: true, kind: 'Groq API key (gsk_)', risk: 'high' };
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
    if (/(?:api[_-]?key|secret|token)\s*[:=]\s*['"]?[A-Za-z0-9_-]{16,}/i.test(text)) {
      return { found: true, hit: true, kind: 'key or token assignment', risk: 'medium' };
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
      let inserted = false;
      try {
        const sel = global.getSelection ? global.getSelection() : null;
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const node = document.createTextNode(text);
          range.insertNode(node);
          range.setStartAfter(node);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
          target.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }));
          inserted = true;
        }
      } catch {
        inserted = false;
      }
      if (!inserted && typeof document.execCommand === 'function') {
        document.execCommand('insertText', false, text);
      }
    }
  }

  function isMonitoredHost(hostname) {
    const h = (hostname || '').toLowerCase();
    if (typeof SX.isAiHost === 'function') return SX.isAiHost(h);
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

  const SENSITIVE_FILE_RE = /(?:^\.env(?:\.|$)|\.pem$|\.key$|\.p12$|\.pfx$|id_rsa|credentials\.json|secrets?\.(?:json|ya?ml|txt)$|\.(?:sql|csv)$)/i;
  const TEXT_EXT_RE = /\.(?:txt|md|json|ya?ml|env|csv|sql|js|ts|py|go|java|rb|php|xml|ini|conf|log)$/i;
  const MAX_FILE_SCAN_BYTES = 262144; // 256 KB

  async function inspectFiles(fileList, sourceKind) {
    if (!pasteGuardEnabled || !isMonitoredHost(global.location.hostname)) return;
    if (!fileList || !fileList.length) return;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (!file || !file.name) continue;
      const name = String(file.name);

      if (SENSITIVE_FILE_RE.test(name)) {
        if (emitEvent) {
          emitEvent(SX.makeEvent({
            type: 'paste_secret',
            risk: 'high',
            title: `Sensitive file ${sourceKind} blocked/flagged`,
            reason: `File "${name}" matches sensitive file pattern on ${global.location.hostname}`,
            evidence: `Filename: ${name} (${file.size || 0} bytes)`,
            location: global.location.hostname
          }));
        }
        continue;
      }

      if (file.size <= MAX_FILE_SCAN_BYTES && (TEXT_EXT_RE.test(name) || (file.type && file.type.startsWith('text/')))) {
        try {
          const content = await file.text();
          const res = checkPaste(content);
          const sem = typeof SX.classifySemantic === 'function' ? SX.classifySemantic(content) : null;
          if (res.found || (sem && sem.dlpRisk)) {
            const kind = res.found ? res.kind : sem.dlpCategory;
            const risk = res.found ? (res.risk || 'high') : sem.dlpRisk;
            if (emitEvent) {
              emitEvent(SX.makeEvent({
                type: 'paste_secret',
                risk,
                title: `Sensitive content in file ${sourceKind} (${kind})`,
                reason: `File "${name}" contained ${kind} on ${global.location.hostname}`,
                evidence: `File: ${name}; detected ${kind} (content redacted)`,
                location: global.location.hostname
              }));
            }
          }
        } catch {
          // Ignore unreadable file
        }
      }
    }
  }

  function handleFileChange(e) {
    const t = e && e.target;
    if (t && t.tagName === 'INPUT' && t.type === 'file' && t.files) {
      void inspectFiles(t.files, 'upload');
    }
  }

  function handleDrop(e) {
    if (e && e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      void inspectFiles(e.dataTransfer.files, 'drop');
    }
  }

  function init(onEvent) {
    emitEvent = onEvent;
    loadPasteSetting();
    if (isMonitoredHost(global.location.hostname)) {
      document.addEventListener('paste', handlePaste, true);
      document.addEventListener('change', handleFileChange, true);
      document.addEventListener('drop', handleDrop, true);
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
