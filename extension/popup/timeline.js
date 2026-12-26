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

  function buildEventCard(ev, onExplain) {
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
    const evidenceText = ev.evidence || '(no snippet)';
    evidenceBox.textContent = evidenceText;

    function renderHighlightedEvidence(term) {
      evidenceBox.textContent = '';
      const cleanTerm = String(term || '').trim();
      if (!cleanTerm) {
        evidenceBox.textContent = evidenceText;
        return;
      }
      const idx = evidenceText.toLowerCase().indexOf(cleanTerm.toLowerCase());
      if (idx === -1) {
        evidenceBox.textContent = evidenceText;
        return;
      }
      if (idx > 0) {
        evidenceBox.appendChild(document.createTextNode(evidenceText.slice(0, idx)));
      }
      const mark = document.createElement('mark');
      mark.className = 'evidence-mark';
      mark.textContent = evidenceText.slice(idx, idx + cleanTerm.length);
      evidenceBox.appendChild(mark);
      const rest = evidenceText.slice(idx + cleanTerm.length);
      if (rest) {
        evidenceBox.appendChild(document.createTextNode(rest));
      }
    }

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
        if (res.highlight) {
          renderHighlightedEvidence(res.highlight);
        }
        explainBox.style.display = 'block';
        explainBox.innerHTML = '';
        const p1 = document.createElement('div');
        p1.textContent = res.explanation || 'No explanation available.';
        explainBox.appendChild(p1);
        if (res.severity_hint) {
          const pSev = document.createElement('div');
          pSev.style.marginTop = '4px';
          pSev.style.fontSize = '11px';
          pSev.textContent = `Severity: ${res.severity_hint}`;
          explainBox.appendChild(pSev);
        }
        if (res.advice) {
          const p2 = document.createElement('div');
          p2.style.marginTop = '4px';
          p2.style.fontWeight = '600';
          p2.textContent = res.advice;
          explainBox.appendChild(p2);
        }
        if (res.highlight) {
          const pHl = document.createElement('div');
          pHl.style.marginTop = '4px';
          pHl.style.fontSize = '11px';
          const lbl = document.createElement('strong');
          lbl.textContent = 'Flagged: ';
          const mark = document.createElement('mark');
          mark.className = 'evidence-mark';
          mark.textContent = res.highlight;
          pHl.append(lbl, mark);
          explainBox.appendChild(pHl);
        }
        if (res.source === 'template') {
          const pNote = document.createElement('div');
          pNote.style.marginTop = '4px';
          pNote.style.fontSize = '11px';
          pNote.style.opacity = '0.75';
          pNote.textContent = res.reason === 'disabled'
            ? 'Local template shown (AI explanations are disabled in Settings).'
            : 'Local template shown (AI backend unreachable).';
          explainBox.appendChild(pNote);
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
    return card;
  }

  function renderSectionHeader(label, count, variant) {
    const header = document.createElement('div');
    header.className = `timeline-section-header ${variant}`;

    const title = document.createElement('span');
    title.textContent = label;

    const countEl = document.createElement('span');
    countEl.className = 'timeline-section-count';
    countEl.textContent = String(count);

    header.append(title, countEl);
    return header;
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

    // Newest first, split elevated warnings (high/medium) from low-risk informational items
    const ordered = events.slice().reverse();
    const elevatedEvents = ordered.filter((ev) => ev.risk === 'high' || ev.risk === 'medium');
    const lowEvents = ordered.filter((ev) => ev.risk !== 'high' && ev.risk !== 'medium');

    const warningsSection = document.createElement('div');
    warningsSection.className = 'timeline-section';
    warningsSection.appendChild(renderSectionHeader('Warnings & Threats', elevatedEvents.length, 'warnings'));

    if (elevatedEvents.length > 0) {
      elevatedEvents.forEach((ev) => {
        warningsSection.appendChild(buildEventCard(ev, onExplain));
      });
    } else {
      const safeBanner = document.createElement('div');
      safeBanner.className = 'safe-inline-note';
      safeBanner.textContent = 'No high- or medium-risk phishing or injection warnings detected.';
      warningsSection.appendChild(safeBanner);
    }
    container.appendChild(warningsSection);

    if (lowEvents.length > 0) {
      const lowSection = document.createElement('details');
      lowSection.className = 'timeline-section timeline-low-details';

      const summary = document.createElement('summary');
      summary.className = 'timeline-section-header low timeline-low-summary';

      const title = document.createElement('span');
      title.textContent = 'Low-Risk & Third-Party Scripts';

      const countEl = document.createElement('span');
      countEl.className = 'timeline-section-count';
      countEl.textContent = String(lowEvents.length);

      summary.append(title, countEl);
      lowSection.appendChild(summary);

      const lowList = document.createElement('div');
      lowList.className = 'timeline-low-list';
      lowEvents.forEach((ev) => {
        lowList.appendChild(buildEventCard(ev, onExplain));
      });
      lowSection.appendChild(lowList);

      container.appendChild(lowSection);
    }
  }

  global.SentinelXTimeline = { renderTimeline };
})(window);
