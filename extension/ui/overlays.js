// Closed Shadow DOM in-page UI overlays for SentinelX
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});
  const HOST_ID = 'sentinelx-overlay-host';
  let shadowRoot = null;
  let activeHighlightBlocks = null;
  let listenersAttached = false;

  function ensureShadowRoot() {
    if (shadowRoot && document.contains(shadowRoot.host)) {
      return shadowRoot;
    }

    const old = document.getElementById(HOST_ID);
    if (old) old.remove();

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.all = 'initial';
    host.style.position = 'fixed';
    host.style.zIndex = '2147483647';
    host.style.top = '0';
    host.style.left = '0';
    host.style.width = '0';
    host.style.height = '0';
    host.style.pointerEvents = 'none';

    (document.documentElement || document.body).appendChild(host);
    shadowRoot = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
      .sx-backdrop {
        position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55);
        display: flex; align-items: center; justify-content: center;
        pointer-events: auto; z-index: 2147483647;
      }
      .sx-modal {
        background: #ffffff; color: #0f172a; border-radius: 12px;
        width: 420px; max-width: calc(100vw - 32px); padding: 22px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3); border: 1px solid #e2e8f0;
      }
      .sx-modal-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
      .sx-shield {
        width: 38px; height: 38px; border-radius: 10px; background: #fee2e2;
        display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      }
      .sx-title { font-size: 16px; font-weight: 700; color: #0f172a; margin: 0; }
      .sx-desc { font-size: 13px; color: #475569; margin: 0 0 14px 0; line-height: 1.45; }
      .sx-domains {
        background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
        padding: 10px 12px; margin-bottom: 18px; font-size: 12px;
      }
      .sx-domain-row { display: flex; justify-content: space-between; gap: 8px; margin: 4px 0; }
      .sx-domain-label { color: #64748b; }
      .sx-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-weight: 600; color: #0f172a; word-break: break-all; }
      .sx-mono.danger { color: #dc2626; }
      .sx-actions { display: flex; justify-content: flex-end; gap: 10px; }
      .sx-btn {
        border: none; border-radius: 8px; padding: 9px 15px; font-size: 13px;
        font-weight: 600; cursor: pointer;
      }
      .sx-btn-primary { background: #dc2626; color: #ffffff; }
      .sx-btn-primary:hover { background: #b91c1c; }
      .sx-btn-secondary { background: #f1f5f9; color: #334155; }
      .sx-btn-secondary:hover { background: #e2e8f0; }

      .sx-paste-bar {
        position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
        background: #0f172a; color: #f8fafc; border-radius: 10px;
        padding: 10px 14px; display: flex; align-items: center; gap: 12px;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35); pointer-events: auto;
        font-size: 13px; max-width: calc(100vw - 32px); z-index: 2147483647;
        border: 1px solid #334155;
      }
      .sx-paste-dot { width: 8px; height: 8px; border-radius: 50%; background: #f59e0b; flex-shrink: 0; }
      .sx-paste-btn-mask { background: #4f46e5; color: #fff; padding: 6px 12px; border-radius: 6px; border: none; font-size: 12px; font-weight: 600; cursor: pointer; }
      .sx-paste-btn-anyway { background: transparent; color: #cbd5e1; padding: 6px 10px; border-radius: 6px; border: 1px solid #475569; font-size: 12px; cursor: pointer; }

      .sx-highlight-box {
        position: fixed; border: 3px solid #dc2626; background: rgba(220, 38, 38, 0.08);
        pointer-events: none; z-index: 2147483646; border-radius: 4px;
      }
      .sx-highlight-label {
        position: absolute; top: -22px; left: -3px; background: #dc2626; color: #fff;
        font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 4px 4px 0 0;
        white-space: nowrap; max-width: 300px; overflow: hidden; text-overflow: ellipsis;
      }
      .sx-hidden-clones {
        position: fixed; top: 14px; right: 14px; display: flex; flex-direction: column;
        gap: 8px; max-width: 340px; pointer-events: auto; z-index: 2147483646;
      }
      .sx-clone-card {
        background: #fef2f2; border: 2px solid #dc2626; border-radius: 8px;
        padding: 8px 10px; color: #0f172a; font-size: 12px;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.15);
      }
      .sx-clone-badge {
        display: inline-block; background: #dc2626; color: #fff; font-size: 10px;
        font-weight: 700; padding: 2px 6px; border-radius: 4px; margin-bottom: 4px;
      }
      .sx-clone-text {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px; color: #7f1d1d; word-break: break-word;
      }
    `;
    shadowRoot.appendChild(style);
    return shadowRoot;
  }

  function showFormWarning({ fromDomain, toDomain, onContinue, onCancel }) {
    const root = ensureShadowRoot();
    const existing = root.querySelector('.sx-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'sx-backdrop';
    backdrop.innerHTML = `
      <div class="sx-modal" role="dialog" aria-modal="true">
        <div class="sx-modal-head">
          <div class="sx-shield">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#dc2626" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
          </div>
          <h2 class="sx-title">This form is sending your data to a different site</h2>
        </div>
        <p class="sx-desc">
          SentinelX paused this submission because the destination domain does not match the current site or original form target.
        </p>
        <div class="sx-domains">
          <div class="sx-domain-row">
            <span class="sx-domain-label">Current site:</span>
            <span class="sx-mono" data-role="from"></span>
          </div>
          <div class="sx-domain-row">
            <span class="sx-domain-label">Destination:</span>
            <span class="sx-mono danger" data-role="to"></span>
          </div>
        </div>
        <div class="sx-actions">
          <button type="button" class="sx-btn sx-btn-secondary" data-act="continue">Continue anyway</button>
          <button type="button" class="sx-btn sx-btn-primary" data-act="cancel">Cancel</button>
        </div>
      </div>
    `;

    backdrop.querySelector('[data-role="from"]').textContent = fromDomain || 'unknown';
    backdrop.querySelector('[data-role="to"]').textContent = toDomain || 'unknown';

    backdrop.querySelector('[data-act="cancel"]').addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      backdrop.remove();
      if (typeof onCancel === 'function') onCancel();
    });

    backdrop.querySelector('[data-act="continue"]').addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      backdrop.remove();
      if (typeof onContinue === 'function') onContinue();
    });

    root.appendChild(backdrop);
  }

  function showPasteWarning({ kind, onMask, onPasteAnyway }) {
    const root = ensureShadowRoot();
    const existing = root.querySelector('.sx-paste-bar');
    if (existing) existing.remove();

    const bar = document.createElement('div');
    bar.className = 'sx-paste-bar';

    const dot = document.createElement('span');
    dot.className = 'sx-paste-dot';

    const msg = document.createElement('span');
    msg.textContent = `This paste looks like it contains ${kind || 'sensitive data'}`;

    const maskBtn = document.createElement('button');
    maskBtn.type = 'button';
    maskBtn.className = 'sx-paste-btn-mask';
    maskBtn.textContent = 'Mask it';
    maskBtn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      bar.remove();
      if (typeof onMask === 'function') onMask();
    });

    const anywayBtn = document.createElement('button');
    anywayBtn.type = 'button';
    anywayBtn.className = 'sx-paste-btn-anyway';
    anywayBtn.textContent = 'Paste anyway';
    anywayBtn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      bar.remove();
      if (typeof onPasteAnyway === 'function') onPasteAnyway();
    });

    bar.append(dot, msg, maskBtn, anywayBtn);
    root.appendChild(bar);
  }

  function renderHighlightBoxes() {
    if (!shadowRoot || !activeHighlightBlocks) return;
    shadowRoot.querySelectorAll('.sx-highlight-box, .sx-hidden-clones').forEach((n) => n.remove());
    if (activeHighlightBlocks.length === 0) return;

    const cloneContainer = document.createElement('div');
    cloneContainer.className = 'sx-hidden-clones';

    activeHighlightBlocks.forEach((b) => {
      const el = b.element || b.el;
      const reason = b.reason || 'hidden threat';
      const rect = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;

      const isVisibleOnScreen =
        rect &&
        rect.width >= 4 &&
        rect.height >= 4 &&
        rect.right > 0 &&
        rect.bottom > 0 &&
        rect.left < global.innerWidth &&
        rect.top < global.innerHeight;

      if (isVisibleOnScreen) {
        const box = document.createElement('div');
        box.className = 'sx-highlight-box';
        box.style.left = rect.left + 'px';
        box.style.top = rect.top + 'px';
        box.style.width = rect.width + 'px';
        box.style.height = rect.height + 'px';

        const label = document.createElement('div');
        label.className = 'sx-highlight-label';
        label.textContent = reason;
        box.appendChild(label);
        shadowRoot.appendChild(box);
      } else {
        const card = document.createElement('div');
        card.className = 'sx-clone-card';

        const badge = document.createElement('div');
        badge.className = 'sx-clone-badge';
        badge.textContent = `Hidden: ${reason}`;

        const text = document.createElement('div');
        text.className = 'sx-clone-text';
        text.textContent = (b.text || '').slice(0, 140);

        card.append(badge, text);
        cloneContainer.appendChild(card);
      }
    });

    if (cloneContainer.children.length > 0) {
      shadowRoot.appendChild(cloneContainer);
    }
  }

  function onReposition() {
    if (activeHighlightBlocks) {
      global.requestAnimationFrame(renderHighlightBoxes);
    }
  }

  function clearHighlights() {
    activeHighlightBlocks = null;
    if (listenersAttached) {
      global.removeEventListener('scroll', onReposition, true);
      global.removeEventListener('resize', onReposition);
      listenersAttached = false;
    }
    if (!shadowRoot) return;
    shadowRoot.querySelectorAll('.sx-highlight-box, .sx-hidden-clones').forEach((n) => n.remove());
  }

  function showHighlightLabels(blocks) {
    ensureShadowRoot();
    activeHighlightBlocks = Array.isArray(blocks) ? blocks : [];
    renderHighlightBoxes();
    if (!listenersAttached && activeHighlightBlocks.length > 0) {
      global.addEventListener('scroll', onReposition, true);
      global.addEventListener('resize', onReposition);
      listenersAttached = true;
    }
  }

  SX.showFormWarning = showFormWarning;
  SX.showPasteWarning = showPasteWarning;
  SX.showHighlightLabels = showHighlightLabels;
  SX.clearHighlights = clearHighlights;

  global.SentinelXOverlays = {
    showFormWarning,
    showPasteWarning,
    showHighlightLabels,
    clearHighlights
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
