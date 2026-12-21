// Page-world (MAIN) network & form submit bridge for SentinelX
// Hooks fetch, XMLHttpRequest, navigator.sendBeacon, WebSocket, EventSource, and HTMLFormElement.submit/requestSubmit.
// Note: Service-worker chrome.webRequest provides unspoofable backup telemetry for all HTTP/WS requests.
(function () {
  'use strict';

  if (window.__sentinelxHooked) return;
  window.__sentinelxHooked = true;

  const SOURCE = 'sentinelx-injected';
  const MAX_INSPECT_LEN = 102400; // 100 KB cap
  const SENSITIVE_KEY_RE = /pass(word)?|token|secret|card|cvv|ssn|auth|session/i;
  let bridgePort = null;
  const pendingSignals = [];

  window.addEventListener('__sx_ready', () => {
    try {
      const ch = new MessageChannel();
      bridgePort = ch.port1;
      window.postMessage({ source: '__sx_port' }, '*', [ch.port2]);
      while (pendingSignals.length > 0) {
        bridgePort.postMessage({ source: SOURCE, payload: pendingSignals.shift() });
      }
    } catch {
      // Ignore if MessageChannel unavailable
    }
  }, { once: true });

  function signal(payload) {
    try {
      if (bridgePort) {
        bridgePort.postMessage({ source: SOURCE, payload });
      } else if (pendingSignals.length < 50) {
        pendingSignals.push(payload);
      }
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
      const sessionCookieName = /sess|sid|token|auth|jwt|csrf|login|secret|pass/i;
      const hostname = location.hostname;
      const pairs = raw.split(';');
      for (let i = 0; i < pairs.length; i++) {
        const eq = pairs[i].indexOf('=');
        const name = (eq !== -1 ? pairs[i].slice(0, eq) : pairs[i]).trim();
        const val = (eq !== -1 ? pairs[i].slice(eq + 1) : pairs[i]).trim();
        if (sessionCookieName.test(name) && val.length >= 8 && !hostname.includes(val.replace(/^\./, ''))) tokens.push(val);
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

  function urlMatchesSensitive(rawUrl, cookieTokens) {
    try {
      const u = new URL(String(rawUrl || ''), window.location.href);
      const query = (u.search || '').slice(0, MAX_INSPECT_LEN);
      for (let i = 0; i < cookieTokens.length; i++) {
        if (query.includes(cookieTokens[i])) return true;
      }
      for (const key of u.searchParams.keys()) {
        if (SENSITIVE_KEY_RE.test(key)) return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Returns boolean only. Never logs, stores, or posts body contents.
   */
  function looksSensitive(body, rawUrl) {
    try {
      const cookieTokens = getCookieTokens();
      if (rawUrl && urlMatchesSensitive(rawUrl, cookieTokens)) {
        return true;
      }
      if (!body) return false;
      if (
        (typeof Blob !== 'undefined' && body instanceof Blob) ||
        (typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer) ||
        (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(body))
      ) {
        // Binary payloads (Blob/ArrayBuffer) cannot be safely regex-scanned synchronously without copying;
        // flag non-empty binary exfil if paired with sensitive URL or large binary upload (>4KB)
        const size = typeof body.size === 'number' ? body.size : (body.byteLength || 0);
        return size > 4096;
      }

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
        // Do not clone or consume Request body; inspect init.body and URL query string
        const absUrl = toAbsUrl(rawUrl);
        const sensitive = looksSensitive(init && init.body, absUrl);
        signal({
          kind: 'request',
          api: 'fetch',
          url: absUrl,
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
          sensitive: looksSensitive(body, meta.url)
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
        const absUrl = toAbsUrl(url);
        signal({
          kind: 'request',
          api: 'beacon',
          url: absUrl,
          method: 'POST',
          sensitive: looksSensitive(data, absUrl)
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

  // 5) WebSocket
  if (typeof window.WebSocket === 'function') {
    const OrigWS = window.WebSocket;
    const WrappedWS = function WebSocket(url, protocols) {
      try {
        const absUrl = toAbsUrl(url);
        signal({
          kind: 'request',
          api: 'websocket',
          url: absUrl,
          method: 'GET',
          sensitive: looksSensitive(null, absUrl)
        });
      } catch {
        // Ignore
      }
      return protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
    };
    WrappedWS.prototype = OrigWS.prototype;
    WrappedWS.CONNECTING = OrigWS.CONNECTING;
    WrappedWS.OPEN = OrigWS.OPEN;
    WrappedWS.CLOSING = OrigWS.CLOSING;
    WrappedWS.CLOSED = OrigWS.CLOSED;
    window.WebSocket = preserveName(WrappedWS, 'WebSocket');
  }

  // 6) EventSource
  if (typeof window.EventSource === 'function') {
    const OrigES = window.EventSource;
    const WrappedES = function EventSource(url, init) {
      try {
        const absUrl = toAbsUrl(url);
        signal({
          kind: 'request',
          api: 'eventsource',
          url: absUrl,
          method: 'GET',
          sensitive: looksSensitive(null, absUrl)
        });
      } catch {
        // Ignore
      }
      return init !== undefined ? new OrigES(url, init) : new OrigES(url);
    };
    WrappedES.prototype = OrigES.prototype;
    window.EventSource = preserveName(WrappedES, 'EventSource');
  }

  // 7) SPA navigation (MAIN world history.pushState & history.replaceState)
  if (window === window.top && typeof history !== 'undefined') {
    function emitSpaNavigate() {
      try {
        signal({
          kind: 'spa_navigate',
          url: window.location.origin + window.location.pathname + window.location.search
        });
      } catch {
        // Ignore
      }
    }
    if (typeof history.pushState === 'function') {
      const origPush = history.pushState;
      history.pushState = preserveName(function pushState() {
        const ret = origPush.apply(this, arguments);
        emitSpaNavigate();
        return ret;
      }, 'pushState');
    }
    if (typeof history.replaceState === 'function') {
      const origReplace = history.replaceState;
      history.replaceState = preserveName(function replaceState() {
        const ret = origReplace.apply(this, arguments);
        emitSpaNavigate();
        return ret;
      }, 'replaceState');
    }
  }
})();
