// Page-world (MAIN) network & form submit bridge for SentinelX
(function () {
  'use strict';

  if (window.__sentinelxInjected) return;
  window.__sentinelxInjected = true;

  const SOURCE = 'sentinelx-injected';
  const SENSITIVE_FIELD_RE = /\b(password|token|secret|card|ssn)\b/i;

  /**
   * Returns only a boolean indicating whether body appears to contain
   * document.cookie or sensitive field names. Never exposes or logs the body.
   */
  function looksSensitive(body) {
    if (!body) return false;
    try {
      const cookieVal = typeof document.cookie === 'string' ? document.cookie.trim() : '';

      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        for (const key of body.keys()) {
          if (SENSITIVE_FIELD_RE.test(String(key))) return true;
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

      if (!text) return false;
      if (cookieVal && cookieVal.length >= 4 && text.includes(cookieVal)) {
        return true;
      }
      return SENSITIVE_FIELD_RE.test(text);
    } catch {
      return false;
    }
  }

  function postSignal(payload) {
    try {
      window.postMessage({ source: SOURCE, payload }, '*');
    } catch {
      // Ignore postMessage errors in restricted frames
    }
  }

  // 1) Wrap fetch
  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        const url =
          typeof input === 'string'
            ? input
            : input && typeof input.url === 'string'
            ? input.url
            : String(input || '');
        const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        const sensitive = looksSensitive(init && init.body);
        postSignal({ kind: 'fetch', url, method, sensitive });
      } catch {
        // Never break page fetch
      }
      return origFetch.apply(this, arguments);
    };
  }

  // 2) Wrap XMLHttpRequest.prototype.open and send
  if (typeof XMLHttpRequest !== 'undefined') {
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    const xhrMeta = new WeakMap();

    XMLHttpRequest.prototype.open = function (method, url) {
      try {
        xhrMeta.set(this, {
          method: String(method || 'GET').toUpperCase(),
          url: String(url || '')
        });
      } catch {
        // Ignore
      }
      return origOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function (body) {
      try {
        const meta = xhrMeta.get(this) || { method: 'GET', url: '' };
        postSignal({
          kind: 'xhr',
          url: meta.url,
          method: meta.method,
          sensitive: looksSensitive(body)
        });
      } catch {
        // Ignore
      }
      return origSend.apply(this, arguments);
    };
  }

  // 3) Wrap navigator.sendBeacon
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      try {
        postSignal({
          kind: 'beacon',
          url: String(url || ''),
          method: 'POST',
          sensitive: looksSensitive(data)
        });
      } catch {
        // Ignore
      }
      return origBeacon(url, data);
    };
  }

  // 4) Wrap HTMLFormElement.prototype.submit
  if (typeof HTMLFormElement !== 'undefined' && HTMLFormElement.prototype.submit) {
    const origSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function () {
      try {
        const action = this.getAttribute('action') || window.location.href;
        const method = (this.getAttribute('method') || 'GET').toUpperCase();
        const hasSensitiveInput = Boolean(
          this.querySelector &&
            this.querySelector(
              'input[type="password"], input[type="email"], input[name*="card" i], input[name*="ssn" i], input[name*="token" i]'
            )
        );
        postSignal({
          kind: 'form_submit',
          url: action,
          method,
          sensitive: hasSensitiveInput
        });
      } catch {
        // Ignore
      }
      return origSubmit.apply(this, arguments);
    };
  }
})();
