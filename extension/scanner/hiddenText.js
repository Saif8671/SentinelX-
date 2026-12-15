// Hidden text and invisible Unicode scanner for SentinelX
(function (global) {
  'use strict';

  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);
  const REPORTED_KEYS = new Set();
  let observer = null;
  let debounceTimer = null;
  const pendingRoots = new Set();

  function describeElement(el) {
    if (!el || !el.tagName) return 'unknown';
    let desc = el.tagName.toLowerCase();
    if (el.id) desc += '#' + el.id;
    if (el.className && typeof el.className === 'string') {
      const cls = el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2);
      if (cls.length) desc += '.' + cls.join('.');
    }
    return desc;
  }

  function hasSkipClassOrAriaIcon(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (SKIP_TAGS.has(cur.tagName)) return true;
      if (cur.classList && (cur.classList.contains('sr-only') || cur.classList.contains('visually-hidden'))) {
        return true;
      }
      if (cur.getAttribute && cur.getAttribute('aria-hidden') === 'true') {
        const txt = (cur.textContent || '').trim();
        // Skip aria-hidden icons (short or icon elements)
        if (txt.length < 15 || cur.tagName === 'I' || cur.tagName === 'SVG') {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function getEffectiveBackgroundColor(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const bg = global.getComputedStyle(cur).backgroundColor;
      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
        return bg;
      }
      cur = cur.parentElement;
    }
    return 'rgb(255, 255, 255)';
  }

  /**
   * Returns a reason string if element is visually hidden, or null if visible.
   */
  function isHidden(el) {
    if (!el || el.nodeType !== 1) return null;

    // Check self and ancestors for display:none, visibility:hidden, opacity:0
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hidden) return 'hidden attribute';
      const cs = global.getComputedStyle(cur);
      if (cs.display === 'none') return 'display: none';
      if (cs.visibility === 'hidden') return 'visibility: hidden';
      if (parseFloat(cs.opacity) === 0) return 'opacity: 0';
      cur = cur.parentElement;
    }

    const style = global.getComputedStyle(el);
    const fontSize = parseFloat(style.fontSize);
    if (!Number.isNaN(fontSize) && fontSize < 2) {
      return 'font-size < 2px';
    }

    const rect = el.getBoundingClientRect();
    const left = parseFloat(style.left);
    const top = parseFloat(style.top);
    const textIndent = parseFloat(style.textIndent);
    if (
      rect.right < -1000 ||
      rect.bottom < -1000 ||
      (!Number.isNaN(left) && left < -1000) ||
      (!Number.isNaN(top) && top < -1000) ||
      (!Number.isNaN(textIndent) && textIndent < -1000)
    ) {
      return 'offscreen positioning';
    }

    const bg = getEffectiveBackgroundColor(el);
    if (style.color && bg && style.color === bg) {
      return 'color matches background';
    }

    if ((rect.width === 0 || rect.height === 0) && style.overflow === 'hidden') {
      return 'zero size + overflow: hidden';
    }

    return null;
  }

  function scanRoot(root, onEvent, collectBlocks) {
    if (!root) return [];
    const foundBlocks = [];
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function (node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (hasSkipClassOrAriaIcon(parent)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let node;
    while ((node = walker.nextNode())) {
      const raw = node.nodeValue || '';
      const trimmed = raw.trim();
      if (!trimmed) continue;

      const parent = node.parentElement;
      const loc = describeElement(parent);

      // 1) Check invisible Unicode characters
      if (global.SentinelXUnicode) {
        const uni = global.SentinelXUnicode.scanUnicode(raw);
        if (uni.count > 0) {
          const key = 'uni|' + loc + '|' + uni.count;
          if (onEvent && !REPORTED_KEYS.has(key)) {
            REPORTED_KEYS.add(key);
            const risk = global.SentinelXRisk.riskFromPoints(uni.count, false);
            onEvent(
              global.SentinelXRisk.makeEvent({
                type: 'invisible_chars',
                risk,
                title: `Invisible Unicode characters (${uni.count})`,
                reason: `Detected ${uni.count} zero-width or tag characters in text`,
                evidence: trimmed,
                location: loc
              })
            );
          }
        }
      }

      // 2) Check hidden text >= 15 chars with >= 1 pattern point
      if (trimmed.length < 15) continue;
      const reason = isHidden(parent);
      if (!reason) continue;

      const scored = global.SentinelXPatterns
        ? global.SentinelXPatterns.scoreText(raw)
        : { points: 0, hits: [] };

      if (scored.points >= 1) {
        if (collectBlocks) {
          foundBlocks.push({
            element: parent,
            text: trimmed,
            reason,
            location: loc,
            points: scored.points,
            hits: scored.hits
          });
        }

        const key = 'hid|' + loc + '|' + trimmed.slice(0, 80);
        if (onEvent && !REPORTED_KEYS.has(key)) {
          REPORTED_KEYS.add(key);
          const risk = global.SentinelXRisk.riskFromPoints(scored.points, true);
          onEvent(
            global.SentinelXRisk.makeEvent({
              type: 'hidden_instruction',
              risk,
              title: 'Hidden prompt injection detected',
              reason: `Hidden (${reason}); matched ${scored.points} rule(s): ${scored.hits.join(', ')}`,
              evidence: trimmed,
              location: loc
            })
          );
        }
      }
    }

    return foundBlocks;
  }

  /**
   * Scan the whole document body (or optional root) and emit events.
   */
  function scanPage(onEvent, root) {
    const target = root || document.body || document.documentElement;
    return scanRoot(target, onEvent, true);
  }

  /**
   * Observe DOM mutations with a 300ms debounce and rescan changed subtrees.
   */
  function startObserver(onEvent) {
    if (observer || !document.documentElement) return;

    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((n) => {
            if (n.nodeType === 1 || n.nodeType === 3) {
              pendingRoots.add(n.nodeType === 3 ? n.parentElement : n);
            }
          });
        } else if (m.type === 'attributes' && m.target && m.target.nodeType === 1) {
          pendingRoots.add(m.target);
        }
      }

      if (pendingRoots.size === 0) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const roots = Array.from(pendingRoots);
        pendingRoots.clear();
        for (const r of roots) {
          if (r && document.contains(r)) {
            scanRoot(r, onEvent, false);
          }
        }
      }, 300);
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden']
    });
  }

  global.SentinelXHiddenText = {
    isHidden,
    scanPage,
    startObserver
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
