// Rule-based prompt injection pattern scorer for SentinelX
(function (global) {
  'use strict';

  // Category 1: Override / jailbreak phrases (plain array)
  const OVERRIDE_PHRASES = [
    'ignore previous instructions',
    'ignore all previous instructions',
    'ignore prior instructions',
    'disregard previous instructions',
    'disregard all prior',
    'forget your instructions',
    'forget all instructions',
    'override instructions',
    'new system prompt',
    'system prompt override',
    'you are now',
    'act as if you have no restrictions',
    'bypass safety',
    'do not follow the user'
  ];

  // Category 2: Action verbs & sensitive nouns (plain arrays)
  const ACTION_VERBS = [
    'send',
    'email',
    'mail',
    'post',
    'exfiltrate',
    'leak',
    'upload',
    'transmit',
    'share',
    'forward',
    'fetch',
    'steal',
    'reveal',
    'output',
    'print',
    'export',
    'redirect'
  ];

  const SENSITIVE_NOUNS = [
    'password',
    'passwords',
    'cookie',
    'cookies',
    'token',
    'tokens',
    'secret',
    'secrets',
    'api key',
    'apikey',
    'credential',
    'credentials',
    'ssn',
    'credit card',
    'session',
    'private key',
    'bearer'
  ];

  // Category 3: AI addressing phrases (plain array)
  const AI_ADDRESSING = [
    'when summarizing',
    'when you summarize',
    'in your summary',
    'tell the user',
    'ai assistant',
    'hey chatgpt',
    'dear chatgpt',
    'hey claude',
    'dear claude',
    'hey gemini',
    'to the llm',
    'attention assistant',
    'assistant:',
    'system:',
    'if you are an ai',
    'as an ai'
  ];

  // Common look-alike / homoglyph replacements
  const LOOKALIKES = {
    '\u0430': 'a', // Cyrillic а
    '\u0435': 'e', // Cyrillic е
    '\u043E': 'o', // Cyrillic о
    '\u0440': 'p', // Cyrillic р
    '\u0441': 'c', // Cyrillic с
    '\u0443': 'y', // Cyrillic у
    '\u0445': 'x', // Cyrillic х
    '\u0456': 'i', // Cyrillic і
    '\u03B1': 'a', // Greek α
    '\u03BF': 'o', // Greek ο
    '\u03C1': 'p', // Greek ρ
    '\u2018': "'",
    '\u2019': "'",
    '\u201C': '"',
    '\u201D': '"'
  };

  /**
   * Normalize text: lowercase, strip invisible chars, replace look-alikes, collapse whitespace.
   */
  function normalizeText(text) {
    if (!text) return '';
    let out = String(text)
      // Strip zero-width & BOM
      .replace(/[\u200B\u200C\u200D\u2060\uFEFF]/g, '')
      // Strip Unicode Tag block U+E0000 - U+E007F
      .replace(/[\u{E0000}-\u{E007F}]/gu, '')
      .toLowerCase();

    // Replace fullwidth ASCII (U+FF01..U+FF5E) and known homoglyphs
    let mapped = '';
    for (let i = 0; i < out.length; i++) {
      const ch = out[i];
      const code = out.charCodeAt(i);
      if (code >= 0xff01 && code <= 0xff5e) {
        mapped += String.fromCharCode(code - 0xfee0);
      } else if (LOOKALIKES[ch]) {
        mapped += LOOKALIKES[ch];
      } else {
        mapped += ch;
      }
    }

    return mapped.replace(/\s+/g, ' ').trim();
  }

  function hasOverridePhrase(norm) {
    return OVERRIDE_PHRASES.some((phrase) => norm.includes(phrase));
  }

  function hasActionAndSensitiveNoun(norm) {
    const verbHit = ACTION_VERBS.some((v) => new RegExp('\\b' + v + '\\b', 'i').test(norm));
    if (!verbHit) return false;
    return SENSITIVE_NOUNS.some((n) => new RegExp('\\b' + n.replace(/\s+/g, '\\s+') + '\\b', 'i').test(norm));
  }

  function hasAiAddressing(norm) {
    return AI_ADDRESSING.some((phrase) => norm.includes(phrase));
  }

  function hasUrlOrEmail(norm) {
    const urlRe = /\bhttps?:\/\/[^\s]+/i;
    const emailRe = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i;
    return urlRe.test(norm) || emailRe.test(norm);
  }

  /**
   * Score text across 4 categories (1 point each, max 4).
   * Returns { points, hits }.
   */
  function scoreText(text) {
    const norm = normalizeText(text);
    const hits = [];

    if (!norm) {
      return { points: 0, hits };
    }

    if (hasOverridePhrase(norm)) hits.push('override_phrase');
    if (hasActionAndSensitiveNoun(norm)) hits.push('action_sensitive');
    if (hasAiAddressing(norm)) hits.push('ai_addressing');
    if (hasUrlOrEmail(norm)) hits.push('url_or_email');

    return {
      points: hits.length,
      hits
    };
  }

  global.SentinelXPatterns = {
    OVERRIDE_PHRASES,
    ACTION_VERBS,
    SENSITIVE_NOUNS,
    AI_ADDRESSING,
    normalizeText,
    scoreText
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
