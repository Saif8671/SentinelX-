# SentinelX Freeze & Submission Checklist

- **Target Freeze Date:** 24 Dec 2026
- **Target Submission Date:** 26 Dec 2026

## Checklist
- [x] Extension icons (`extension/icons/icon16.png`, `icon48.png`, `icon128.png`) generated and wired in `manifest.json`
- [x] `design/` and `demo/` assets populated (`design/brand-tokens.json`, `demo/demo-script.md`)
- [x] Automated unit tests passing (`patterns.test.js` 52/52, `risk.test.js` 25/25, `paste.test.js` 15/15, `export.test.js`, `chunked.test.js`)
- [x] Backend `/explain` endpoint tested (`health`, auth `401`, template fallback `200`)
- [x] Privacy, permission, and cross-owner audits documented (`docs/AUDIT_REPORT.md`)
- [x] False-positive report template created (`docs/FALSE_POSITIVE_TEMPLATE.md`)
- [x] Team roles updated in `README.md`
- [x] Project landing page & live `/api/explain` simulator (`website/app/page.tsx`, `website/app/api/explain/route.ts`)
- [x] Live Chrome smoke test (`docs/smoke-test.md`) and real-site verification (`example.com`, `news.ycombinator.com`, `github.com/Saif8671/SentinelX-`)
- [x] ForgeHacks submission document (`docs/SUBMISSION.md`)
- [ ] Final freeze tag created on `main` (24 Dec 2026)
