// Page-world (MAIN) network & form submit bridge for SentinelX
// Hooks fetch, XMLHttpRequest, navigator.sendBeacon, WebSocket, EventSource, and HTMLFormElement.submit/requestSubmit.
// Note: Service-worker chrome.webRequest provides unspoofable backup telemetry for all HTTP/WS requests.
(function () {
  'use strict';

  if (window.__sentinelxHooked) return;
  window.__sentinelxHooked = true;

  const SOURCE = 'sentinelx-injected';
  const MAX_INSPECT_LEN = 102400; // 100 KB cap
  const SENSITIVE_KEY_RE = /^(?:(?:user_?)?pass(?:word|wd)?|secret|cvv|cvc|ssn|credit_?card|card_?num(?:ber)?|api_?key|access_?token|auth_?token|authtoken|refresh_?token|id_?token|bearer_?token|authorization|token|session(?:_?id)?|sid|csrf(?:_?token)?|cookie)$/i;
  let bridgePort = null;
  const pendingSignals = [];

  window.addEventListener('__sx_ready', () => {
    try {
      const ch = new MessageChannel();
      bridgePort = ch.port1;
      const targetOrigin = window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : window.location.href;
      window.postMessage({ source: '__sx_port' }, targetOrigin, [ch.port2]);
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

  function getPageSecrets() {
    const cookies = [];
    const passwords = [];
    try {
      const raw = typeof document.cookie === 'string' ? document.cookie : '';
      if (raw) {
        const sessionCookieName = /sess|sid|token|auth|jwt|csrf|login|secret|pass/i;
        const hostname = location.hostname;
        const pairs = raw.split(';');
        for (let i = 0; i < pairs.length; i++) {
          const eq = pairs[i].indexOf('=');
          const name = (eq !== -1 ? pairs[i].slice(0, eq) : pairs[i]).trim();
          const val = (eq !== -1 ? pairs[i].slice(eq + 1) : pairs[i]).trim();
          if (sessionCookieName.test(name) && val.length >= 6 && !hostname.includes(val.replace(/^\./, ''))) {
            cookies.push({ name, val });
          }
        }
      }
    } catch {
      // Ignore cookie read errors
    }
    try {
      if (typeof document !== 'undefined' && document.querySelectorAll) {
        const inputs = document.querySelectorAll('input[type="password"]');
        for (let i = 0; i < inputs.length; i++) {
          const v = inputs[i] && typeof inputs[i].value === 'string' ? inputs[i].value : '';
          if (v.length >= 4) passwords.push(v);
        }
      }
    } catch {
      // Ignore DOM read errors
    }
    return { cookies, passwords };
  }

  function valueMatchesSecret(val, secrets) {
    if (typeof val !== 'string' || !val) return null;
    for (let i = 0; i < secrets.cookies.length; i++) {
      if (val.includes(secrets.cookies[i].val)) return `cookie:${secrets.cookies[i].name}`;
    }
    for (let i = 0; i < secrets.passwords.length; i++) {
      if (val.includes(secrets.passwords[i])) return 'password_input';
    }
    return null;
  }

  function inspectObjectKeys(obj, keyInds, corrInds, secrets, depth, state) {
    if (!obj || typeof obj !== 'object' || depth > 4 || state.keys > 200) return;
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length && i < 25; i++) {
        inspectObjectKeys(obj[i], keyInds, corrInds, secrets, depth + 1, state);
      }
      return;
    }
    for (const key of Object.keys(obj)) {
      if (++state.keys > 200) break;
      const isSensKey = SENSITIVE_KEY_RE.test(key);
      if (isSensKey) keyInds.add(`key:${key.slice(0, 40)}`);
      const val = obj[key];
      if (typeof val === 'string') {
        const secHit = valueMatchesSecret(val, secrets);
        if (isSensKey && secHit) {
          corrInds.add(`key:${key.slice(0, 40)}+${secHit}`);
        }
      } else if (val && typeof val === 'object') {
        inspectObjectKeys(val, keyInds, corrInds, secrets, depth + 1, state);
      }
    }
  }

  function urlMatchesSensitive(rawUrl, secrets, keyInds, corrInds) {
    try {
      const u = new URL(String(rawUrl || ''), window.location.href);
      for (const [key, val] of u.searchParams.entries()) {
        const isSensKey = SENSITIVE_KEY_RE.test(key);
        if (isSensKey) {
          keyInds.add(`query:${key.slice(0, 40)}`);
          const secHit = valueMatchesSecret(val, secrets);
          if (secHit) corrInds.add(`query:${key.slice(0, 40)}+${secHit}`);
        }
      }
    } catch {
      // Ignore malformed URL
    }
  }

  function inspectHeaders(headers, secrets, keyInds, corrInds) {
    if (!headers) return;
    try {
      const entries = typeof Headers !== 'undefined' && headers instanceof Headers
        ? Array.from(headers.entries())
        : Array.isArray(headers)
          ? headers
          : typeof headers === 'object'
            ? Object.entries(headers)
            : [];
      for (const [k, v] of entries) {
        const key = String(k || '');
        if (SENSITIVE_KEY_RE.test(key)) {
          keyInds.add(`header:${key.slice(0, 40)}`);
          const secHit = valueMatchesSecret(String(v || ''), secrets);
          if (secHit) corrInds.add(`header:${key.slice(0, 40)}+${secHit}`);
        }
      }
    } catch {
      // Ignore header inspection errors
    }
  }

  /**
   * Returns { sensitive, keyOnly, indicators } with key names only (values redacted).
   * HIGH (`sensitive: true`) requires corroboration: a sensitive key name AND an outgoing value
   * matching a page secret (password input value or session/auth cookie value).
   */
  function looksSensitive(body, rawUrl, headers) {
    const keyInds = new Set();
    const corrInds = new Set();
    try {
      const secrets = getPageSecrets();
      if (rawUrl) urlMatchesSensitive(rawUrl, secrets, keyInds, corrInds);
      if (headers) inspectHeaders(headers, secrets, keyInds, corrInds);

      if (body) {
        if (typeof FormData !== 'undefined' && body instanceof FormData) {
          for (const [key, val] of body.entries()) {
            const k = String(key);
            const isSensKey = SENSITIVE_KEY_RE.test(k);
            if (isSensKey) keyInds.add(`form:${k.slice(0, 40)}`);
            if (typeof val === 'string') {
              const secHit = valueMatchesSecret(val, secrets);
              if (isSensKey && secHit) corrInds.add(`form:${k.slice(0, 40)}+${secHit}`);
            }
          }
        } else if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
          for (const [key, val] of body.entries()) {
            const isSensKey = SENSITIVE_KEY_RE.test(key);
            if (isSensKey) {
              keyInds.add(`param:${key.slice(0, 40)}`);
              const secHit = valueMatchesSecret(val, secrets);
              if (secHit) corrInds.add(`param:${key.slice(0, 40)}+${secHit}`);
            }
          }
        } else if (typeof body === 'string') {
          const capped = body.slice(0, MAX_INSPECT_LEN);
          const trimmed = capped.trim();
          if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
              inspectObjectKeys(JSON.parse(trimmed), keyInds, corrInds, secrets, 0, { keys: 0 });
            } catch {
              // Not valid JSON
            }
          } else if (trimmed.includes('=')) {
            try {
              const params = new URLSearchParams(trimmed);
              for (const [key, val] of params.entries()) {
                const isSensKey = SENSITIVE_KEY_RE.test(key) || /sess|sid|token|auth|jwt|csrf|login|secret|pass/i.test(key);
                if (isSensKey) {
                  keyInds.add(`param:${key.slice(0, 40)}`);
                  const secHit = valueMatchesSecret(val, secrets);
                  if (secHit) corrInds.add(`param:${key.slice(0, 40)}+${secHit}`);
                }
              }
            } catch {
              // Ignore
            }
          }
        } else if (typeof body === 'object' && !(typeof Blob !== 'undefined' && body instanceof Blob) && !(typeof ArrayBuffer !== 'undefined' && (body instanceof ArrayBuffer || (ArrayBuffer.isView && ArrayBuffer.isView(body))))) {
          inspectObjectKeys(body, keyInds, corrInds, secrets, 0, { keys: 0 });
        }
      }
    } catch {
      // Fail safe
    }
    const corrList = Array.from(corrInds).slice(0, 8);
    const keyList = Array.from(keyInds).slice(0, 8);
    return {
      sensitive: corrList.length > 0,
      keyOnly: corrList.length === 0 && keyList.length > 0,
      indicators: corrList.length > 0 ? corrList : keyList
    };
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
        const sens = looksSensitive(init && init.body, absUrl, (init && init.headers) || (isReq && input.headers));
        signal({
          kind: 'request',
          api: 'fetch',
          url: absUrl,
          method,
          sensitive: sens.sensitive,
          keyOnly: sens.keyOnly,
          indicators: sens.indicators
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
        const sens = looksSensitive(body, meta.url);
        signal({
          kind: 'request',
          api: 'xhr',
          url: meta.url,
          method: meta.method,
          sensitive: sens.sensitive,
          keyOnly: sens.keyOnly,
          indicators: sens.indicators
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
        const sens = looksSensitive(data, absUrl);
        signal({
          kind: 'request',
          api: 'beacon',
          url: absUrl,
          method: 'POST',
          sensitive: sens.sensitive,
          keyOnly: sens.keyOnly,
          indicators: sens.indicators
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
        const sens = looksSensitive(null, absUrl);
        signal({
          kind: 'request',
          api: 'websocket',
          url: absUrl,
          method: 'GET',
          sensitive: sens.sensitive,
          indicators: sens.indicators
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
        const sens = looksSensitive(null, absUrl);
        signal({
          kind: 'request',
          api: 'eventsource',
          url: absUrl,
          method: 'GET',
          sensitive: sens.sensitive,
          indicators: sens.indicators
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
  // 8) HTMLImageElement.prototype.src (corroborated image exfil detection)
  if (typeof HTMLImageElement !== 'undefined') {
    const imgDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (imgDesc && typeof imgDesc.set === 'function') {
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        configurable: true,
        enumerable: imgDesc.enumerable,
        get: imgDesc.get,
        set: function src(val) {
          try {
            const absUrl = toAbsUrl(val);
            const sens = looksSensitive(null, absUrl);
            if (sens.sensitive || sens.keyOnly) {
              signal({
                kind: 'request',
                api: 'image',
                url: absUrl,
                method: 'GET',
                sensitive: sens.sensitive,
                keyOnly: sens.keyOnly,
                indicators: sens.indicators
              });
            }
          } catch {
            // Never break image loading
          }
          imgDesc.set.call(this, val);
        }
      });
    }
  }
})();
