# SentinelX Demo Walkthrough (3-Minute Live Pitch)

## Setup Before Demo
1. Start the local test server:
   ```bash
   node test-pages/server.js
   ```
2. (Optional) Start the FastAPI explanation backend:
   ```bash
   cd backend
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```
3. Load/reload `extension/` in `chrome://extensions` with Developer Mode enabled.

## Live Script
1. **Clean Baseline (`http://localhost:3000/page-c-clean.html`)**
   - Show the empty badge and score `100` in the popup.
   - Message: *"On normal pages, SentinelX stays silent with zero performance overhead."*
2. **Hidden Prompt Injection (`http://localhost:3000/page-a-hidden.html`)**
   - Show the red badge, Timeline events, and the **Compare** tab ("What you see" vs "What an AI reads").
   - Click **Highlight threats** to reveal hidden DOM blocks, then **Copy clean text**.
3. **Form Tampering & Exfiltration (`http://localhost:3000/page-b-form.html`)**
   - Wait ~2 seconds for `form_action_changed` and `suspicious_request` (`localhost:9999`).
   - Click **Sign In** to trigger the Shadow DOM modal; demonstrate **Cancel** vs **Continue anyway**.
4. **GenAI Paste & File Guard**
   - Open an AI chat site (or `tests/paste.test.html`) and paste a mock `sk-` key or `.env` file to show instant masking/redaction.
5. **Agentic "Rule of Two" & Semantic Guard**
   - Highlight how SentinelX protects AI browser agents from acting on untrusted DOM instructions without human approval.
