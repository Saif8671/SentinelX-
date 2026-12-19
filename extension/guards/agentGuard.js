// Agentic Browser "Rule of Two" Guardrail for SentinelX
// Detects synthetic/automated agent actions on pages with untrusted DOM signals
// and enforces a Human-in-the-Loop (HITL) approval gate before state-changing actions.
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});

  const SENSITIVE_ACTION_RE = /\b(?:authorize|allow|grant|approve|consent|confirm|submit|pay|transfer|send|delete|remove|export)\b/i;
  const SYNTHETIC_BURST_WINDOW_MS = 1000;
  const SYNTHETIC_BURST_LIMIT = 4;

  let emitEvent = null;
  let untrustedDomDetected = false;
  const syntheticTimestamps = [];
  const approvedTargets = new WeakSet();

  function markUntrustedDom() {
    untrustedDomDetected = true;
  }

  function isSensitiveElement(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'FORM') return true;
    const label = [
      el.textContent || '',
      el.getAttribute ? el.getAttribute('aria-label') || '' : '',
      el.getAttribute ? el.getAttribute('value') || '' : '',
      el.getAttribute ? el.getAttribute('type') || '' : ''
    ].join(' ');
    return (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') && SENSITIVE_ACTION_RE.test(label);
  }

  function recordSynthetic(e) {
    if (!e || e.isTrusted !== false) return false;
    const now = Date.now();
    syntheticTimestamps.push(now);
    while (syntheticTimestamps.length && now - syntheticTimestamps[0] > SYNTHETIC_BURST_WINDOW_MS) {
      syntheticTimestamps.shift();
    }
    return true;
  }

  function handleActionEvent(e) {
    const isSynthetic = recordSynthetic(e);
    const burstDetected = syntheticTimestamps.length >= SYNTHETIC_BURST_LIMIT;
    if (!isSynthetic && !burstDetected) return;

    const target = e.target && e.target.closest ? e.target.closest('form, button, a, input') || e.target : e.target;
    if (!target || approvedTargets.has(target)) return;

    // Rule of Two: untrusted DOM content + synthetic state-changing action
    if (!untrustedDomDetected && !isSensitiveElement(target)) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    const loc = SX.cssPath ? SX.cssPath(target) : 'unknown';
    if (emitEvent) {
      emitEvent(SX.makeEvent({
        type: 'form_action_changed',
        risk: 'high',
        title: 'Agentic Rule-of-Two HITL gate triggered',
        reason: `Synthetic ${e.type} (${isSynthetic ? 'isTrusted=false' : 'burst'}) blocked pending human approval`,
        evidence: `Target: ${loc} on ${global.location.hostname}`,
        location: loc
      }));
    }

    const showFn =
      (typeof SX.showFormWarning === 'function' && SX.showFormWarning) ||
      (global.SentinelXOverlays && typeof global.SentinelXOverlays.showFormWarning === 'function' && global.SentinelXOverlays.showFormWarning);

    if (showFn) {
      showFn({
        fromDomain: global.location.host || global.location.hostname || 'current page',
        toDomain: 'Synthetic Agent Action (HITL Gate)',
        onCancel: () => {},
        onContinue: () => {
          approvedTargets.add(target);
          if (target.tagName === 'FORM' && typeof target.submit === 'function') {
            target.submit();
          } else if (typeof target.click === 'function') {
            target.click();
          }
        }
      });
    }
  }

  function init(onEvent) {
    emitEvent = onEvent;
    document.addEventListener('click', handleActionEvent, true);
    document.addEventListener('submit', handleActionEvent, true);
  }

  SX.markUntrustedDom = markUntrustedDom;
  SX.initAgentGuard = init;
})(typeof globalThis !== 'undefined' ? globalThis : self);
