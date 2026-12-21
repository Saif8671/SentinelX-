// Invisible Unicode character scanner for SentinelX (code-point safe)
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});

  const TRACKED_CODEPOINTS = new Set([
    0x00ad, 0x180e,
    0x200b, 0x200c, 0x200d, 0x200e, 0x200f,
    0x2028, 0x2029, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e,
    0x2060, 0x2061, 0x2062, 0x2063, 0x2064, 0xfeff
  ]);
  const INVISIBLE_RE = /[\u00AD\u180E\u200B-\u200F\u2028-\u202F\u2060-\u2064\uFEFF\u{E0000}-\u{E007F}]/gu;

  function isTrackedInvisible(cp) {
    return TRACKED_CODEPOINTS.has(cp) || (cp >= 0xe0000 && cp <= 0xe007f);
  }

  function stripInvisible(text) {
    if (!text) return '';
    return String(text).replace(INVISIBLE_RE, '');
  }

  /**
   * Count U+200B, U+200C, U+200D, U+2060, U+FEFF, and U+E0000-U+E007F using code points.
   * Returns { count, byCodePoint, stripped }.
   */
  function scanUnicode(text) {
    if (!text) {
      return { count: 0, byCodePoint: {}, stripped: '' };
    }

    const str = String(text);
    const byCodePoint = {};
    let count = 0;
    let stripped = '';

    for (const ch of str) {
      const cp = ch.codePointAt(0);
      if (isTrackedInvisible(cp)) {
        count++;
        const key = 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
        byCodePoint[key] = (byCodePoint[key] || 0) + 1;
      } else {
        stripped += ch;
      }
    }

    return { count, byCodePoint, stripped };
  }

  SX.scanUnicode = scanUnicode;
  SX.stripInvisible = stripInvisible;

  global.SentinelXUnicode = {
    scanUnicode,
    stripInvisible
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
