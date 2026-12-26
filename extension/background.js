// SentinelX MV3 Background Service Worker
importScripts('config.js', 'rules/templates.js', 'rules/risk.js', 'redirectFlag.js');

const MAX_EVENTS_PER_TAB = 200;
const EXPLAIN_TIMEOUT_MS = 10000;
const TAB_RELAY_TIMEOUT_MS = 3000;

const DEFAULT_SETTINGS = {
  aiExplain: true,
  allowlist: [],
  highlight: false,
  pasteGuard: true,
  networkPolicy: 'warn', // 'warn' | 'block' | 'redact'
  blockedDomains: []
};

// Per-tab promise-chain mutex to serialize read-modify-write operations on chrome.storage.session
const tabLocks = new Map();

function withTabLock(tabId, fn) {
  const prev = tabLocks.get(tabId) || Promise.resolve();
  const next = prev.then(fn, fn);
  tabLocks.set(tabId, next);
  next.finally(() => {
    if (tabLocks.get(tabId) === next) {
      tabLocks.delete(tabId);
    }
  });
  return next;
}

function eventsKey(tabId) {
  return `events:${tabId}`;
}

function pageKey(tabId) {
  return `page:${tabId}`;
}

function urlKey(tabId) {
  return `url:${tabId}`;
}

function degradedKey(tabId) {
  return `degraded:${tabId}`;
}

function stripHash(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.origin + u.pathname + u.search;
  } catch {
    return String(rawUrl || '');
  }
}

async function getEvents(tabId) {
  if (tabId == null) return [];
  const key = eventsKey(tabId);
  const data = await chrome.storage.session.get(key);
  return Array.isArray(data[key]) ? data[key] : [];
}

function scoreOf(events) {
  let high = 0;
  let medium = 0;
  let low = 0;
  for (const ev of events) {
    if (ev.risk === 'high') high++;
    else if (ev.risk === 'medium') medium++;
    else low++;
  }
  const score = Math.max(0, 100 - 25 * high - 10 * medium - 3 * low);
  return { score, counts: { high, medium, low, total: events.length } };
}

async function updateBadge(tabId, events) {
  if (tabId == null) return;
  const list = events || (await getEvents(tabId));
  const { counts } = scoreOf(list);
  const flagged = counts.high + counts.medium;
  const degData = await chrome.storage.session.get(degradedKey(tabId));
  const isDegraded = Boolean(degData[degradedKey(tabId)]);

  try {
    if (flagged > 0) {
      await chrome.action.setBadgeText({ tabId, text: String(flagged) });
      await chrome.action.setBadgeBackgroundColor({
        tabId,
        color: counts.high > 0 ? '#D32F2F' : '#F9A825'
      });
    } else if (isDegraded) {
      await chrome.action.setBadgeText({ tabId, text: '!' });
      await chrome.action.setBadgeBackgroundColor({ tabId, color: '#F59E0B' });
    } else {
      await chrome.action.setBadgeText({ tabId, text: '' });
    }
  } catch {
    // Tab may have been closed
  }
}

function capEvents(events) {
  if (events.length <= MAX_EVENTS_PER_TAB) return events;
  const list = events.slice();
  // Drop oldest low-risk events first, then oldest overall
  while (list.length > MAX_EVENTS_PER_TAB) {
    const lowIdx = list.findIndex((e) => e.risk === 'low');
    if (lowIdx !== -1) list.splice(lowIdx, 1);
    else list.shift();
  }
  return list;
}

const RISK_RANK = { low: 1, medium: 2, high: 3 };

