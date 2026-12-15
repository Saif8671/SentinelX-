// Invisible Unicode character scanner for SentinelX
(function (global) {
  'use strict';

  const INVISIBLE_RE = /[\u200B\u200C\u200D\u2060\uFEFF\u{E0000}-\u{E007F}]/gu;

  /**
   * Count invisible characters: U+200B, U+200C, U+200D, U+2060, U+FEFF, and U+E0000-U+E007F.
   * Returns { count, types }.
   */
  function scanUnicode(text) {
    if (!text) {
      return { count: 0, types: {} };
    }

    const types = {};
    let count = 0;
    const matches = String(text).match(INVISIBLE_RE);
    if (matches) {
      count = matches.length;
      for (let i = 0; i < matches.length; i++) {
        const cp = matches[i].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
        const key = 'U+' + cp;
        types[key] = (types[key] || 0) + 1;
      }
    }

    return { count, types };
  }

  global.SentinelXUnicode = {
    scanUnicode
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
