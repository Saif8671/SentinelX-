import Link from "next/link"
import { ArrowLeft, CheckCircle2, ShieldCheck, Terminal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function SetupGuidePage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-28">
      <Button asChild variant="ghost" size="sm" className="mb-6">
        <Link href="/">
          <ArrowLeft data-icon="inline-start" />
          Back to SentinelX
        </Link>
      </Button>

      <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Documentation</p>
      <h1 className="mt-3 text-4xl font-bold text-foreground md:text-5xl">SentinelX Setup Guide</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Get the Manifest V3 Chrome extension, local attack test pages, and optional FastAPI + Groq backend running in under 2 minutes.
      </p>

      <div className="mt-10 grid gap-6">
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" />
              1. Load the Chrome Extension
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>1. Clone the repository: <code className="rounded bg-background px-1.5 py-0.5 font-mono text-foreground">git clone https://github.com/Saif8671/SentinelX-.git</code></p>
            <p>2. Open Google Chrome and navigate to <code className="rounded bg-background px-1.5 py-0.5 font-mono text-foreground">chrome://extensions</code>.</p>
            <p>3. Enable <strong className="text-foreground">Developer mode</strong> in the top-right corner.</p>
            <p>4. Click <strong className="text-foreground">Load unpacked</strong> and select the repository&apos;s <code className="rounded bg-background px-1.5 py-0.5 font-mono text-foreground">extension/</code> folder.</p>
            <p>5. Pin <strong className="text-foreground">SentinelX</strong> to your Chrome toolbar so the score badge is visible.</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Terminal className="size-5 text-primary" />
              2. Start the Local Attack &amp; Control Test Server
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <pre className="overflow-x-auto rounded-lg border border-border bg-background p-4 font-mono text-xs text-foreground">
{`node test-pages/server.js`}
            </pre>
            <ul className="space-y-2 pt-1">
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /><span><code className="font-mono text-foreground">http://localhost:3000/page-c-clean.html</code> — Clean control page (empty badge, score 100).</span></li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /><span><code className="font-mono text-foreground">http://localhost:3000/page-a-hidden.html</code> — Hidden DOM prompt injection &amp; invisible Unicode test (Compare + Highlight + Copy clean text).</span></li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /><span><code className="font-mono text-foreground">http://localhost:3000/page-b-form.html</code> — Form action tampering &amp; exfiltration to port 9999 with Shadow DOM modal.</span></li>
            </ul>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle>3. Optional: Run the FastAPI + Groq Explanation Backend</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>Required only if you enable <strong className="text-foreground">Allow AI explanations</strong> in the extension Settings (otherwise local templates are used).</p>
            <pre className="overflow-x-auto rounded-lg border border-border bg-background p-4 font-mono text-xs text-foreground">
{`cd backend
python -m venv .venv
.venv\\Scripts\\activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000`}
            </pre>
            <p>Configure <code className="font-mono text-foreground">SENTINELX_API_KEY</code> and your Groq/OpenAI <code className="font-mono text-foreground">LLM_API_KEY</code> in <code className="font-mono text-foreground">backend/.env</code>.</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle>4. Run Automated Tests</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <pre className="overflow-x-auto rounded-lg border border-border bg-background p-4 font-mono text-xs text-foreground">
{`node tests/export.test.js
node tests/chunked.test.js`}
            </pre>
            <p>Browser unit tests are available at <code className="font-mono text-foreground">extension/rules/patterns.test.html</code>, <code className="font-mono text-foreground">extension/rules/risk.test.html</code>, and <code className="font-mono text-foreground">tests/paste.test.html</code>.</p>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
