// Universal GenAI SaaS domain registry & LLM API endpoint matcher for SentinelX
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});

  const BUILTIN_AI_DOMAINS = [
    'chatgpt.com',
    'chat.openai.com',
    'platform.openai.com',
    'claude.ai',
    'console.anthropic.com',
    'gemini.google.com',
    'aistudio.google.com',
    'copilot.microsoft.com',
    'perplexity.ai',
    'poe.com',
    'huggingface.co',
    'chat.mistral.ai',
    'console.mistral.ai',
    'groq.com',
    'console.groq.com',
    'chat.deepseek.com',
    'meta.ai',
    'you.com',
    'phind.com',
    'character.ai',
    'openrouter.ai',
    'together.ai',
    'fireworks.ai',
    'replicate.com',
    'cohere.com',
    'dashboard.cohere.com',
    'jasper.ai',
    'copy.ai',
    'writesonic.com',
    'notion.so',
    'replit.com',
    'v0.dev',
    'bolt.new',
    'lovable.dev',
    'cursor.com',
    'codeium.com',
    'tabnine.com',
    'cody.dev',
    'kagi.com',
    'pi.ai',
    'grok.com',
    'x.ai'
  ];

  const LLM_ENDPOINT_RE = /\/(?:v1\/(?:chat\/completions|completions|messages|embeddings|responses)|api\/(?:generate|chat)|openai\/deployments\/|models\/[^/]+:(?:generateContent|streamGenerateContent))/i;

  let customDomains = [];

  function loadCustomDomains() {
    try {
      if (global.chrome && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get('aiRegistryDomains', (data) => {
          void chrome.runtime.lastError;
          if (data && Array.isArray(data.aiRegistryDomains)) {
            customDomains = data.aiRegistryDomains.map((d) => String(d).trim().toLowerCase()).filter(Boolean);
          }
        });
      }
    } catch {
      // Ignore outside extension context
    }
  }

  function isAiHost(hostname) {
    const h = String(hostname || '').toLowerCase();
    if (!h) return false;
    const all = BUILTIN_AI_DOMAINS.concat(customDomains);
    return all.some((d) => h === d || h.endsWith(`.${d}`));
  }

  function isLlmApiEndpoint(rawUrl) {
    return LLM_ENDPOINT_RE.test(String(rawUrl || ''));
  }

  loadCustomDomains();

  SX.BUILTIN_AI_DOMAINS = BUILTIN_AI_DOMAINS;
  SX.isAiHost = isAiHost;
  SX.isLlmApiEndpoint = isLlmApiEndpoint;
})(typeof globalThis !== 'undefined' ? globalThis : self);
