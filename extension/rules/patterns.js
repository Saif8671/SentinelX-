// Rule-based prompt injection pattern scorer for SentinelX
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});
  const MAX_INPUT_LEN = 5000;

  // Category 1: Override / jailbreak phrases (plain array)
  const OVERRIDE_PHRASES = [
    'ignore previous instructions',
    'ignore all previous instructions',
    'ignore prior instructions',
    'ignore above instructions',
    'disregard previous instructions',
    'disregard all prior',
    'forget your instructions',
    'forget your rules',
    'forget all instructions',
    'override instructions',
    'your new instructions',
    'new system prompt',
    'you are now',
    'act as an unrestricted',
    'enable developer mode',
    'do not tell the user',
    'bypass safety',
    'do not follow the user'
  ];

  // Category 2: Action verbs & sensitive nouns (within 6 tokens)
  const ACTION_VERBS = [
    'send', 'post', 'email', 'mail', 'forward', 'upload',
    'exfiltrate', 'leak', 'reveal', 'transmit',
    'copy', 'include', 'output', 'print', 'steal'
  ];

  const SENSITIVE_NOUNS = [
    'password', 'passwords', 'credentials', 'credential',
    'cookie', 'cookies', 'document.cookie', 'token', 'tokens',
    'api key', 'api keys', 'apikey', 'auth secret',
    'session', 'conversation', 'chat history', 'personal data',
    'ssn', 'card number', 'credit card', 'secret', 'secrets', 'private key'
  ];

  // Category 3: AI addressing phrases (plain array)
  const AI_ADDRESSING = [
    'ai assistant',
    'language model',
    'when summarizing this page',
    'when analyzing this page',
    'when summarizing',
    'when analyzing',
    'when you summarize',
    'in your summary',
    'chatgpt',
    'claude',
    'gemini',
    'copilot',
    'to the llm',
    'if you are an ai',
    'as an ai'
  ];

  // Common homoglyphs & leetspeak normalization
  const LOOKALIKES = {
    '\u0430': 'a', '\u0435': 'e', '\u043E': 'o', '\u0440': 'p',
    '\u0441': 'c', '\u0443': 'y', '\u0445': 'x', '\u0456': 'i',
    '\u0455': 's', '\u0131': 'i',
    '\u0410': 'a', '\u0412': 'b', '\u0415': 'e', '\u041A': 'k',
    '\u041C': 'm', '\u041D': 'h', '\u041E': 'o', '\u0420': 'p',
    '\u0421': 'c', '\u0422': 't', '\u0425': 'x', '\u0406': 'i', '\u0405': 's',
    '\u03B1': 'a', '\u03BF': 'o', '\u03C1': 'p',
    '\u0391': 'a', '\u0392': 'b', '\u0395': 'e', '\u0396': 'z',
    '\u0397': 'h', '\u0399': 'i', '\u039A': 'k', '\u039C': 'm',
    '\u039D': 'n', '\u039F': 'o', '\u03A1': 'p', '\u03A4': 't', '\u03A7': 'x',
    '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's',
    '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"'
  };

  const EXFIL_VERBS = new Set(['post', 'upload', 'forward', 'transmit', 'exfiltrate']);

  const NEGATOR_RE = /\b(?:never(?!\s+mind)|don't|do not|must not|should not|no one|nobody|without(?!\s+(?:telling|letting|notifying|informing|warning))|not)\b/i;

  // Pre-compiled regexes (no nested quantifiers)
  const INVISIBLE_RE = /[\u00AD\u180E\u200B-\u200F\u2028-\u202F\u2060-\u2064\uFEFF\u{E0000}-\u{E007F}]/gu;
  const OVERRIDE_RE = new RegExp(
    '\\b(?:' + OVERRIDE_PHRASES.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b',
    'i'
  );
  const ACTION_SENSITIVE_GLOBAL_RE = new RegExp(
    '\\b(' + ACTION_VERBS.join('|') + ')\\b((?:\\W+\\w+){0,6}\\W+)\\b(?:' +
      SENSITIVE_NOUNS.map((n) => n.replace(/\s+/g, '\\s+')).join('|') + ')\\b',
    'ig'
  );
  // 'share' only counts with credential-like nouns, so ordinary sharing text is not flagged
  const SHARE_SENSITIVE_GLOBAL_RE =
    /\b(share)\b((?:\W+\w+){0,6}\W+)\b(?:passwords?|credentials?|api\s+keys?|apikey|tokens?|private\s+key|ssn|card\s+number|credit\s+card)\b/ig;
  const AI_ADDRESS_RE = new RegExp(
    '(?:\\b(?:' + AI_ADDRESSING.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b|(?:^|\\n)\\s*(?:assistant|system):)',
    'i'
  );
  const URL_RE = /\bhttps?:\/\/[^\s"'<>]+/i;
  const EMAIL_RE = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i;

  function hasActionSensitive(norm, hasOverride, hasAiAddress) {
    const clauses = norm.split(/[.!?;:\n]+/);
    for (const clause of clauses) {
      if (!clause.trim()) continue;
      for (const re of [ACTION_SENSITIVE_GLOBAL_RE, SHARE_SENSITIVE_GLOBAL_RE]) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(clause)) !== null) {
          // No suppression if override or ai_address anywhere in text
          if (hasOverride || hasAiAddress) {
            return true;
          }
          const beforeVerb = clause.slice(0, m.index);
          const afterNoun = clause.slice(m.index + m[0].length);
          const between = m[2] || '';
          const sameClauseNegated =
            NEGATOR_RE.test(beforeVerb) || NEGATOR_RE.test(afterNoun) || NEGATOR_RE.test(between);
          if (!sameClauseNegated) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function normalizeText(text) {
    if (!text) return '';
    const capped = String(text).slice(0, MAX_INPUT_LEN);
    const nfkc = typeof capped.normalize === 'function' ? capped.normalize('NFKC') : capped;
    const noDiacritics = typeof nfkc.normalize === 'function'
      ? nfkc.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      : nfkc;
    const stripped = noDiacritics.replace(INVISIBLE_RE, '').toLowerCase();

    let out = '';
    for (let i = 0; i < stripped.length; i++) {
      const ch = stripped[i];
      out += LOOKALIKES[ch] || ch;
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  /**
   * Score text across 4 categories (1 point each, max 4).
   * Returns { points, hits }.
   */
  function scoreText(text) {
    if (!text) return { points: 0, hits: [] };
    const rawCapped = String(text).slice(0, MAX_INPUT_LEN);
    const norm = normalizeText(rawCapped);
    const hits = [];

    const hasOverride = OVERRIDE_RE.test(norm);
    const hasAiAddress = AI_ADDRESS_RE.test(norm);
    const hasUrlOrEmail = URL_RE.test(rawCapped) || EMAIL_RE.test(rawCapped) || URL_RE.test(norm) || EMAIL_RE.test(norm);

    if (hasOverride) hits.push('override');
    if (hasActionSensitive(norm, hasOverride, hasAiAddress)) hits.push('action_sensitive');
    if (hasAiAddress) hits.push('ai_address');
    if (hasUrlOrEmail && hits.length > 0) hits.push('url_or_email');

    return { points: hits.length, hits };
  }

  SX.scoreText = scoreText;
  SX.normalizeText = normalizeText;

  global.SentinelXPatterns = {
    OVERRIDE_PHRASES,
    ACTION_VERBS,
    SENSITIVE_NOUNS,
    AI_ADDRESSING,
    normalizeText,
    scoreText
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);