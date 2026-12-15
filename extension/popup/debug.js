(function () {
  'use strict';

  const out = document.getElementById('out');
  const payloadInput = document.getElementById('payload');

  function send(msg) {
    const start = performance.now();
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(msg, (resp) => {
        const ms = (performance.now() - start).toFixed(1);
        if (chrome.runtime.lastError) {
          resolve({ resp: { error: chrome.runtime.lastError.message }, ms });
          return;
        }
        resolve({ resp, ms });
      });
    });
  }

  document.querySelectorAll('button[data-msg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const kind = btn.dataset.msg;
      let res;
      if (kind === 'HIGHLIGHT_ON') res = await send({ type: 'HIGHLIGHT', on: true });
      else if (kind === 'HIGHLIGHT_OFF') res = await send({ type: 'HIGHLIGHT', on: false });
      else if (kind === 'SET_SETTINGS_ON') res = await send({ type: 'SET_SETTINGS', settings: { aiExplain: true } });
      else if (kind === 'EXPLAIN') {
        const evs = await send({ type: 'GET_EVENTS' });
        const firstId = evs.resp && evs.resp.events && evs.resp.events[0] ? evs.resp.events[0].id : 'none';
        res = await send({ type: 'EXPLAIN', eventId: firstId });
      } else {
        res = await send({ type: kind });
      }
      out.textContent = `Elapsed: ${res.ms} ms\n` + JSON.stringify(res.resp, null, 2);
    });
  });

  document.getElementById('btn-custom').addEventListener('click', async () => {
    try {
      const parsed = JSON.parse(payloadInput.value || '{}');
      const res = await send(parsed);
      out.textContent = `Elapsed: ${res.ms} ms\n` + JSON.stringify(res.resp, null, 2);
    } catch (err) {
      out.textContent = 'Invalid JSON: ' + err.message;
    }
  });

  // Contract suite runner against docs/messages.md
  document.getElementById('btn-suite').addEventListener('click', async () => {
    const lines = [];
    function check(name, ok, ms, detail) {
      lines.push(`[${ok ? 'PASS' : 'FAIL'}] ${name} (${ms} ms)${detail ? ' - ' + detail : ''}`);
    }

    const evs = await send({ type: 'GET_EVENTS' });
    check('GET_EVENTS', Array.isArray(evs.resp?.events) && typeof evs.resp?.score === 'number', evs.ms);

    const cmp = await send({ type: 'GET_COMPARE' });
    check('GET_COMPARE', typeof cmp.resp?.visible === 'string' && typeof cmp.resp?.aiReadable === 'string' && Array.isArray(cmp.resp?.hiddenBlocks), cmp.ms);

    const sc = await send({ type: 'SAFE_COPY' });
    check('SAFE_COPY', typeof sc.resp?.cleanText === 'string' && typeof sc.resp?.removed?.hiddenBlocks === 'number', sc.ms);

    const hlOn = await send({ type: 'HIGHLIGHT', on: true });
    check('HIGHLIGHT(on)', hlOn.resp?.ok === true && typeof hlOn.resp?.count === 'number', hlOn.ms);

    const hlOff = await send({ type: 'HIGHLIGHT', on: false });
    check('HIGHLIGHT(off)', hlOff.resp?.ok === true, hlOff.ms);

    const gs = await send({ type: 'GET_SETTINGS' });
    check('GET_SETTINGS', typeof gs.resp?.aiExplain === 'boolean' && Array.isArray(gs.resp?.allowlist), gs.ms);

    const ss = await send({ type: 'SET_SETTINGS', settings: { aiExplain: gs.resp?.aiExplain || false } });
    check('SET_SETTINGS', ss.resp?.ok === true, ss.ms);

    const firstId = evs.resp?.events?.[0]?.id || 'missing';
    const ex = await send({ type: 'EXPLAIN', eventId: firstId });
    check('EXPLAIN', typeof ex.resp?.explanation === 'string' && typeof ex.resp?.source === 'string', ex.ms);

    out.textContent = lines.join('\n');
  });

  function sanitizeLocation(loc) {
    const raw = String(loc || '');
    if (/^https?:\/\//i.test(raw)) {
      try {
        const u = new URL(raw);
        return u.origin + u.pathname;
      } catch {
        return raw.split(/[?#]/)[0].slice(0, 200);
      }
    }
    return raw.slice(0, 200);
  }

  function sanitizeExportEvents(events) {
    return (Array.isArray(events) ? events : []).map((e) => ({
      type: String(e.type || ''),
      risk: String(e.risk || ''),
      reason: String(e.reason || '').slice(0, 200),
      evidence: String(e.evidence || '').slice(0, 200),
      location: sanitizeLocation(e.location)
    }));
  }

  if (typeof window !== 'undefined') {
    window.SentinelXDebugExport = { sanitizeLocation, sanitizeExportEvents };
  }

  // One-click evidence-only JSON export for false-positive sheet
  document.getElementById('btn-export').addEventListener('click', async () => {
    const { resp, ms } = await send({ type: 'GET_EVENTS' });
    const exported = sanitizeExportEvents(resp?.events);
    const json = JSON.stringify(exported, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      out.textContent = `Copied ${exported.length} event(s) to clipboard (${ms} ms):\n\n` + json;
    } catch {
      out.textContent = `Exported ${exported.length} event(s) (${ms} ms):\n\n` + json;
    }
  });
})();
