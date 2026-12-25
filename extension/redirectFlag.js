// SentinelX experimental: redirect-chain flag (Low severity, informational).
// Stores only hop/domain COUNTS per tab, never full URLs.
(function () {
  'use strict';
  const MIN_HOPS = 3;
  const state = new Map(); // tabId -> { requestId, hops, hosts, last }
  const key = (tabId) => `redirects:${tabId}`;
  const hostOf = (u) => { try { const h = new URL(u).hostname.toLowerCase(); if (!h || /^[\d.]+$/.test(h) || h.includes(':')) return h; const p = h.split('.'); if (p.length <= 2) return h; const t = p.slice(-2).join('.'); return /^(co|com|org|net|ac|gov|edu)\.(uk|au|nz|jp|in|kr|za|br|cn|mx|tr|sa|eg|sg|hk|tw|il|ae|sy|pk)$/.test(t) ? p.slice(-3).join('.') : t; } catch { return ''; } };
  const persist = (tabId) => {
    const cur = state.get(tabId);
    if (cur) chrome.storage.session.set({ [key(tabId)]: cur }).catch(() => {});
  };

  if (chrome.webRequest && chrome.webRequest.onBeforeRequest && chrome.webRequest.onBeforeRedirect) {
    chrome.webRequest.onBeforeRequest.addListener((d) => {
      if (d.tabId < 0 || d.type !== 'main_frame') return;
      const cur = state.get(d.tabId);
      if (!cur || cur.requestId !== d.requestId) {
        const h = hostOf(d.url);
        state.set(d.tabId, { requestId: d.requestId, hops: 0, hosts: [h], last: h });
        persist(d.tabId);
      }
    }, { urls: ['<all_urls>'], types: ['main_frame'] });

    chrome.webRequest.onBeforeRedirect.addListener((d) => {
      if (d.tabId < 0 || d.type !== 'main_frame') return;
      const cur = state.get(d.tabId);
      if (!cur || cur.requestId !== d.requestId) return;
      cur.hops += 1;
      const next = hostOf(d.redirectUrl);
      if (next) {
        if (!cur.hosts.includes(next) && cur.hosts.length < 20) cur.hosts.push(next);
        cur.last = next;
      }
      persist(d.tabId);
    }, { urls: ['<all_urls>'], types: ['main_frame'] });
  }

  chrome.tabs.onRemoved.addListener((tabId) => {
    state.delete(tabId);
    chrome.storage.session.remove(key(tabId)).catch(() => {});
  });

  async function getEvent(tabId, tabUrl) {
    try {
      let cur = state.get(tabId);
      if (!cur) { const data = await chrome.storage.session.get(key(tabId)); cur = data[key(tabId)]; }
      if (!cur || cur.hops < MIN_HOPS || cur.hosts.length < 2) return null;
      if (hostOf(tabUrl) !== cur.last) return null; // stale (e.g. back/forward)
      return {
        id: `rd-${tabId}-${cur.requestId}`,
        type: 'suspicious_request',
        risk: 'low',
        title: 'Redirect chain',
        reason: `Page was reached through ${cur.hops} redirects across ${cur.hosts.length} domains (informational)`,
        evidence: `${cur.hops} redirects, ${cur.hosts.length} domains`,
        location: cur.last,
        time: Date.now()
      };
    } catch { return null; }
  }

  self.SentinelXRedirect = { getEvent };
})();