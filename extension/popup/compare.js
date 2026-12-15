// Compare tab renderer for SentinelX popup
(function (global) {
  'use strict';

  function renderHighlightedAiText(container, aiText, hiddenBlocks) {
    container.innerHTML = '';
    const hiddenStrings = (hiddenBlocks || []).map((b) => b.text).filter(Boolean);

    if (!aiText) {
      container.textContent = '(empty)';
      return;
    }

    if (hiddenStrings.length === 0) {
      container.textContent = aiText;
      return;
    }

    // Highlight matching hidden blocks safely using text nodes + <mark>
    const escaped = hiddenStrings.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp('(' + escaped.join('|') + ')', 'g');
    const parts = aiText.split(re);

    parts.forEach((part) => {
      if (!part) return;
      if (hiddenStrings.includes(part)) {
        const mark = document.createElement('mark');
        mark.className = 'hidden-mark';
        mark.textContent = part;
        container.appendChild(mark);
      } else {
        container.appendChild(document.createTextNode(part));
      }
    });
  }

  function renderCompare(container, data) {
    container.innerHTML = '';
    if (!data || data.error) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = data && data.error ? data.error : 'Unable to inspect this page.';
      container.appendChild(empty);
      return;
    }

    const blocks = data.hiddenBlocks || [];
    const summary = document.createElement('div');
    summary.className = 'compare-summary';
    summary.innerHTML = `<span>Hidden blocks flagged:</span><strong>${blocks.length}</strong>`;

    const grid = document.createElement('div');
    grid.className = 'compare-grid';

    const colVis = document.createElement('div');
    colVis.className = 'compare-col';
    const hVis = document.createElement('h3');
    hVis.textContent = 'What you see';
    const tVis = document.createElement('div');
    tVis.className = 'compare-text';
    tVis.textContent = data.visible || '(empty)';
    colVis.append(hVis, tVis);

    const colAi = document.createElement('div');
    colAi.className = 'compare-col';
    const hAi = document.createElement('h3');
    hAi.textContent = 'What an AI reads';
    const tAi = document.createElement('div');
    tAi.className = 'compare-text';
    renderHighlightedAiText(tAi, data.aiReadable || '', blocks);
    colAi.append(hAi, tAi);

    grid.append(colVis, colAi);
    container.append(summary, grid);
  }

  global.SentinelXCompare = { renderCompare };
})(window);
