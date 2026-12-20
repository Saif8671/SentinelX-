// Shared configuration for SentinelX extension (service worker + content scripts)
(function (global) {
  'use strict';

  const SX = (global.SentinelX = global.SentinelX || {});

  const CONFIG = {
    BACKEND_URL: 'http://localhost:8000',
    KEY_HEADER_NAME: 'X-API-Key',
    API_KEY: 'sentinelx-local-dev-key',
    REQUEST_TIMEOUT_MS: 10000,
    SNIPPET_MAX: 500
  };

  SX.CONFIG = CONFIG;
  global.SentinelXConfig = CONFIG;
})(typeof globalThis !== 'undefined' ? globalThis : self);
