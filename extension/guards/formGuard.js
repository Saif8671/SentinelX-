// Form tampering and cross-domain submission guard for SentinelX
(function (global) {
  'use strict';

  // Save native submit in isolated world so onContinue can submit cleanly
  const nativeFormSubmit = HTMLFormElement.prototype.submit;
  const formSnapshots = new WeakMap();
  let emitEvent = null;

  function getRegistrableDomain(hostname, hostWithPort) {
    if (!hostname) return '';
    const host = hostname.toLowerCase();
    if (host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) {
      return (hostWithPort || host).toLowerCase();
    }
    const parts = host.split('.');
    if (parts.length <= 2) return host;
    return parts.slice(-2).join('.');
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
      if (/(card|cc-num|cvv|cvc|pan|ssn|secret|token|password)/.test(hint)) {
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
      actionUrl: urlObj ? urlObj.origin + urlObj.pathname : global.location.href,
      domain: urlObj
        ? getRegistrableDomain(urlObj.hostname, urlObj.host)
        : getRegistrableDomain(global.location.hostname, global.location.host),
      sensitive: isFormSensitive(form)
    });
  }

  function snapshotAllForms() {
    const forms = document.querySelectorAll('form');
    forms.forEach(snapshotForm);
  }

  function describeForm(form) {
    if (!form) return 'form';
    let s = 'form';
    if (form.id) s += '#' + form.id;
    else if (form.name) s += '[name="' + form.name + '"]';
    return s;
  }

  function reportActionChange(form, newUrlObj, sourceAttr) {
    if (!emitEvent || !newUrlObj) return;
    const snap = formSnapshots.get(form);
    const sensitive = snap ? snap.sensitive : isFormSensitive(form);
    const newDomain = newUrlObj.host;
    const pageDomain = getRegistrableDomain(global.location.hostname, global.location.host);
    const targetReg = getRegistrableDomain(newUrlObj.hostname, newUrlObj.host);

    // Only flag if destination changed from snapshot or goes to a different registrable domain
    if (snap && snap.domain === targetReg && targetReg === pageDomain) return;

    emitEvent(
      global.SentinelXRisk.makeEvent({
        type: 'form_action_changed',
        risk: sensitive ? 'high' : 'medium',
        title: 'Form destination modified',
        reason: `Form ${sourceAttr} changed to ${newDomain}${sensitive ? ' (sensitive inputs)' : ''}`,
        evidence: `${newUrlObj.origin}${newUrlObj.pathname}`,
        location: describeForm(form)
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
        } else if (m.type === 'attributes') {
          const target = m.target;
          if (!target) continue;
          const attr = m.attributeName;
          if (attr === 'action' && target.tagName === 'FORM') {
            const urlObj = resolveUrl(target.getAttribute('action'));
            reportActionChange(target, urlObj, 'action');
          } else if (attr === 'formaction') {
            const form = target.form || target.closest('form');
            const urlObj = resolveUrl(target.getAttribute('formaction'));
            reportActionChange(form, urlObj, 'formaction');
          }
        }
      }
    });

    obs.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['action', 'formaction']
    });
  }

  function handleSubmit(e) {
    const form = e.target;
    if (!form || form.tagName !== 'FORM') return;

    const submitter = e.submitter;
    const rawDest =
      (submitter && submitter.getAttribute && submitter.getAttribute('formaction')) ||
      form.getAttribute('action') ||
      global.location.href;
    const destUrl = resolveUrl(rawDest);
    if (!destUrl) return;

    const toReg = getRegistrableDomain(destUrl.hostname, destUrl.host);
    const pageReg = getRegistrableDomain(global.location.hostname, global.location.host);
    const snap = formSnapshots.get(form);

    const differsFromSnapshot = snap && snap.domain !== toReg;
    const differsFromPage = pageReg && toReg !== pageReg;

    if (differsFromSnapshot || differsFromPage) {
      e.preventDefault();
      e.stopImmediatePropagation();

      if (emitEvent) {
        const sensitive = snap ? snap.sensitive : isFormSensitive(form);
        emitEvent(
          global.SentinelXRisk.makeEvent({
            type: 'form_action_changed',
            risk: sensitive ? 'high' : 'medium',
            title: 'Cross-domain form submission blocked',
            reason: `Form attempted to submit to ${destUrl.host} instead of ${global.location.host}`,
            evidence: `${destUrl.origin}${destUrl.pathname}`,
            location: describeForm(form)
          })
        );
      }

      if (global.SentinelXOverlays && typeof global.SentinelXOverlays.showFormWarning === 'function') {
        global.SentinelXOverlays.showFormWarning({
          fromDomain: global.location.host || pageReg,
          toDomain: destUrl.host || toReg,
          onContinue: function () {
            nativeFormSubmit.call(form);
          },
          onCancel: function () {
            // Submission cancelled by user
          }
        });
      }
    }
  }

  function handleInjectedFormSubmit(payload) {
    if (!payload || !payload.url) return;
    const destUrl = resolveUrl(payload.url);
    if (!destUrl) return;

    const toReg = getRegistrableDomain(destUrl.hostname, destUrl.host);
    const pageReg = getRegistrableDomain(global.location.hostname, global.location.host);

    if (pageReg && toReg !== pageReg && emitEvent) {
      emitEvent(
        global.SentinelXRisk.makeEvent({
          type: 'form_action_changed',
          risk: payload.sensitive ? 'high' : 'medium',
          title: 'Programmatic cross-domain form submit',
          reason: `form.submit() targeted ${destUrl.host} from ${global.location.host}`,
          evidence: `${destUrl.origin}${destUrl.pathname}`,
          location: 'HTMLFormElement.submit'
        })
      );
    }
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

  global.SentinelXFormGuard = {
    init,
    handleInjectedFormSubmit,
    getRegistrableDomain
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
