// Timeline tab renderer for SentinelX popup
(function (global) {
  'use strict';

  function formatTime(iso) {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return '';
    }
  }

  function renderTimeline(container, events, onExplain) {
    container.innerHTML = '';

    if (!events || events.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No threats found on this page';
      container.appendChild(empty);
      return;
    }

    // Newest first
    const ordered = events.slice().reverse();

    ordered.forEach((ev) => {
      const card = document.createElement('div');
      card.className = 'card';

      const top = document.createElement('div');
      top.className = 'card-top';

      const timeEl = document.createElement('span');
      timeEl.className = 'card-time';
      timeEl.textContent = formatTime(ev.time);

      const badge = document.createElement('span');
      const risk = ev.risk === 'high' || ev.risk === 'medium' || ev.risk === 'low' ? ev.risk : 'low';
      badge.className = `badge ${risk}`;
      badge.textContent = risk;

      top.append(timeEl, badge);

      const title = document.createElement('div');
      title.className = 'card-title';
      title.textContent = ev.title || ev.type;

      const reason = document.createElement('div');
      reason.className = 'card-reason';
      reason.textContent = ev.reason || '';

      const actions = document.createElement('div');
      actions.className = 'card-actions';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'link-btn';
      toggleBtn.textContent = 'Show evidence';

      const explainBtn = document.createElement('button');
      explainBtn.type = 'button';
      explainBtn.className = 'explain-btn';
      explainBtn.textContent = 'Explain with AI';

      actions.append(toggleBtn, explainBtn);

      const details = document.createElement('div');
      details.className = 'card-details';

      const evidenceBox = document.createElement('div');
      evidenceBox.className = 'evidence-box';
      evidenceBox.textContent = ev.evidence || '(no snippet)';

      const locLine = document.createElement('div');
      locLine.className = 'location-line';
      locLine.textContent = `Location: ${ev.location || 'page'}`;

      const explainBox = document.createElement('div');
      explainBox.className = 'explain-box';
      explainBox.style.display = 'none';

      details.append(evidenceBox, locLine, explainBox);

      toggleBtn.addEventListener('click', () => {
        const isOpen = details.classList.toggle('open');
        toggleBtn.textContent = isOpen ? 'Hide evidence' : 'Show evidence';
      });

      explainBtn.addEventListener('click', async () => {
        explainBtn.disabled = true;
        explainBtn.textContent = 'Explaining...';
        details.classList.add('open');
        toggleBtn.textContent = 'Hide evidence';
        try {
          const res = await onExplain(ev.id);
          explainBox.style.display = 'block';
          explainBox.innerHTML = '';
          const p1 = document.createElement('div');
          p1.textContent = res.explanation || 'No explanation available.';
          explainBox.appendChild(p1);
          if (res.advice) {
            const p2 = document.createElement('div');
            p2.style.marginTop = '4px';
            p2.style.fontWeight = '600';
            p2.textContent = res.advice;
            explainBox.appendChild(p2);
          }
        } catch {
          explainBox.style.display = 'block';
          explainBox.textContent = 'Unable to load explanation.';
        } finally {
          explainBtn.disabled = false;
          explainBtn.textContent = 'Explain with AI';
        }
      });

      card.append(top, title, reason, actions, details);
      container.appendChild(card);
    });
  }

  global.SentinelXTimeline = { renderTimeline };
})(window);
