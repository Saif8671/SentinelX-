// Event builder, risk lookup table, CSS path, and registrable domain helpers for SentinelX
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});
  const MAX_EVIDENCE_LEN = 200;

  const VALID_TYPES = new Set([
    'hidden_instruction',
    'invisible_chars',
    'form_action_changed',
    'suspicious_request',
    'paste_secret',
    'postmessage'
  ]);

  const VALID_RISKS = new Set(['low', 'medium', 'high']);

  // Data-driven risk threshold table (Master Guide Section 6)
  const RISK_TABLE = {
    hidden: [
      { min: 3, risk: 'high' },
      { min: 1, risk: 'medium' },
      { min: 0, risk: 'low' }
    ],
    visibleUnicode: [
      { min: 21, risk: 'medium' },
      { min: 0, risk: 'low' }
    ]
  };

  // Embedded multi-part public suffixes (not a full PSL; covers common ccTLD second-level domains)
  const MULTI_PART_SUFFIXES = new Set([
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'net.uk',
    'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au',
    'co.in', 'gov.in', 'nic.in', 'ac.in', 'org.in',
    'com.br', 'org.br', 'gov.br', 'net.br',
    'co.jp', 'or.jp', 'ne.jp', 'ac.jp', 'go.jp',
    'co.nz', 'co.za', 'co.kr', 'com.cn', 'com.sg', 'com.hk', 'com.mx'
  ]);

  function generateId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /**
   * Build and validate a standardized SentinelX event (Master Guide Section 17.1).
   */
  function makeEvent({ type, risk, title, reason, evidence, location }) {
    if (!VALID_TYPES.has(type)) {
      throw new Error(`Invalid SentinelX event type: ${String(type)}`);
    }
    if (!VALID_RISKS.has(risk)) {
      throw new Error(`Invalid SentinelX event risk: ${String(risk)}`);
    }

    const cleanEvidence = String(evidence == null ? '' : evidence)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_EVIDENCE_LEN);

    return {
      id: generateId(),
      type,
      risk,
      title: String(title || 'Security notice'),
      reason: String(reason || ''),
      evidence: cleanEvidence,
      location: String(location || ''),
      time: Date.now()
    };
  }

  /**
   * Data-driven risk lookup from pattern points or invisible character count.
   */
  function riskFromPoints(points, hidden = true) {
    const n = Number.isFinite(Number(points)) ? Math.max(0, Number(points)) : 0;
    const isHidden = hidden === undefined ? true : Boolean(hidden);
    const rules = isHidden ? RISK_TABLE.hidden : RISK_TABLE.visibleUnicode;
    for (const row of rules) {
      if (n >= row.min) return row.risk;
    }
    return 'low';
  }

  /**
   * Short, stable CSS selector for an element (id if present, else tag + nth-of-type, max depth 5).
   */
  function cssPath(el) {
    if (!el || el.nodeType !== 1) return 'unknown';
    const parts = [];
    let cur = el;
    let depth = 0;

    while (cur && cur.nodeType === 1 && depth < 5) {
      const tag = cur.tagName.toLowerCase();
      if (cur.id) {
        parts.unshift(`${tag}#${cur.id}`);
        break;
      }
      let nth = 1;
      let sib = cur.previousElementSibling;
      while (sib) {
        if (sib.tagName === cur.tagName) nth++;
        sib = sib.previousElementSibling;
      }
      const hasSameTagSib =
        nth > 1 ||
        Boolean(
          cur.nextElementSibling &&
            (function () {
              let n = cur.nextElementSibling;
              while (n) {
                if (n.tagName === cur.tagName) return true;
                n = n.nextElementSibling;
              }
              return false;
            })()
        );
      parts.unshift(hasSameTagSib ? `${tag}:nth-of-type(${nth})` : tag);
      if (tag === 'body' || tag === 'html') break;
      cur = cur.parentElement;
      depth++;
    }

    return parts.join(' > ') || 'unknown';
  }

  /**
   * Return eTLD+1 using embedded multi-part public suffixes, with fallback to last 2 labels.
   * Limitation: Not a full Public Suffix List; handles common multi-part ccTLDs, IPs, and localhost.
   */
  function registrableDomain(hostname) {
    if (!hostname) return '';
    let host = String(hostname).trim().toLowerCase();

    // Handle bracketed IPv6 literal e.g. [::1] or [2001:db8::1]
    if (host.startsWith('[')) {
      const end = host.indexOf(']');
      return end !== -1 ? host.slice(0, end + 1) : host;
    }

    // Unbracketed IPv6 (multiple colons)
    if ((host.match(/:/g) || []).length >= 2) {
      return host;
    }

    // Strip optional :port for IPv4 or domain names
    const colonIdx = host.indexOf(':');
    if (colonIdx !== -1) {
      host = host.slice(0, colonIdx);
    }

    if (host === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
      return host;
    }

    const parts = host.split('.').filter(Boolean);
    if (parts.length <= 2) return parts.join('.');

    const lastTwo = parts.slice(-2).join('.');
    if (MULTI_PART_SUFFIXES.has(lastTwo) && parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return lastTwo;
  }

  SX.makeEvent = makeEvent;
  SX.riskFromPoints = riskFromPoints;
  SX.cssPath = cssPath;
  SX.registrableDomain = registrableDomain;
  SX.RISK_TABLE = RISK_TABLE;

  global.SentinelXRisk = {
    makeEvent,
    riskFromPoints,
    cssPath,
    registrableDomain
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
