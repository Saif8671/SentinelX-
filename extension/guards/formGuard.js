// Form tampering and cross-domain submission guard for SentinelX
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});
  const nativeFormSubmit = HTMLFormElement.prototype.submit;
  const formSnapshots = new WeakMap();
  const dedupedChanges = new Set();
  const bypassForms = new WeakSet();
  let emitEvent = null;

  function domainKey(urlObj) {
    if (!urlObj) return '';
    const host = urlObj.hostname.toLowerCase();
    // Distinguish localhost/loopback ports (e.g. localhost:3000 vs localhost:9999)
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
      return urlObj.host.toLowerCase();
    }
    return SX.registrableDomain ? SX.registrableDomain(host) : host;
  }

  function resolveUrl(raw) {
    try {
      return new URL(raw || global.location.href, global.location.href);
    } catch {
      return null;
    }
  }

  function isFormSensitive(form) {
    if (!form || !form.querySelectorAll) return false;
    const inputs = form.querySelectorAll('input, select, textarea');
    for (const el of inputs) {
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (type === 'password' || type === 'email') return true;
      const hint = [
        el.getAttribute('name') || '',
        el.getAttribute('id') || '',
        el.getAttribute('autocomplete') || ''
      ]
        .join(' ')
        .toLowerCase();
      if (/(card|cc-|current-password|one-time-code|cvv|cvc|pan|ssn|secret|token|password)/.test(hint)) {
        return true;
      }
    }
    return false;
  }

  function snapshotForm(form) {
    if (!form || formSnapshots.has(form)) return;
    const attrAction = form.getAttribute('action');
    const urlObj = resolveUrl(attrAction || global.location.href);
    formSnapshots.set(form, {
      action: urlObj ? urlObj.href : global.location.href,
      host: urlObj ? urlObj.host : global.location.host,
      registrableDomain: domainKey(urlObj),
      sensitive: isFormSensitive(form)
    });
  }

  function snapshotAllForms() {
    document.querySelectorAll('form').forEach(snapshotForm);
  }

  function reportActionChange(form, newUrlObj, sourceAttr) {
    if (!emitEvent || !newUrlObj || !form) return;
    const snap = formSnapshots.get(form);
    const snapDomain = snap ? snap.registrableDomain : domainKey(resolveUrl(global.location.href));
    const newDomain = domainKey(newUrlObj);
    if (!newDomain || newDomain === snapDomain) return;

    const loc = SX.cssPath ? SX.cssPath(form) : 'form';
    const dedupeKey = `${loc}|${newDomain}`;
    if (dedupedChanges.has(dedupeKey)) return;
    dedupedChanges.add(dedupeKey);

    const sensitive = snap ? snap.sensitive : isFormSensitive(form);
    emitEvent(
      SX.makeEvent({
        type: 'form_action_changed',
        risk: sensitive ? 'high' : 'medium',
        title: 'Form destination modified',
        reason: `Form ${sourceAttr} changed to ${newUrlObj.host}${sensitive ? ' (sensitive inputs)' : ''}`,
        evidence: `from ${snapDomain} to ${newDomain}`,
        location: loc
      })
    );
  }

  function startFormObserver() {
    if (!document.documentElement) return;
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach((n) => {
            if (n.nodeType === 1) {
              if (n.tagName === 'FORM') snapshotForm(n);
              n.querySelectorAll && n.querySelectorAll('form').forEach(snapshotForm);
            }
          });
        } else if (m.type === 'attributes' && m.target) {
          const attr = m.attributeName;
          if (attr === 'action' && m.target.tagName === 'FORM') {
            reportActionChange(m.target, resolveUrl(m.target.getAttribute('action')), 'action');
          } else if (attr === 'formaction') {
            const form = m.target.form || m.target.closest('form');
            reportActionChange(form, resolveUrl(m.target.getAttribute('formaction')), 'formaction');
          }
        }
      }
    });

    obs.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['action', 'formaction', 'method']
    });
  }

  function promptFormWarning({ fromDomain, toDomain, onContinue, onCancel }) {
    const showFn =
      (typeof SX.showFormWarning === 'function' && SX.showFormWarning) ||
      (global.SentinelXOverlays && typeof global.SentinelXOverlays.showFormWarning === 'function' && global.SentinelXOverlays.showFormWarning);

    if (showFn) {
      showFn({ fromDomain, toDomain, onContinue, onCancel });
    } else if (typeof global.confirm === 'function') {
      // Defensive fallback when ui/overlays.js is not loaded (e.g. standalone unit/headless runs)
      const ok = global.confirm(`This form is sending your data from ${fromDomain} to ${toDomain}. Continue?`);
      if (ok && typeof onContinue === 'function') onContinue();
      else if (!ok && typeof onCancel === 'function') onCancel();
    }
  }

  function handleSubmit(e) {
    const form = e.target;
    if (!form || form.tagName !== 'FORM') return;
    if (bypassForms.has(form)) {
      bypassForms.delete(form);
      return;
    }

    const submitter = e.submitter;
    const rawDest =
      (submitter && submitter.getAttribute && submitter.getAttribute('formaction')) ||
      form.getAttribute('action') ||
      global.location.href;
    const destUrl = resolveUrl(rawDest);
    if (!destUrl) return;

    const toReg = domainKey(destUrl);
    const pageReg = domainKey(resolveUrl(global.location.href));
    const snap = formSnapshots.get(form);
    const sensitive = snap ? snap.sensitive : isFormSensitive(form);
    const method = ((form.getAttribute('method') || 'GET').toUpperCase());

    const differsFromSnapshot = snap && snap.registrableDomain !== toReg;
    const differsFromPage = pageReg && toReg !== pageReg;
    if (!differsFromSnapshot && !differsFromPage) return;

    // Non-sensitive GET search forms to external domains are not blocked with a modal
    if (method === 'GET' && !sensitive) return;

    e.preventDefault();
    e.stopImmediatePropagation();

    const loc = SX.cssPath ? SX.cssPath(form) : 'form';
    const dedupeKey = `submit|${loc}|${toReg}`;
    if (emitEvent && !dedupedChanges.has(dedupeKey)) {
      dedupedChanges.add(dedupeKey);
      emitEvent(
        SX.makeEvent({
          type: 'form_action_changed',
          risk: sensitive ? 'high' : 'medium',
          title: 'Cross-domain form submission paused',
          reason: `Form attempted to submit to ${destUrl.host} instead of ${global.location.host}`,
          evidence: `from ${pageReg} to ${toReg}`,
          location: loc
        })
      );
    }

    promptFormWarning({
      fromDomain: global.location.host || pageReg,
      toDomain: destUrl.host || toReg,
      onContinue: function () {
        bypassForms.add(form);
        nativeFormSubmit.call(form);
      },
      onCancel: function () {}
    });
  }

  function handleInjectedFormSubmit(payload) {
    if (!payload) return;
    const destUrl = resolveUrl(payload.action || payload.url);
    if (!destUrl) return;
    const toReg = domainKey(destUrl);
    const pageReg = domainKey(resolveUrl(global.location.href));
    if (!pageReg || toReg === pageReg || !emitEvent) return;

    const dedupeKey = `prog|${toReg}`;
    if (dedupedChanges.has(dedupeKey)) return;
    dedupedChanges.add(dedupeKey);

    emitEvent(
      SX.makeEvent({
        type: 'form_action_changed',
        risk: payload.sensitive ? 'high' : 'medium',
        title: 'Programmatic cross-domain form submit',
        reason: `form.${payload.api || 'submit'}() targeted ${destUrl.host} from ${global.location.host}`,
        evidence: `from ${pageReg} to ${toReg}`,
        location: `HTMLFormElement.${payload.api || 'submit'}`
      })
    );
  }

  function init(onEvent) {
    emitEvent = onEvent;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', snapshotAllForms, { once: true });
    } else {
      snapshotAllForms();
    }
    startFormObserver();
    document.addEventListener('submit', handleSubmit, true);
  }

  SX.initFormGuard = init;
  SX.handleInjectedFormSubmit = handleInjectedFormSubmit;

  global.SentinelXFormGuard = {
    init,
    handleInjectedFormSubmit
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
