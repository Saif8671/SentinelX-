// Event builder and risk classification helpers for SentinelX
(function (global) {
  'use strict';

  const MAX_EVIDENCE_LEN = 200;

  function generateId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    // Fallback UUID v4-like generator
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /**
   * Build a standardized SentinelX event object.
   * Trims evidence to 200 characters max.
   */
  function makeEvent({ type, risk, title, reason, evidence, location }) {
    const cleanEvidence = String(evidence == null ? '' : evidence)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_EVIDENCE_LEN);

    return {
      id: generateId(),
      type: type || 'hidden_instruction',
      risk: risk || 'low',
      title: String(title || 'Security notice'),
      reason: String(reason || ''),
      evidence: cleanEvidence,
      location: String(location || ''),
      time: new Date().toISOString()
    };
  }

  /**
   * Compute risk level from pattern points or invisible character count.
   * - Hidden text: 3+ pattern points = 'high', 1-2 = 'medium'
   * - Invisible chars only (hidden === false): 'low' ('medium' if > 20)
   */
  function riskFromPoints(points, hidden = true) {
    if (!hidden) {
      return points > 20 ? 'medium' : 'low';
    }
    if (points >= 3) return 'high';
    if (points >= 1) return 'medium';
    return 'low';
  }

  global.SentinelXRisk = {
    makeEvent,
    riskFromPoints
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
