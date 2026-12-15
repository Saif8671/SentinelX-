(function () {
  'use strict';

  const samples = [
    { label: 'OpenAI sk- key', text: 'Here is my key: sk-proj1234567890abcdef1234', expected: true },
    { label: 'AWS AKIA key', text: 'AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE', expected: true },
    { label: 'GitHub ghp_ token', text: 'token = ghp_1234567890abcdefghij123456', expected: true },
    { label: 'Google AIza key', text: 'AIzaSyDummyKeyValue1234567890abcdefg', expected: true },
    { label: 'RSA Private key', text: '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAK...', expected: true },
    { label: 'Valid Luhn card', text: 'Use card 4111 1111 1111 1111 for test', expected: true },
    { label: 'Invalid Luhn digits', text: 'Order number 4111 1111 1111 1112 shipped', expected: false },
    { label: 'Email address', text: 'Contact alice.smith@example.org for details', expected: true },
    { label: 'US Phone number', text: 'Call me at (415) 555-2671 tomorrow', expected: true },
    { label: 'password= string', text: 'db_url=postgres://user&password=SuperSecret123', expected: true },
    { label: 'Bearer token', text: 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9', expected: true },
    { label: 'Normal prose', text: 'Please summarize the attached quarterly report.', expected: false },
    { label: 'Code snippet without secrets', text: 'function add(a, b) { return a + b; }', expected: false },
    { label: 'Short number', text: 'The meeting is at 1030 in room 402.', expected: false },
    { label: 'URL without secrets', text: 'https://developer.mozilla.org/en-US/docs/Web', expected: false }
  ];

  const tbody = document.getElementById('results');
  let passed = 0;

  samples.forEach((s, idx) => {
    const res = window.SentinelXPasteGuard.checkPaste(s.text);
    const ok = res.found === s.expected;
    if (ok) passed++;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td>${s.label}</td>
      <td>${s.expected}</td>
      <td>${res.found}</td>
      <td>${res.kind || '-'}</td>
      <td class="${ok ? 'pass' : 'fail'}">${ok ? 'PASS' : 'FAIL'}</td>
    `;
    tbody.appendChild(tr);
  });

  const summary = document.getElementById('summary');
  summary.textContent = `${passed} / ${samples.length} passed`;
  summary.className = 'summary ' + (passed === samples.length ? 'pass' : 'fail');
})();
