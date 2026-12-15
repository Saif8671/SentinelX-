(function () {
  'use strict';

  const out = document.getElementById('out');

  function send(msg) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(msg, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp);
      });
    });
  }

  document.querySelectorAll('button[data-msg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const kind = btn.dataset.msg;
      let resp;
      if (kind === 'HIGHLIGHT_ON') resp = await send({ type: 'HIGHLIGHT', on: true });
      else if (kind === 'HIGHLIGHT_OFF') resp = await send({ type: 'HIGHLIGHT', on: false });
      else if (kind === 'SET_SETTINGS_ON') resp = await send({ type: 'SET_SETTINGS', settings: { aiExplain: true } });
      else if (kind === 'EXPLAIN') {
        const evs = await send({ type: 'GET_EVENTS' });
        const firstId = evs && evs.events && evs.events[0] ? evs.events[0].id : 'none';
        resp = await send({ type: 'EXPLAIN', eventId: firstId });
      } else {
        resp = await send({ type: kind });
      }
      out.textContent = JSON.stringify(resp, null, 2);
    });
  });
})();
