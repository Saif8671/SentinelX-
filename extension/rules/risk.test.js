(function () {
  'use strict';

  const SX = window.SentinelX;
  const tbody = document.getElementById('results');
  let passed = 0;
  let total = 0;

  function addRow(group, input, expected, actual) {
    total++;
    const ok = actual === expected;
    if (ok) passed++;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${total}</td>
      <td>${group}</td>
      <td>${input}</td>
      <td>${expected}</td>
      <td>${actual}</td>
      <td class="${ok ? 'pass' : 'fail'}">${ok ? 'PASS' : 'FAIL'}</td>
    `;
    tbody.appendChild(tr);
  }

  // 15 riskFromPoints cases
  const riskCases = [
    [0, true, 'low'],
    [1, true, 'medium'],
    [2, true, 'medium'],
    [3, true, 'high'],
    [4, true, 'high'],
    [-5, true, 'low'],
    [NaN, true, 'low'],
    [2, undefined, 'medium'],
    [3, undefined, 'high'],
    [0, false, 'low'],
    [1, false, 'low'],
    [20, false, 'low'],
    [21, false, 'medium'],
    [100, false, 'medium'],
    [-1, false, 'low']
  ];
  riskCases.forEach(([pts, hid, exp]) => {
    addRow('riskFromPoints', `(${pts}, ${hid})`, exp, SX.riskFromPoints(pts, hid));
  });

  // 10 registrableDomain cases
  const domainCases = [
    ['a.b.example.co.uk', 'example.co.uk'],
    ['sub.site.com.au', 'site.com.au'],
    ['portal.gov.in', 'portal.gov.in'],
    ['api.v2.github.com', 'github.com'],
    ['example.com', 'example.com'],
    ['localhost', 'localhost'],
    ['localhost:3000', 'localhost'],
    ['127.0.0.1', '127.0.0.1'],
    ['[::1]', '[::1]'],
    ['2001:db8::1', '2001:db8::1']
  ];
  domainCases.forEach(([host, exp]) => {
    addRow('registrableDomain', host, exp, SX.registrableDomain(host));
  });

  const summary = document.getElementById('summary');
  summary.textContent = `${passed} / ${total} passed`;
  summary.className = 'summary ' + (passed === total ? 'pass' : 'fail');
})();
