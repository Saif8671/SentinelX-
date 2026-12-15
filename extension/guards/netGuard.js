// Network request allowlist and unknown-domain guard for SentinelX
(function (global) {
  'use strict';

  const allowlist = new Set();
  const reportedDomains = new Set();
  let allowlistFrozen = false;
  let emitEvent = null;

  function getRegistrableDomain(hostname, hostWithPort) {
    if (!hostname) return '';
    const host = hostname.toLowerCase();
    if (host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) {
      return (hostWithPort || host).toLowerCase();
    }
    const parts = host.split('.');
    if (parts.length <= 2) return host;
    return parts.slice(-2).join('.');
  }

  function parseDomain(rawUrl) {
    try {
      const u = new URL(rawUrl, global.location.href);
      return {
        reg: getRegistrableDomain(u.hostname, u.host),
        host: u.host,
        path: u.origin + u.pathname
      };
    } catch {
      return null;
    }
  }

  function init(onEvent) {
    emitEvent = onEvent;

    // Seed allowlist with page's registrable domain
    const pageReg = getRegistrableDomain(global.location.hostname, global.location.host);
    if (pageReg) allowlist.add(pageReg);

    // Add configured backend domain to allowlist
    if (global.SentinelXConfig && global.SentinelXConfig.BACKEND_URL) {
      const backend = parseDomain(global.SentinelXConfig.BACKEND_URL);
      if (backend && backend.reg) {
        allowlist.add(backend.reg);
      }
    }

    // Freeze allowlist 2 seconds after load
    const freeze = () => {
      setTimeout(() => {
        allowlistFrozen = true;
      }, 2000);
    };

    if (document.readyState === 'complete') {
      freeze();
    } else {
      global.addEventListener('load', freeze, { once: true });
    }
  }

  function handleSignal(payload) {
    if (!payload || !payload.url) return;
    const info = parseDomain(payload.url);
    if (!info || !info.reg) return;

    // During initial 2s window, learn baseline domains (unless sensitive)
    if (!allowlistFrozen && !payload.sensitive) {
      allowlist.add(info.reg);
      return;
    }

    if (allowlist.has(info.reg)) return;
    if (reportedDomains.has(info.reg)) return;

    reportedDomains.add(info.reg);
    if (!emitEvent) return;

    const risk = payload.sensitive ? 'high' : 'medium';
    emitEvent(
      global.SentinelXRisk.makeEvent({
        type: 'suspicious_request',
        risk,
        title: `Request to unknown domain: ${info.host}`,
        reason: payload.sensitive
          ? `Sensitive payload indicator detected in ${payload.kind} to ${info.host}`
          : `Outbound ${payload.kind} to domain outside initial session allowlist`,
        evidence: `${payload.method || 'GET'} ${info.path}`,
        location: info.host
      })
    );
  }

  global.SentinelXNetGuard = {
    init,
    handleSignal
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