async function addEvent(tabId, event, page) {
  if (tabId == null || !event) return;
  return withTabLock(tabId, async () => {
    const key = eventsKey(tabId);
    let events;
    if (page && !page.isSubframe) {
      const pageData = await chrome.storage.session.get(pageKey(tabId));
      const storedPage = pageData[pageKey(tabId)];
      if (!storedPage || page.start > storedPage.start) {
        events = [];
        await chrome.storage.session.set({ [pageKey(tabId)]: page });
      } else if (page.start < storedPage.start || page.id !== storedPage.id) {
        return;
      } else {
        events = await getEvents(tabId);
      }
    } else {
      events = await getEvents(tabId);
    }

    if (event.group !== 'unknown-domains' && event.type === 'suspicious_request' && event.risk === 'high') {
      const summaryIndex = events.findIndex(
        (e) => e.group === 'unknown-domains' && Array.isArray(e.domains) && e.domains.includes(event.location)
      );
      if (summaryIndex !== -1) {
        const summary = events[summaryIndex];
        const domains = summary.domains.filter((domain) => domain !== event.location);
        summary.domains = domains;
        if (domains.length === 0) {
          events.splice(summaryIndex, 1);
        } else if (domains.length === 1) {
          const host = domains[0];
          summary.title = `Request to unknown domain: ${host}`;
          summary.evidence = host;
          summary.location = host;
        } else {
          const visibleDomains = domains.slice(0, 3);
          const remaining = domains.length - visibleDomains.length;
          summary.title = `Requests to ${domains.length} unknown domains`;
          summary.evidence = `${domains.length} domains: ${visibleDomains.join(', ')}${remaining > 0 ? ` (+${remaining} more)` : ''}`.slice(0, 200);
          summary.location = 'multiple domains';
        }
      }
    }

    if (event.group === 'unknown-domains' && Array.isArray(event.domains)) {
      const summaryIndex = events.findIndex((e) => e.group === event.group);
      if (summaryIndex === -1) {
        events.push(event);
      } else {
        const summary = events[summaryIndex];
        const domains = Array.from(new Set([
          ...(Array.isArray(summary.domains) ? summary.domains : []),
          ...event.domains
        ])).slice(0, 100);
        summary.domains = domains;
        summary.time = event.time;
        if (domains.length > 1) {
          const visibleDomains = domains.slice(0, 3);
          const remaining = domains.length - visibleDomains.length;
          summary.title = `Requests to ${domains.length} unknown domains`;
          summary.evidence = `${domains.length} domains: ${visibleDomains.join(', ')}${remaining > 0 ? ` (+${remaining} more)` : ''}`.slice(0, 200);
          summary.location = 'multiple domains';
        }
      }
    } else {
      const duplicateIndex = events.findIndex(
        (e) => e.type === event.type && e.evidence === event.evidence && e.location === event.location
      );
      if (duplicateIndex !== -1) {
        if (RISK_RANK[event.risk] > RISK_RANK[events[duplicateIndex].risk]) {
          events[duplicateIndex] = event;
        } else {
          return;
        }
      } else {
        events.push(event);
      }
    }
    const capped = capEvents(events);
    await chrome.storage.session.set({ [key]: capped });
    await updateBadge(tabId, capped);
  });
}

async function clearEvents(tabId) {
  if (tabId == null) return;
  return withTabLock(tabId, async () => {
    await chrome.storage.session.remove([eventsKey(tabId), pageKey(tabId), degradedKey(tabId)]);
    await updateBadge(tabId, []);
  });
}

async function activeTabId() {
  const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tabs && tabs[0] ? tabs[0].id : undefined;
}

async function getSettings() {
  const data = await chrome.storage.local.get('settings');
  const stored = data && data.settings && typeof data.settings === 'object' ? data.settings : {};
  return {
    aiExplain: Boolean(stored.aiExplain),
    allowlist: Array.isArray(stored.allowlist) ? stored.allowlist.map(String) : [],
    highlight: Boolean(stored.highlight),
    pasteGuard: stored.pasteGuard === undefined ? true : Boolean(stored.pasteGuard),
    networkPolicy: ['warn', 'block', 'redact'].includes(stored.networkPolicy) ? stored.networkPolicy : 'warn',
    blockedDomains: Array.isArray(stored.blockedDomains) ? stored.blockedDomains.map(String) : []
  };
}

async function setSettings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid settings object');
  }
  const allowedKeys = new Set(Object.keys(DEFAULT_SETTINGS));
  for (const k of Object.keys(raw)) {
    if (!allowedKeys.has(k)) {
      throw new Error(`Unknown setting key: ${k}`);
    }
  }
  const current = await getSettings();
  const next = {
    aiExplain: raw.aiExplain !== undefined ? Boolean(raw.aiExplain) : current.aiExplain,
    allowlist: raw.allowlist !== undefined
      ? (Array.isArray(raw.allowlist) ? raw.allowlist.map((d) => String(d).trim().toLowerCase()).filter(Boolean) : current.allowlist)
      : current.allowlist,
    highlight: raw.highlight !== undefined ? Boolean(raw.highlight) : current.highlight,
    pasteGuard: raw.pasteGuard !== undefined ? Boolean(raw.pasteGuard) : current.pasteGuard,
    networkPolicy: raw.networkPolicy !== undefined && ['warn', 'block', 'redact'].includes(raw.networkPolicy)
      ? raw.networkPolicy
      : current.networkPolicy,
    blockedDomains: raw.blockedDomains !== undefined
      ? (Array.isArray(raw.blockedDomains) ? raw.blockedDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean) : current.blockedDomains)
      : current.blockedDomains
  };
  await chrome.storage.local.set({ settings: next });
  if (chrome.storage.sync) {
    chrome.storage.sync.set({ settings: { allowlist: next.allowlist } }).catch(() => {});
  }
  await syncDnrRules(next);
  return next;
}

