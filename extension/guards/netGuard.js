// Network request allowlist and unknown-domain guard for SentinelX
// Never block outbound requests; observe and warn only.
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});
  const INITIAL_WINDOW_MS = 2000;

  // Built-in CDN / analytics / font domains (plain array)
  const BUILTIN_CDN_ALLOWLIST = [
    'googleapis.com',
    'gstatic.com',
    'cloudflare.com',
    'jsdelivr.net',
    'unpkg.com',
    'cdnjs.cloudflare.com',
    'googletagmanager.com',
    'google-analytics.com',
    'doubleclick.net',
    'fontawesome.com',
    'typekit.net'
  ];

  // Analytics, consent, CAPTCHA & docs-widget domains where non-sensitive requests are informational only (no badge)
  const TELEMETRY_INFO_DOMAINS = [
    'privacy-mgmt.com',
    'onetrust.com',
    'cookielaw.org',
    'cookiebot.com',
    'optimizely.com',
    'hotjar.io',
    'hotjar.com',
    'cloudflareinsights.com',
    'piano.io',
    'piwik.pro',
    'hubapi.com',
    'g2.com',
    'segment.io',
    'segment.com',
    'mixpanel.com',
    'amplitude.com',
    'plausible.io',
    'hcaptcha.com',
    'recaptcha.net',
    'kapa.ai',
    'google.com',
    'googlesyndication.com'
  ];

  const sessionAllowlist = new Set(BUILTIN_CDN_ALLOWLIST);
  let userAllowlist = new Set();
  const learnedAllowlist = new Set();
  const reportedRiskByDomain = new Map(); // regDomain -> 'medium' | 'high'
  let emitEvent = null;

  function isPrivateHost(hostname) {
    const host = hostname.toLowerCase();
    if (host === 'localhost' || host === '[::1]') return true;

    const octets = host.split('.');
    if (octets.length !== 4 || !octets.every((octet) => /^\d+$/.test(octet) && Number(octet) <= 255)) {
      return false;
    }

    const [first, second] = octets.map(Number);
    return first === 10 ||
      (first === 192 && second === 168) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 169 && second === 254) ||
      first === 127;
  }

  function domainKey(urlObj) {
    if (!urlObj) return '';
    const host = urlObj.hostname.toLowerCase();
    // Treat localhost / 127.0.0.1 / private hosts with port as distinct unless page is on that same host:port
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
      return urlObj.host.toLowerCase();
    }
    return SX.registrableDomain ? SX.registrableDomain(host) : host;
  }

  function parseUrl(rawUrl) {
    try {
      const u = new URL(rawUrl, global.location.href);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return {
        reg: domainKey(u),
        host: u.host.toLowerCase()
      };
    } catch {
      return null;
    }
  }

  function loadUserAllowlist() {
    try {
      if (global.chrome && chrome.storage && chrome.storage.sync) {
        chrome.storage.sync.get('settings', (data) => {
          void chrome.runtime.lastError;
          const list = data && data.settings && Array.isArray(data.settings.allowlist)
            ? data.settings.allowlist
            : [];
          userAllowlist = new Set(list.map((d) => String(d).toLowerCase()));
        });
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === 'sync' && changes.settings && changes.settings.newValue) {
            const list = Array.isArray(changes.settings.newValue.allowlist)
              ? changes.settings.newValue.allowlist
              : [];
            userAllowlist = new Set(list.map((d) => String(d).toLowerCase()));
          }
        });
      }
    } catch {
      // Ignore outside extension context
    }
  }

  function init(onEvent) {
    emitEvent = onEvent;

    try {
      const pageUrl = new URL(global.location.href);
      const pageKey = domainKey(pageUrl);
      if (pageKey) sessionAllowlist.add(pageKey);
    } catch {
      // Ignore
    }

    if (global.SentinelXConfig && global.SentinelXConfig.BACKEND_URL) {
      const backend = parseUrl(global.SentinelXConfig.BACKEND_URL);
      if (backend && backend.reg) sessionAllowlist.add(backend.reg);
    }

    loadUserAllowlist();
  }

  function handleRequestSignal(payload) {
    if (!payload || !payload.url) return;
    const info = parseUrl(payload.url);
    if (!info || !info.reg) return;

    const elapsedMs = Date.now() - (global.performance && global.performance.timeOrigin ? global.performance.timeOrigin : Date.now());
    const inInitialWindow = elapsedMs >= 0 && elapsedMs <= INITIAL_WINDOW_MS;
    const isSensitive = Boolean(payload.sensitive);
    const isKeyOnly = !isSensitive && Boolean(payload.keyOnly);

    if (isSensitive) {
      if (sessionAllowlist.has(info.reg) || userAllowlist.has(info.reg)) return;
    } else if (
      sessionAllowlist.has(info.reg) ||
      userAllowlist.has(info.reg) ||
      learnedAllowlist.has(info.reg)
    ) {
      return;
    }

    const method = payload.method === undefined ? 'GET' : String(payload.method).toUpperCase();
    const hostname = new URL(payload.url, global.location.href).hostname;
    if (
      inInitialWindow &&
      !isSensitive &&
      !isKeyOnly &&
      method === 'GET' &&
      !isPrivateHost(hostname)
    ) {
      learnedAllowlist.add(info.reg);
      return;
    }

    const isTelemetryDomain = TELEMETRY_INFO_DOMAINS.some((d) => info.reg === d || info.host === d || info.host.endsWith(`.${d}`));
    const nextRisk = isSensitive ? 'high' : (isTelemetryDomain || isKeyOnly) ? 'low' : 'medium';
    const prevRisk = reportedRiskByDomain.get(info.reg);

    // One event per domain per page load, unless upgrading low/medium -> high on corroborated sensitive request
    if (prevRisk === 'high' || (prevRisk === nextRisk) || (prevRisk === 'medium' && nextRisk === 'low')) {
      return;
    }

    reportedRiskByDomain.set(info.reg, nextRisk);
    if (!emitEvent) return;

    const indicators = Array.isArray(payload.indicators) && payload.indicators.length
      ? ` (${payload.indicators.slice(0, 5).join(', ')})`
      : '';

    const event = SX.makeEvent({
      type: 'suspicious_request',
      risk: nextRisk,
      title: isSensitive
        ? `Sensitive data exfiltration to ${info.host}`
        : isKeyOnly
          ? `Informational sensitive-named key to ${info.host}`
          : isTelemetryDomain
            ? `Third-party telemetry/CDN request: ${info.host}`
            : `Request to unknown domain: ${info.host}`,
      reason: isSensitive
        ? `Corroborated secret${indicators} in ${payload.api || payload.kind} to ${info.host}`
        : isKeyOnly
          ? `Uncorroborated key name${indicators} (no matching page secret) in ${payload.api || payload.kind} to ${info.host}`
          : isTelemetryDomain
            ? `Informational ${payload.api || payload.kind} to analytics/consent/CAPTCHA/CDN domain ${info.host}`
            : `Outbound ${payload.api || payload.kind} to domain outside initial session allowlist`,
      evidence: `${payload.method || 'GET'} ${info.host}${indicators}`,
      location: info.host
    });
    if (!isSensitive && !isTelemetryDomain && !isKeyOnly) {
      Object.assign(event, { group: 'unknown-domains', domains: [info.host] });
    }
    emitEvent(event);
  }

  SX.handleRequestSignal = handleRequestSignal;
  SX.initNetGuard = init;

  global.SentinelXNetGuard = {
    init,
    handleSignal: handleRequestSignal
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
