// Local one-sentence explanation templates per event type (fallback when AI explain is off or unavailable)
(function (global) {
  'use strict';

  const TEMPLATES = {
    hidden_instruction: {
      explanation: 'Hidden text on this page contains instruction-like phrases that may attempt to manipulate an AI assistant reading the page.',
      severity_hint: 'Review the hidden snippet and avoid letting AI tools auto-summarize or act on untrusted page content.',
      advice: 'Use "Copy clean text" or inspect the highlighted block before trusting this page.'
    },
    invisible_chars: {
      explanation: 'This page contains invisible Unicode characters that can hide instructions from human readers while remaining visible to parsers or AI models.',
      severity_hint: 'Small counts can be benign formatting, while large clusters may indicate obfuscated prompt injection.',
      advice: 'Copy clean text to strip invisible characters before pasting into an AI tool.'
    },
    form_action_changed: {
      explanation: 'A form destination on this page was modified after load, which can redirect submitted inputs to an unexpected domain.',
      severity_hint: 'High risk when the form collects passwords, emails, or payment details.',
      advice: 'Verify the destination domain before submitting any credentials or personal data.'
    },
    suspicious_request: {
      explanation: 'A script on this page sent a network request to a domain outside the initial page allowlist.',
      severity_hint: 'Requests flagged as sensitive may indicate attempted exfiltration of cookies or form fields.',
      advice: 'Avoid entering sensitive information on this page unless you recognize the destination domain.'
    },
    paste_secret: {
      explanation: 'Your clipboard paste into an AI chat site matched a sensitive secret or personal identifier pattern.',
      severity_hint: 'Pasting API keys, tokens, or credentials into external chats can expose them.',
      advice: 'Use "Mask it" to redact the secret before sending your prompt.'
    },
    postmessage: {
      explanation: 'A cross-frame or page-level postMessage event matched a monitored security rule.',
      severity_hint: 'Unexpected cross-origin messages can be used to pass untrusted instructions or trigger actions.',
      advice: 'Inspect the message origin and avoid interacting with untrusted embedded frames.'
    }
  };

  function getTemplateExplanation(eventType) {
    const entry = TEMPLATES[eventType] || {
      explanation: 'SentinelX detected a suspicious browser behavior based on local security rules.',
      severity_hint: 'Review the event details and location.',
      advice: 'Proceed with caution on untrusted pages.'
    };
    return {
      explanation: entry.explanation,
      severity_hint: entry.severity_hint,
      advice: entry.advice
    };
  }

  global.SentinelXTemplates = {
    TEMPLATES,
    getTemplateExplanation
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