async function explainEvent(tabId, eventId) {
  const events = await getEvents(tabId);
  const event = events.find((e) => e.id === eventId);
  const fallbackType = event ? event.type : 'unknown';
  const tpl = self.SentinelXTemplates.getTemplateExplanation(fallbackType);

  if (!event) {
    return { ...tpl, source: 'template' };
  }

  const settings = await getSettings();
  if (!settings.aiExplain) {
    return { ...tpl, source: 'template', reason: 'disabled' };
  }

  const baseUrl = (self.SentinelXConfig && self.SentinelXConfig.BACKEND_URL) || 'http://localhost:8000';
  const apiKey = (self.SentinelXConfig && self.SentinelXConfig.API_KEY) || '';
  const headerName = (self.SentinelXConfig && self.SentinelXConfig.KEY_HEADER_NAME) || 'X-API-Key';

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers[headerName] = apiKey;

    const signal = typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(EXPLAIN_TIMEOUT_MS)
      : undefined;

    const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/explain`, {
      method: 'POST',
      headers,
      credentials: 'omit',
      cache: 'no-store',
      signal,
      body: JSON.stringify({
        snippet: String(event.evidence || '').slice(0, 500),
        category: event.type,
        rule: String(event.reason || '').slice(0, 200)
      })
    });

    if (!resp.ok) return { ...tpl, source: 'template' };
    const data = await resp.json();
    if (!data || typeof data.explanation !== 'string' || data.explanation.length > 1000) {
      return { ...tpl, source: 'template' };
    }
    return {
      explanation: data.explanation,
      severity_hint: typeof data.severity_hint === 'string' ? data.severity_hint.slice(0, 300) : '',
      advice: typeof data.advice === 'string' ? data.advice.slice(0, 300) : '',
      highlight: typeof data.highlight === 'string' ? data.highlight.slice(0, 300) : '',
      source: 'backend'
    };
  } catch {
    return { ...tpl, source: 'template' };
  }
}

async function relayToActiveTab(message) {
  const tabId = await activeTabId();
  if (tabId == null) return { ok: false, error: 'No active tab' };

  return await new Promise((resolve) => {
    const timer = setTimeout(() => {
      resolve({ ok: false, error: 'content script not ready' });
    }, TAB_RELAY_TIMEOUT_MS);

    try {
      chrome.tabs.sendMessage(tabId, message, { frameId: 0 }, (resp) => {
        clearTimeout(timer);
        if (chrome.runtime.lastError || !resp) {
          resolve({ ok: false, error: 'content script not ready' });
          return;
        }
        resolve(resp);
      });
    } catch {
      clearTimeout(timer);
      resolve({ ok: false, error: 'content script not ready' });
    }
  });
}

// --- P0: Unspoofable Service-Worker Network Enforcement (webRequest + declarativeNetRequest) ---
const SENSITIVE_QUERY_RE = /(?:^|[?&])(pass(?:word|wd)?|token|secret|api_?key|auth_?token|access_?token|session(?:_?id)?|cookie|cvv|ssn)=/i;
const SENSITIVE_QUERY_PARAMS = ['password', 'pass', 'token', 'secret', 'api_key', 'apikey', 'auth', 'session', 'cookie'];

async function syncDnrRules(settings) {
  if (!chrome.declarativeNetRequest || !chrome.declarativeNetRequest.updateDynamicRules) return;
  try {
    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.map((r) => r.id);
    const addRules = [];
    let nextId = 1;

    if (settings.networkPolicy === 'block' && Array.isArray(settings.blockedDomains)) {
      for (const domain of settings.blockedDomains) {
        const clean = String(domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
        if (!clean) continue;
        addRules.push({
          id: nextId++,
          priority: 1,
          action: { type: 'block' },
          condition: {
            requestDomains: [clean],
            resourceTypes: ['xmlhttprequest', 'websocket', 'ping', 'other', 'sub_frame']
          }
        });
      }
    } else if (settings.networkPolicy === 'redact') {
      addRules.push({
        id: nextId++,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: {
            transform: {
              queryTransform: { removeParams: SENSITIVE_QUERY_PARAMS }
            }
          }
        },
        condition: {
          urlFilter: '*',
          resourceTypes: ['xmlhttprequest', 'ping', 'other']
        }
      });
    }

    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  } catch {
    // Ignore DNR errors if permission or rule quota is unavailable
  }
}

if (chrome.webRequest && chrome.webRequest.onBeforeRequest) {
  chrome.webRequest.onBeforeRequest.addListener(
    (details) => {
      if (!details || details.tabId == null || details.tabId < 0) return;
      if (!details.url || (!details.url.startsWith('http://') && !details.url.startsWith('https://') && !details.url.startsWith('ws://') && !details.url.startsWith('wss://'))) {
        return;
      }
      const hasSensitiveQuery = SENSITIVE_QUERY_RE.test(details.url);
      if (!hasSensitiveQuery && details.type !== 'websocket') return;

      void (async () => {
        try {
          const tab = await chrome.tabs.get(details.tabId).catch(() => null);
          const tabOrigin = tab && tab.url ? new URL(tab.url).hostname.toLowerCase() : '';
          const destUrl = new URL(details.url);
          const destHost = destUrl.hostname.toLowerCase();
          const regFn = self.SentinelX && self.SentinelX.registrableDomain;
          if (tabOrigin && (destHost === tabOrigin || (regFn && regFn(destHost) === regFn(tabOrigin)))) return;

          const settings = await getSettings();
          if (settings.allowlist.some((d) => destHost === d || destHost.endsWith(`.${d}`))) return;

          const event = {
            id: `wr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: 'suspicious_request',
            risk: 'low',
            title: hasSensitiveQuery ? 'Uncorroborated sensitive query parameter' : 'Cross-origin WebSocket connection',
            reason: `Service-worker webRequest observed ${details.type} to ${destUrl.host}`,
            evidence: `${details.method || 'GET'} ${destUrl.origin}`.slice(0, 200),
            location: stripHash(tab && tab.url ? tab.url : details.url),
            time: Date.now()
          };
          await addEvent(details.tabId, event);
        } catch {
          // Ignore malformed URLs or closed tabs
        }
      })();
    },
    { urls: ['<all_urls>'], types: ['xmlhttprequest', 'websocket', 'ping', 'other', 'image'] }
  );
}

