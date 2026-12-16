// SentinelX MV3 Background Service Worker
importScripts('config.js', 'rules/templates.js');

const MAX_EVENTS_PER_TAB = 200;
const EXPLAIN_TIMEOUT_MS = 4000;
const TAB_RELAY_TIMEOUT_MS = 3000;

const DEFAULT_SETTINGS = {
  aiExplain: false,
  allowlist: [],
  highlight: false,
  pasteGuard: true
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

  try {
    await chrome.action.setBadgeText({
      tabId,
      text: flagged > 0 ? String(flagged) : ''
    });
    if (flagged > 0) {
      await chrome.action.setBadgeBackgroundColor({
        tabId,
        color: counts.high > 0 ? '#D32F2F' : '#F9A825'
      });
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

async function addEvent(tabId, event, page) {
  if (tabId == null || !event) return;
  return withTabLock(tabId, async () => {
    const key = eventsKey(tabId);
    let events;
    if (page) {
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

    const dup = events.some(
      (e) => e.type === event.type && e.evidence === event.evidence && e.location === event.location
    );
    if (dup) return;

    events.push(event);
    const capped = capEvents(events);
    await chrome.storage.session.set({ [key]: capped });
    await updateBadge(tabId, capped);
  });
}

async function clearEvents(tabId) {
  if (tabId == null) return;
  return withTabLock(tabId, async () => {
    await chrome.storage.session.remove([eventsKey(tabId), pageKey(tabId)]);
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
    pasteGuard: stored.pasteGuard === undefined ? true : Boolean(stored.pasteGuard)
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
    pasteGuard: raw.pasteGuard !== undefined ? Boolean(raw.pasteGuard) : current.pasteGuard
  };
  await chrome.storage.local.set({ settings: next });
  if (chrome.storage.sync) {
    chrome.storage.sync.set({ settings: { allowlist: next.allowlist } }).catch(() => {});
  }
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
    return { ...tpl, source: 'template' };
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

// Clear events on URL change (ignoring hash-only changes)
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading' && changeInfo.url) {
    const nextBase = stripHash(changeInfo.url);
    withTabLock(tabId, async () => {
      const data = await chrome.storage.session.get([pageKey(tabId), urlKey(tabId)]);
      const storedPage = data[pageKey(tabId)];
      const prevBase = data[urlKey(tabId)];
      if (prevBase !== nextBase) {
        await chrome.storage.session.set({ [urlKey(tabId)]: nextBase });
        if (storedPage && storedPage.url === nextBase) return;
        await chrome.storage.session.remove([eventsKey(tabId), pageKey(tabId)]);
        await updateBadge(tabId, []);
      }
    });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove([eventsKey(tabId), pageKey(tabId), urlKey(tabId)]);
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  if (activeInfo && activeInfo.tabId != null) {
    updateBadge(activeInfo.tabId);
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

  (async () => {
    try {
      switch (msg.type) {
        case 'ADD_EVENT': {
          if (!sender.tab || sender.tab.id == null) {
            return { ok: false, error: 'ADD_EVENT requires sender.tab' };
          }
          await addEvent(sender.tab.id, msg.event, msg.page);
          return { ok: true };
        }
        case 'GET_EVENTS': {
          const tabId = await activeTabId();
          const events = await getEvents(tabId);
          const { score, counts } = scoreOf(events);
          return { events, score, counts, tabId };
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
        default:
          return { ok: false, error: `Unknown message type: ${msg.type}` };
      }
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })().then(sendResponse);

  return true;
});
