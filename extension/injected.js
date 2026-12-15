// Page-world (MAIN) network & form submit bridge for SentinelX
// Known limits:
// - Hooks fetch, XMLHttpRequest, navigator.sendBeacon, and HTMLFormElement.submit/requestSubmit only.
// - No WebSocket, EventSource, Image().src, window.open, link[rel=prefetch], or Web Worker hooks.
// - Runs in all_frames, but content.js relays top-frame signals only unless all_frames is enabled on isolated scripts.
(function () {
  'use strict';

  if (window.__sentinelxHooked) return;
  window.__sentinelxHooked = true;

  const SOURCE = 'sentinelx-injected';
  const MAX_INSPECT_LEN = 102400; // 100 KB cap
  const SENSITIVE_KEY_RE = /pass(word)?|token|secret|card|cvv|ssn|auth|session/i;

  function signal(payload) {
    try {
      window.postMessage({ source: SOURCE, payload }, '*');
    } catch {
      // Ignore postMessage errors in restricted frames
    }
  }

  function preserveName(fn, name) {
    try {
      Object.defineProperty(fn, 'name', { value: name, configurable: true });
    } catch {
      // Ignore if non-configurable
    }
    return fn;
  }

  function getCookieTokens() {
    try {
      const raw = typeof document.cookie === 'string' ? document.cookie : '';
      if (!raw) return [];
      const tokens = [];
      const pairs = raw.split(';');
      for (let i = 0; i < pairs.length; i++) {
        const eq = pairs[i].indexOf('=');
        const val = (eq !== -1 ? pairs[i].slice(eq + 1) : pairs[i]).trim();
        if (val.length >= 8) tokens.push(val);
      }
      return tokens;
    } catch {
      return [];
    }
  }

  function textMatchesSensitive(text, cookieTokens) {
    if (!text) return false;
    const capped = text.length > MAX_INSPECT_LEN ? text.slice(0, MAX_INSPECT_LEN) : text;
    for (let i = 0; i < cookieTokens.length; i++) {
      if (capped.includes(cookieTokens[i])) return true;
    }
    return SENSITIVE_KEY_RE.test(capped);
  }

  /**
   * Returns boolean only. Never logs, stores, or posts body contents.
   */
  function looksSensitive(body) {
    if (!body) return false;
    try {
      if (
        (typeof Blob !== 'undefined' && body instanceof Blob) ||
        (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) ||
        (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(body))
      ) {
        return false;
      }

      const cookieTokens = getCookieTokens();

      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        for (const [key, val] of body.entries()) {
          if (SENSITIVE_KEY_RE.test(String(key))) return true;
          if (typeof val === 'string' && cookieTokens.length) {
            for (let i = 0; i < cookieTokens.length; i++) {
              if (val.includes(cookieTokens[i])) return true;
            }
          }
        }
        return false;
      }

      let text = '';
      if (typeof body === 'string') {
        text = body;
      } else if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
        text = body.toString();
      } else if (typeof body === 'object') {
        text = JSON.stringify(body);
      }

      return textMatchesSensitive(text, cookieTokens);
    } catch {
      return false;
    }
  }

  function toAbsUrl(raw) {
    try {
      return new URL(String(raw || ''), window.location.href).href;
    } catch {
      return String(raw || '');
    }
  }

  // 1) window.fetch
  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch;
    const wrappedFetch = preserveName(function fetch(input, init) {
      try {
        const isReq = typeof Request !== 'undefined' && input instanceof Request;
        const rawUrl = isReq ? input.url : input instanceof URL ? input.href : String(input || '');
        const method = ((init && init.method) || (isReq && input.method) || 'GET').toUpperCase();
        // Do not clone or consume Request body; inspect init.body only
        const sensitive = looksSensitive(init && init.body);
        signal({
          kind: 'request',
          api: 'fetch',
          url: toAbsUrl(rawUrl),
          method,
          sensitive
        });
      } catch {
        // Never break page fetch
      }
      return origFetch.apply(this, arguments);
    }, 'fetch');
    window.fetch = wrappedFetch;
  }

  // 2) XMLHttpRequest.prototype.open & send
  if (typeof XMLHttpRequest !== 'undefined') {
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    const xhrMeta = new WeakMap();

    XMLHttpRequest.prototype.open = preserveName(function open(method, url) {
      try {
        xhrMeta.set(this, {
          method: String(method || 'GET').toUpperCase(),
          url: toAbsUrl(url)
        });
      } catch {
        // Ignore
      }
      return origOpen.apply(this, arguments);
    }, 'open');

    XMLHttpRequest.prototype.send = preserveName(function send(body) {
      try {
        const meta = xhrMeta.get(this) || { method: 'GET', url: window.location.href };
        signal({
          kind: 'request',
          api: 'xhr',
          url: meta.url,
          method: meta.method,
          sensitive: looksSensitive(body)
        });
      } catch {
        // Ignore
      }
      return origSend.apply(this, arguments);
    }, 'send');
  }

  // 3) navigator.sendBeacon
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const origBeacon = navigator.sendBeacon;
    navigator.sendBeacon = preserveName(function sendBeacon(url, data) {
      try {
        signal({
          kind: 'request',
          api: 'beacon',
          url: toAbsUrl(url),
          method: 'POST',
          sensitive: looksSensitive(data)
        });
      } catch {
        // Ignore
      }
      return origBeacon.apply(this, arguments);
    }, 'sendBeacon');
  }

  // 4) HTMLFormElement.prototype.submit & requestSubmit
  if (typeof HTMLFormElement !== 'undefined') {
    function emitFormSignal(form, api) {
      try {
        const rawAction = (form && form.getAttribute && form.getAttribute('action')) || (form && form.action) || window.location.href;
        const method = ((form && form.method) || 'GET').toUpperCase();
        const sensitive = Boolean(
          form &&
            form.querySelector &&
            form.querySelector(
              'input[type="password"], input[type="email"], input[name*="card" i], input[name*="cvv" i], input[name*="ssn" i], input[name*="token" i]'
            )
        );
        signal({
          kind: 'form_submit',
          api,
          action: toAbsUrl(rawAction),
          method,
          sensitive
        });
      } catch {
        // Ignore
      }
    }

    if (HTMLFormElement.prototype.submit) {
      const origSubmit = HTMLFormElement.prototype.submit;
      HTMLFormElement.prototype.submit = preserveName(function submit() {
        emitFormSignal(this, 'submit');
        return origSubmit.apply(this, arguments);
      }, 'submit');
    }

    if (HTMLFormElement.prototype.requestSubmit) {
      const origReqSubmit = HTMLFormElement.prototype.requestSubmit;
      HTMLFormElement.prototype.requestSubmit = preserveName(function requestSubmit() {
        emitFormSignal(this, 'requestSubmit');
        return origReqSubmit.apply(this, arguments);
      }, 'requestSubmit');
    }
  }
})();