// Clear events on URL change (ignoring hash-only changes)
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading' && changeInfo.url) {
    const nextBase = stripHash(changeInfo.url);
    void withTabLock(tabId, async () => {
      const data = await chrome.storage.session.get([pageKey(tabId), urlKey(tabId)]);
      const storedPage = data[pageKey(tabId)];
      const prevBase = data[urlKey(tabId)];
      if (prevBase !== nextBase) {
        await chrome.storage.session.set({ [urlKey(tabId)]: nextBase });
        if (storedPage && storedPage.url === nextBase) return;
        await chrome.storage.session.remove([eventsKey(tabId), pageKey(tabId), degradedKey(tabId)]);
        await updateBadge(tabId, []);
      }
    });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove([eventsKey(tabId), pageKey(tabId), urlKey(tabId), degradedKey(tabId)]);
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  if (activeInfo && activeInfo.tabId != null) {
    void updateBadge(activeInfo.tabId);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!sender || sender.id !== chrome.runtime.id) {
    return false;
  }
  if (!msg || !msg.type) {
    sendResponse({ ok: false, error: 'Missing message type' });
    return false;
  }

  void (async () => {
    try {
      switch (msg.type) {
        case 'ADD_EVENT': {
          if (!sender.tab || sender.tab.id == null) {
            return { ok: false, error: 'ADD_EVENT requires sender.tab' };
          }
          const ev = msg.event && typeof msg.event === 'object' ? { ...msg.event } : msg.event;
          if (ev && sender.frameId && sender.frameId > 0 && typeof ev.reason === 'string' && !ev.reason.includes('[frame ')) {
            ev.reason = `${ev.reason} [frame ${sender.frameId}]`;
          }
          await addEvent(sender.tab.id, ev, msg.page);
          return { ok: true };
        }
        case 'SPA_NAVIGATE': {
          if (!sender.tab || sender.tab.id == null) {
            return { ok: false, error: 'SPA_NAVIGATE requires sender.tab' };
          }
          await withTabLock(sender.tab.id, async () => {
            await chrome.storage.session.remove([eventsKey(sender.tab.id), degradedKey(sender.tab.id)]);
            if (msg.page && !msg.page.isSubframe) {
              await chrome.storage.session.set({
                [pageKey(sender.tab.id)]: msg.page,
                [urlKey(sender.tab.id)]: stripHash(msg.page.url || '')
              });
            }
            await updateBadge(sender.tab.id, []);
          });
          return { ok: true };
        }
        case 'BRIDGE_DEGRADED': {
          if (!sender.tab || sender.tab.id == null) {
            return { ok: false, error: 'BRIDGE_DEGRADED requires sender.tab' };
          }
          await withTabLock(sender.tab.id, async () => {
            await chrome.storage.session.set({ [degradedKey(sender.tab.id)]: true });
            await updateBadge(sender.tab.id);
          });
          return { ok: true };
        }
        case 'GET_EVENTS': {
          const tabId = await activeTabId();
          let events = await getEvents(tabId);
          try {
            const tab = tabId != null ? await chrome.tabs.get(tabId) : null;
            const rd = tabId != null && self.SentinelXRedirect ? await self.SentinelXRedirect.getEvent(tabId, tab && tab.url) : null;
            if (rd) events = events.concat(rd);
          } catch {}
          const { score, counts } = scoreOf(events);
          const degData = tabId != null ? await chrome.storage.session.get(degradedKey(tabId)) : {};
          const degraded = Boolean(degData[degradedKey(tabId)]);
          return { events, score, counts, tabId, degraded };
        }
        case 'CLEAR_EVENTS': {
          const tabId = await activeTabId();
          await clearEvents(tabId);
          return { ok: true };
        }
        case 'GET_COMPARE':
          return await relayToActiveTab({ type: 'GET_COMPARE' });
        case 'HIGHLIGHT':
          return await relayToActiveTab({ type: 'HIGHLIGHT', on: Boolean(msg.on) });
        case 'SAFE_COPY':
          return await relayToActiveTab({ type: 'SAFE_COPY' });
        case 'EXPLAIN': {
          const tabId = await activeTabId();
          return await explainEvent(tabId, msg.eventId);
        }
        case 'GET_SETTINGS':
          return await getSettings();
        case 'SET_SETTINGS': {
          const next = await setSettings(msg.settings);
          return { ok: true, settings: next };
        }
        case 'AUDIT_EXTENSIONS': {
          if (!chrome.management || !chrome.management.getAll) {
            return { ok: false, error: 'management permission unavailable' };
          }
          const all = await chrome.management.getAll();
          const HIGH_RISK_PERMS = new Set(['cookies', 'webRequest', 'webRequestBlocking', 'debugger', 'clipboardRead', 'management', 'nativeMessaging']);
          const audited = all
            .filter((ext) => ext.enabled && ext.id !== chrome.runtime.id && ext.type === 'extension')
            .map((ext) => {
              const hosts = Array.isArray(ext.hostPermissions) ? ext.hostPermissions : [];
              const perms = Array.isArray(ext.permissions) ? ext.permissions : [];
              const hasAllUrls = hosts.some((h) => h === '<all_urls>' || h === '*://*/*' || h === 'https://*/*');
              const riskyPerms = perms.filter((p) => HIGH_RISK_PERMS.has(p));
              const flagged = hasAllUrls && riskyPerms.length > 0;
              return {
                id: ext.id,
                name: ext.name,
                version: ext.version,
                hasAllUrls,
                riskyPerms,
                risk: flagged ? 'high' : hasAllUrls || riskyPerms.length > 0 ? 'medium' : 'low'
              };
            });
          const flaggedCount = audited.filter((e) => e.risk === 'high').length;
          return { ok: true, total: audited.length, flaggedCount, extensions: audited };
        }
        default:
          return { ok: false, error: `Unknown message type: ${msg.type}` };
      }
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })().then(sendResponse);

  return true;
});
