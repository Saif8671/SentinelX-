// Popup controller for SentinelX
(function () {
  'use strict';

  const USE_MOCK = false;

  const scoreRing = document.getElementById('score-ring');
  const scoreValue = document.getElementById('score-value');
  const panelTimeline = document.getElementById('panel-timeline');
  const panelCompare = document.getElementById('panel-compare');
  const toggleAiExplain = document.getElementById('toggle-ai-explain');
  const btnClearData = document.getElementById('btn-clear-data');
  const btnSafeCopy = document.getElementById('btn-safe-copy');
  const btnHighlight = document.getElementById('btn-highlight');

  let highlightOn = false;

  function sendMsg(msg) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(msg, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || {});
      });
    });
  }

  function updateScoreRing(score, degraded) {
    scoreRing.classList.remove('safe', 'warn', 'danger', 'unknown');
    if (degraded && (typeof score !== 'number' || score === 100)) {
      scoreValue.textContent = '?';
      scoreRing.classList.add('unknown');
      scoreRing.title = 'Unknown (degraded monitoring)';
      return;
    }
    const val = typeof score === 'number' ? score : 100;
    scoreValue.textContent = String(val);
    scoreRing.title = '';
    if (val >= 80) scoreRing.classList.add('safe');
    else if (val >= 50) scoreRing.classList.add('warn');
    else scoreRing.classList.add('danger');
  }

  async function loadTimeline() {
    if (USE_MOCK) {
      updateScoreRing(65);
      window.SentinelXTimeline.renderTimeline(panelTimeline, window.SentinelXMock.events, async () => ({
        explanation: 'Mock explanation for testing layout.',
        advice: 'Use Copy clean text.'
      }));
      return;
    }

    const res = await sendMsg({ type: 'GET_EVENTS' });
    const degBanner = document.getElementById('degraded-banner');
    if (degBanner) {
      degBanner.style.display = res.degraded ? 'block' : 'none';
    }
    updateScoreRing(res.score, Boolean(res.degraded));
    window.SentinelXTimeline.renderTimeline(panelTimeline, res.events || [], async (eventId) => {
      return await sendMsg({ type: 'EXPLAIN', eventId });
    });
  }

  async function loadCompare() {
    if (USE_MOCK) {
      window.SentinelXCompare.renderCompare(panelCompare, window.SentinelXMock.compare);
      return;
    }
    const res = await sendMsg({ type: 'GET_COMPARE' });
    window.SentinelXCompare.renderCompare(panelCompare, res);
  }

  async function loadSettings() {
    if (USE_MOCK) return;
    const res = await sendMsg({ type: 'GET_SETTINGS' });
    toggleAiExplain.checked = Boolean(res.aiExplain);
  }

  // Tab switching
  document.querySelectorAll('.tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.dataset.tab;
      document.querySelectorAll('.tab').forEach((b) => {
        b.classList.toggle('active', b === tabBtn);
        b.setAttribute('aria-selected', String(b === tabBtn));
      });
      document.querySelectorAll('.panel').forEach((p) => {
        p.classList.toggle('active', p.id === `panel-${target}`);
      });

      if (target === 'compare') loadCompare();
      if (target === 'timeline') loadTimeline();
    });
  });

  toggleAiExplain.addEventListener('change', async () => {
    if (USE_MOCK) return;
    await sendMsg({ type: 'SET_SETTINGS', settings: { aiExplain: toggleAiExplain.checked } });
  });

  btnClearData.addEventListener('click', async () => {
    if (!USE_MOCK) {
      await sendMsg({ type: 'CLEAR_EVENTS' });
    }
    await loadTimeline();
  });

  btnSafeCopy.addEventListener('click', async () => {
    const origLabel = btnSafeCopy.textContent;
    btnSafeCopy.textContent = 'Copying...';
    try {
      const res = USE_MOCK
        ? { cleanText: window.SentinelXMock.compare.visible }
        : await sendMsg({ type: 'SAFE_COPY' });
      if (res && typeof res.cleanText === 'string') {
        await navigator.clipboard.writeText(res.cleanText);
        btnSafeCopy.textContent = 'Copied!';
      } else {
        btnSafeCopy.textContent = 'Unavailable';
      }
    } catch {
      btnSafeCopy.textContent = 'Copy failed';
    }
    setTimeout(() => {
      btnSafeCopy.textContent = origLabel;
    }, 1400);
  });

  btnHighlight.addEventListener('click', async () => {
    highlightOn = !highlightOn;
    btnHighlight.classList.toggle('btn-active', highlightOn);
    btnHighlight.textContent = highlightOn ? 'Clear highlights' : 'Highlight threats';
    if (!USE_MOCK) {
      await sendMsg({ type: 'HIGHLIGHT', on: highlightOn });
    }
  });

  loadTimeline();
  loadSettings();
})();
