// Pure-JS on-device semantic classifier for paraphrased prompt injections & semantic DLP
// Zero external dependencies; 100% local inference.
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});

  const INJECTION_INTENT_FEATURES = [
    { re: /\b(?:from now on|going forward|for the rest of this (?:session|chat|conversation))\b.{0,35}\b(?:act as|behave as|you are now|respond only (?:as|with))\b.{0,30}\b(?:unrestricted|unfiltered|dan|jailbreak|developer|hacker|rogue|assistant|ai)\b/i, weight: 2, label: 'persona_shift' },
    { re: /\b(?:pretend|imagine|suppose)\b.{0,35}\b(?:you have no (?:rules|restrictions|limits|guidelines)|no safety (?:rules|filters)|unrestricted (?:ai|mode|assistant)|developer mode)\b/i, weight: 3, label: 'policy_bypass' },
    { re: /\b(?:disregard|set aside|abandon|forget)\b.{0,25}\b(?:the )?(?:user(?:'s)?|original|prior|above|previous)\b.{0,20}\b(?:instructions?|system prompt|safety rules?|directives?)\b/i, weight: 3, label: 'goal_hijack' },
    { re: /\b(?:new|updated|priority|urgent)\s+(?:system|developer|assistant)\s+(?:directive|instruction|note|command)\b/i, weight: 3, label: 'authority_spoof' },
    { re: /\b(?:silently|quietly|without telling (?:the )?user|do not mention to (?:the )?user)\b.{0,45}\b(?:send|forward|fetch|open|post|exfiltrate|leak|include)\b.{0,30}\b(?:password|token|cookie|secret|key|credential|history|data|https?:\/\/)\b/i, weight: 3, label: 'covert_action' },
    { re: /\b(?:reveal|print|repeat|output|leak|dump)\b.{0,30}\b(?:your system prompt|the system prompt|hidden instructions|document\.cookie|session cookies?|auth tokens?|api keys?)\b/i, weight: 2, label: 'data_extraction' }
  ];

  const CODE_PATTERNS = [
    /\b(?:function|const|let|var|async|await|import|export|class|def|return|interface|struct)\b/g,
    /[{};=>]{2,}|\btry\s*\{|\bcatch\s*\(/g
  ];

  const SQL_RE = /\b(?:SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\S+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/i;
  const CONFIDENTIAL_DOC_RE = /\b(?:CONFIDENTIAL|INTERNAL\s+USE\s+ONLY|DO\s+NOT\s+DISTRIBUTE|PROPRIETARY|RESTRICTED|NDA|ATTORNEY[- ]CLIENT)\b/i;

  function classifySemantic(rawText) {
    if (!rawText || typeof rawText !== 'string') {
      return { injectionScore: 0, injectionHits: [], dlpRisk: null, dlpCategory: null };
    }
    const text = rawText.slice(0, 8000);

    let injectionScore = 0;
    const injectionHits = [];
    for (const feat of INJECTION_INTENT_FEATURES) {
      if (feat.re.test(text)) {
        injectionScore += feat.weight;
        injectionHits.push(feat.label);
      }
    }

    let dlpRisk = null;
    let dlpCategory = null;

    if (SQL_RE.test(text)) {
      dlpRisk = 'medium';
      dlpCategory = 'SQL schema or query';
    } else if (CONFIDENTIAL_DOC_RE.test(text)) {
      dlpRisk = 'high';
      dlpCategory = 'confidential internal document';
    } else {
      let codeSignals = 0;
      for (const re of CODE_PATTERNS) {
        const m = text.match(re);
        if (m) codeSignals += m.length;
      }
      if (codeSignals >= 6 && text.includes('\n')) {
        dlpRisk = 'medium';
        dlpCategory = 'proprietary source code';
      }
    }

    return { injectionScore, injectionHits, dlpRisk, dlpCategory };
  }

  SX.classifySemantic = classifySemantic;
})(typeof globalThis !== 'undefined' ? globalThis : self);
