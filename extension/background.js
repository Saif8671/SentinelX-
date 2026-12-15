// SentinelX MV3 Background Service Worker
importScripts('config.js', 'rules/templates.js');

const MAX_EVENTS_PER_TAB = 200;
const EXPLAIN_TIMEOUT_MS = 4000;

function eventsKey(tabId) {
  return `events:${tabId}`;
}

async function getEvents(tabId) {
  if (tabId == null) return [];
  const key = eventsKey(tabId);
  const data = await chrome.storage.session.get(key);
  return Array.isArray(data[key]) ? data[key] : [];
}

function computeStats(events) {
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
  const { counts } = computeStats(list);
  const flagged = counts.high + counts.medium;

  try {
    await chrome.action.setBadgeText({
      tabId,
      text: flagged > 0 ? String(flagged) : ''
    });
    if (flagged > 0) {
      await chrome.action.setBadgeBackgroundColor({
        tabId,
        color: counts.high > 0 ? '#DC2626' : '#F59E0B'
      });
    }
  } catch {
    // Tab may have been closed
  }
}

async function addEvent(tabId, event) {
  if (tabId == null || !event) return;
  const key = eventsKey(tabId);
  const events = await getEvents(tabId);

  const dup = events.some(
    (e) =>
      e.type === event.type &&
      e.evidence === event.evidence &&
      e.location === event.location
  );
  if (dup) return;

  events.push(event);
  const trimmed = events.length > MAX_EVENTS_PER_TAB
    ? events.slice(events.length - MAX_EVENTS_PER_TAB)
    : events;

  await chrome.storage.session.set({ [key]: trimmed });
  await updateBadge(tabId, trimmed);
}

async function clearEvents(tabId) {
  if (tabId == null) return;
  await chrome.storage.session.remove(eventsKey(tabId));
  await updateBadge(tabId, []);
}

async function activeTabId() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs && tabs[0] ? tabs[0].id : null;
}

async function getSettings() {
  const data = await chrome.storage.local.get('settings');
  const s = data.settings || {};
  return { aiExplain: Boolean(s.aiExplain) };
}

async function setSettings(settings) {
  const next = { aiExplain: Boolean(settings && settings.aiExplain) };
  await chrome.storage.local.set({ settings: next });
  return next;
}

async function explainEvent(tabId, eventId) {
  const events = await getEvents(tabId);
  const event = events.find((e) => e.id === eventId);
  if (!event) {
    return self.SentinelXTemplates.getTemplateExplanation('unknown');
  }

  const settings = await getSettings();
  if (!settings.aiExplain) {
    return self.SentinelXTemplates.getTemplateExplanation(event.type);
  }

  const baseUrl = (self.SentinelXConfig && self.SentinelXConfig.BACKEND_URL) || 'http://localhost:8000';
  const apiKey = (self.SentinelXConfig && self.SentinelXConfig.API_KEY) || '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXPLAIN_TIMEOUT_MS);

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers['X-API-Key'] = apiKey;

    const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/explain`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        snippet: String(event.evidence || '').slice(0, 500),
        category: event.type,
        rule: String(event.reason || '').slice(0, 200)
      })
    });

    if (!resp.ok) {
      return self.SentinelXTemplates.getTemplateExplanation(event.type);
    }
    const data = await resp.json();
    if (!data || !data.explanation) {
      return self.SentinelXTemplates.getTemplateExplanation(event.type);
    }
    return {
      explanation: data.explanation,
      severity_hint: data.severity_hint || '',
      advice: data.advice || ''
    };
  } catch {
    return self.SentinelXTemplates.getTemplateExplanation(event.type);
  } finally {
    clearTimeout(timer);
  }
}

async function relayToActiveTab(message) {
  const tabId = await activeTabId();
  if (tabId == null) return { error: 'No active tab' };
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (err) {
    return { error: err && err.message ? err.message : 'Tab unreachable' };
  }
}

// Clear tab events on navigation
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading' && changeInfo.url) {
    clearEvents(tabId);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(eventsKey(tabId));
});

// Central message router
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  (async () => {
    switch (msg.type) {
      case 'ADD_EVENT': {
        const tabId = sender && sender.tab ? sender.tab.id : await activeTabId();
        await addEvent(tabId, msg.event);
        return { ok: true };
      }
      case 'GET_EVENTS': {
        const tabId = await activeTabId();
        const events = await getEvents(tabId);
        const { score, counts } = computeStats(events);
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
      case 'SET_SETTINGS':
        return await setSettings(msg.settings);
      default:
        return { error: `Unknown message type: ${msg.type}` };
    }
  })()
    .then(sendResponse)
    .catch((err) => sendResponse({ error: String(err) }));

  return true;
});
