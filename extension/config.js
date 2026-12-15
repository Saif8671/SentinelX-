// Shared configuration for SentinelX extension (service worker + content scripts)
(function (global) {
  'use strict';

  global.SentinelXConfig = {
    BACKEND_URL: 'http://localhost:8000',
    API_KEY: ''
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
