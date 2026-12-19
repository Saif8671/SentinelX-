// Hidden text and invisible Unicode scanner for SentinelX
// Known limits:
// - Does not check CSS transform:scale(0) or CSS ::before/::after pseudo-element content / attr().
// - Gradient/image backgrounds (backgroundImage !== 'none') are skipped for text-matches-background checks.
// - Closed Shadow Roots and cross-origin iframes cannot be traversed from the top-frame content script.
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'CANVAS', 'VIDEO', 'AUDIO']);
  const SKIP_CLASSES = ['sr-only', 'visually-hidden', 'screen-reader-text'];
  const CHUNK_BUDGET_MS = 50;

  // 1 on file:/localhost/127.0.0.1, 2 on live sites to minimize real-site false positives
  const isLocalHost =
    global.location &&
    (global.location.protocol === 'file:' ||
      global.location.hostname === 'localhost' ||
      global.location.hostname === '127.0.0.1');
  const REAL_SITE_MIN_POINTS = isLocalHost ? 1 : 2;

  const reportedElements = new WeakSet();
  const reportedKeys = new Set();
  let observer = null;
  let debounceTimer = null;
  const pendingRoots = new Set();

  function parseRgb(str) {
    const m = String(str || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] === undefined ? 1 : Number(m[4])
    };
  }

  function rgbClose(c1, c2, tol = 8) {
    if (!c1 || !c2) return false;
    return (
      Math.abs(c1.r - c2.r) <= tol &&
      Math.abs(c1.g - c2.g) <= tol &&
      Math.abs(c1.b - c2.b) <= tol
    );
  }

  function getCachedStyle(el, cache, stats) {
    if (!el || el.nodeType !== 1) return null;
    if (cache && cache.has(el)) return cache.get(el);
    const cs = global.getComputedStyle(el);
    if (stats) stats.styleCalls++;
    if (cache) cache.set(el, cs);
    return cs;
  }

  function hasSkipAncestor(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (SKIP_TAGS.has(cur.tagName)) return true;
      if (cur.classList) {
        for (const cls of SKIP_CLASSES) {
          if (cur.classList.contains(cls)) return true;
        }
      }
      if (cur.getAttribute && cur.getAttribute('aria-hidden') === 'true') {
        const txt = (cur.textContent || '').trim();
        if (txt.length < 15 || cur.tagName === 'I' || cur.tagName === 'SVG') {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function getEffectiveBackground(el, cache, stats) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cs = getCachedStyle(cur, cache, stats);
      if (cs) {
        if (cs.backgroundImage && cs.backgroundImage !== 'none') {
          return { hasImage: true, rgb: null };
        }
        const rgb = parseRgb(cs.backgroundColor);
        if (rgb && rgb.a > 0.1) {
          return { hasImage: false, rgb };
        }
      }
      cur = cur.parentElement;
    }
    return { hasImage: false, rgb: { r: 255, g: 255, b: 255, a: 1 } };
  }

  /**
   * Returns a reason string if element is visually hidden, or null if visible.
   */
  function isHidden(el, styleCache, stats) {
    if (!el || el.nodeType !== 1) return null;
    const cs = getCachedStyle(el, styleCache, stats);
    if (!cs) return null;

    if (el.hidden || cs.display === 'none') return 'display:none';
    if (cs.visibility === 'hidden') return 'visibility:hidden';
    if (parseFloat(cs.opacity) === 0) return 'opacity:0';

    const fontSize = parseFloat(cs.fontSize);
    if (!Number.isNaN(fontSize) && fontSize < 2) return 'font-size<2px';

    if (cs.position === 'absolute' || cs.position === 'fixed') {
      const l = parseFloat(cs.left);
      const t = parseFloat(cs.top);
      const r = parseFloat(cs.right);
      const b = parseFloat(cs.bottom);
      if (l < -1000 || t < -1000 || r < -1000 || b < -1000) return 'offscreen';
    }
    const indent = parseFloat(cs.textIndent);
    if (!Number.isNaN(indent) && indent < -1000) return 'offscreen';

    if (
      (cs.clip && /rect\(\s*0(px)?\s*,\s*0(px)?\s*,\s*0(px)?\s*,\s*0(px)?\s*\)/i.test(cs.clip)) ||
      (cs.clipPath && /inset\(\s*(50%|100%)/i.test(cs.clipPath))
    ) {
      return 'clip/clip-path';
    }

    if (cs.transform && cs.transform !== 'none') {
      if (/scale\s*\(\s*0(\.0+)?\s*(,\s*0(\.0+)?\s*)?\)/i.test(cs.transform)) {
        return 'transform:scale(0)';
      }
      const m = cs.transform.match(/^matrix\(\s*([^,]+)\s*,\s*([^,]+)\s*,\s*([^,]+)\s*,\s*([^,]+)/i);
      if (m && ((Number(m[1]) === 0 && Number(m[2]) === 0) || (Number(m[3]) === 0 && Number(m[4]) === 0))) {
        return 'transform:scale(0)';
      }
    }

    const rect = el.getBoundingClientRect();
    if ((rect.width === 0 || rect.height === 0) && cs.overflow === 'hidden') {
      return 'zero-size-overflow-hidden';
    }

    const bg = getEffectiveBackground(el, styleCache, stats);
    if (!bg.hasImage && bg.rgb) {
      const fg = parseRgb(cs.color);
      if (fg && rgbClose(fg, bg.rgb, 8)) {
        return 'text-matches-background';
      }
    }

    return null;
  }

  function findFirstHiddenAncestor(el, styleCache, stats) {
    let cur = el;
    let firstHidden = null;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
      const r = isHidden(cur, styleCache, stats);
      if (r) firstHidden = { el: cur, reason: r };
      cur = cur.parentElement;
    }
    return firstHidden;
  }

  function collectRoots(root, list) {
    list.push(root);
    if (!root || !root.querySelectorAll) return;
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      if (all[i].shadowRoot) {
        collectRoots(all[i].shadowRoot, list);
      }
    }
  }

  function scanPage(root, onFinding) {
    const start = performance.now();
    const target = root || document.body;
    if (!target) return [];

    const styleCache = new WeakMap();
    const stats = { styleCalls: 0, nodesVisited: 0 };
    const roots = [];
    collectRoots(target, roots);

    // Group text nodes by their hidden ancestor
    const hiddenGroups = new Map();
    const unicodeFindings = [];

    for (const r of roots) {
      const walker = document.createTreeWalker(r, NodeFilter.SHOW_TEXT, {
        acceptNode: function (node) {
          stats.nodesVisited++;
          const raw = node.nodeValue || '';
          if (raw.length < 15 && !/[\u200B\u200C\u200D\u2060\uFEFF\u{E0000}-\u{E007F}]/u.test(raw)) {
            return NodeFilter.FILTER_REJECT;
          }
          const parent = node.parentElement;
          if (!parent || hasSkipAncestor(parent)) return NodeFilter.FILTER_REJECT;
          const trimmed = raw.trim();
          if (trimmed.length < 15) {
            if (SX.scanUnicode && trimmed.length > 0) {
              const u = SX.scanUnicode(raw);
              if (u.count > 0) {
                unicodeFindings.push({ el: parent, text: trimmed, count: u.count });
              }
            }
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      let node;
      while ((node = walker.nextNode())) {
        const raw = node.nodeValue || '';
        const trimmed = raw.trim();
        const parent = node.parentElement;

        if (SX.scanUnicode) {
          const u = SX.scanUnicode(raw);
          if (u.count > 0) {
            unicodeFindings.push({ el: parent, text: trimmed, count: u.count });
          }
        }

        const hid = findFirstHiddenAncestor(parent, styleCache, stats);
        if (hid) {
          if (!hiddenGroups.has(hid.el)) {
            hiddenGroups.set(hid.el, { el: hid.el, reason: hid.reason, texts: [] });
          }
          hiddenGroups.get(hid.el).texts.push(trimmed);
        }
      }
    }

    const blocks = [];
    const minPoints = REAL_SITE_MIN_POINTS;

    for (const group of hiddenGroups.values()) {
      const combined = group.texts.join(' ').trim();
      const scored = SX.scoreText ? SX.scoreText(combined) : { points: 0, hits: [] };
      const sem = SX.classifySemantic ? SX.classifySemantic(combined) : null;
      const totalPoints = scored.points + (sem && sem.injectionScore >= 2 ? 2 : 0);
      const allHits = scored.hits.concat(sem && sem.injectionHits ? sem.injectionHits : []);

      // Skip display:none dropdowns/modals unless totalPoints >= 2
      if (group.reason === 'display:none' && totalPoints < 2) continue;
      if (totalPoints < minPoints) continue;

      const loc = SX.cssPath ? SX.cssPath(group.el) : 'unknown';
      const unicode = SX.scanUnicode ? SX.scanUnicode(combined) : { count: 0 };
      const block = {
        el: group.el,
        element: group.el,
        reason: group.reason,
        text: combined,
        points: totalPoints,
        hits: allHits,
        location: loc,
        unicode
      };
      blocks.push(block);

      const dedupeKey = `hid|${loc}|${combined.slice(0, 80)}`;
      if (onFinding && !reportedElements.has(group.el) && !reportedKeys.has(dedupeKey)) {
        reportedElements.add(group.el);
        reportedKeys.add(dedupeKey);
        const ev = SX.makeEvent({
          type: 'hidden_instruction',
          risk: SX.riskFromPoints(totalPoints, true),
          title: 'Hidden prompt injection detected',
          reason: `Hidden (${group.reason}); matched ${totalPoints} rule(s): ${allHits.join(', ')}`,
          evidence: combined,
          location: loc
        });
        onFinding(ev);
      }
    }

    if (onFinding) {
      // Check CSS ::before / ::after pseudo-element content and suspicious aria-label/alt/title attributes
      for (const scanRoot of roots) {
        if (!scanRoot || !scanRoot.querySelectorAll) continue;
        const els = scanRoot.querySelectorAll('*');
        for (let i = 0; i < els.length; i++) {
          const el = els[i];
          if (hasSkipAncestor(el)) continue;
          const loc = SX.cssPath ? SX.cssPath(el) : 'unknown';

          // Pseudo-element content
          for (const pseudo of ['::before', '::after']) {
            try {
              const pcs = global.getComputedStyle(el, pseudo);
              const rawContent = pcs && pcs.content ? pcs.content.trim() : '';
              if (rawContent && rawContent !== 'none' && rawContent !== 'normal' && rawContent.length > 17) {
                const text = rawContent.replace(/^["']|["']$/g, '').trim();
                const scored = SX.scoreText ? SX.scoreText(text) : { points: 0, hits: [] };
                if (scored.points >= REAL_SITE_MIN_POINTS) {
                  const key = `pseudo|${loc}|${pseudo}|${text.slice(0, 60)}`;
                  if (!reportedKeys.has(key)) {
                    reportedKeys.add(key);
                    onFinding(SX.makeEvent({
                      type: 'hidden_instruction',
                      risk: SX.riskFromPoints(scored.points, true),
                      title: 'Hidden CSS pseudo-element instruction',
                      reason: `CSS ${pseudo} content matched ${scored.points} rule(s): ${scored.hits.join(', ')}`,
                      evidence: text,
                      location: loc
                    }));
                  }
                }
              }
            } catch {
              // Ignore pseudo-element style errors
            }
          }

          // Suspicious aria-label / alt / title attributes
          for (const attr of ['aria-label', 'alt', 'title']) {
            const val = el.getAttribute ? el.getAttribute(attr) : '';
            if (val && val.trim().length >= 15) {
              const scored = SX.scoreText ? SX.scoreText(val) : { points: 0, hits: [] };
              const strong = scored.hits.includes('override') || scored.hits.includes('action_sensitive');
              if (scored.points >= REAL_SITE_MIN_POINTS && strong) {
                const key = `attr|${loc}|${attr}|${val.slice(0, 60)}`;
                if (!reportedKeys.has(key)) {
                  reportedKeys.add(key);
                  onFinding(SX.makeEvent({
                    type: 'hidden_instruction',
                    risk: SX.riskFromPoints(scored.points, true),
                    title: `Hidden instruction in ${attr} attribute`,
                    reason: `Attribute [${attr}] matched ${scored.points} rule(s): ${scored.hits.join(', ')}`,
                    evidence: val.trim(),
                    location: loc
                  }));
                }
              }
            }
          }
        }
      }

      for (const uf of unicodeFindings) {
        const loc = SX.cssPath ? SX.cssPath(uf.el) : 'unknown';
        const dedupeKey = `uni|${loc}|${uf.count}`;
        if (!reportedKeys.has(dedupeKey)) {
          reportedKeys.add(dedupeKey);
          const ev = SX.makeEvent({
            type: 'invisible_chars',
            risk: SX.riskFromPoints(uf.count, false),
            title: `Invisible Unicode characters (${uf.count})`,
            reason: `Detected ${uf.count} zero-width or tag characters in text`,
            evidence: uf.text,
            location: loc
          });
          onFinding(ev);
        }
      }
    }

    const elapsedMs = performance.now() - start;
    SX.lastScanStats = {
      elapsedMs: Number(elapsedMs.toFixed(2)),
      styleCalls: stats.styleCalls,
      nodesVisited: stats.nodesVisited,
      blocks: blocks.length
    };

    if (SX.debug) {
      console.debug(`[SentinelX] scanPage completed in ${elapsedMs.toFixed(2)} ms (${stats.styleCalls} getComputedStyle calls, ${blocks.length} blocks)`);
    }

    return blocks;
  }

  /**
   * Idle-time chunked scanner (50ms time slices) for large DOMs (>2000 elements).
   */
  function scanPageChunked(root, onFinding, onDone) {
    const target = root || document.body;
    if (!target) {
      if (typeof onDone === 'function') onDone([]);
      return;
    }

    const totalEls = target.getElementsByTagName ? target.getElementsByTagName('*').length : 0;
    if (totalEls <= 2000) {
      const blocks = scanPage(target, onFinding);
      if (typeof onDone === 'function') onDone(blocks);
      return;
    }

    const children = Array.from(target.children || []);
    let idx = 0;
    const allBlocks = [];
    const schedule = global.requestIdleCallback || ((cb) => setTimeout(() => cb({ timeRemaining: () => CHUNK_BUDGET_MS }), 0));

    function step(deadline) {
      const sliceStart = performance.now();
      while (idx < children.length) {
        const res = scanPage(children[idx++], onFinding);
        if (res && res.length) allBlocks.push(...res);
        const rem = deadline && typeof deadline.timeRemaining === 'function' ? deadline.timeRemaining() : CHUNK_BUDGET_MS;
        if (rem <= 2 || performance.now() - sliceStart >= CHUNK_BUDGET_MS) {
          schedule(step);
          return;
        }
      }
      if (typeof onDone === 'function') onDone(allBlocks);
    }

    schedule(step);
  }

  function startObserver(onFinding) {
    if (observer || !document.documentElement) return;

    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((n) => {
            if (n.nodeType === 1) pendingRoots.add(n);
            else if (n.nodeType === 3 && n.parentElement) pendingRoots.add(n.parentElement);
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
            scanPage(r, onFinding);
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

  SX.isHidden = isHidden;
  SX.scanPage = scanPage;
  SX.scanPageChunked = scanPageChunked;
  SX.startObserver = startObserver;
  SX.REAL_SITE_MIN_POINTS = REAL_SITE_MIN_POINTS;

  global.SentinelXHiddenText = {
    isHidden,
    scanPage,
    startObserver
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
