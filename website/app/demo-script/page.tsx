import Link from "next/link"
import { ArrowLeft, PlayCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const steps = [
  {
    title: "1. Clean Baseline (page-c-clean.html)",
    detail: "Show the empty toolbar badge and score 100 in the popup. SentinelX stays silent on normal pages with zero overhead.",
  },
  {
    title: "2. Hidden Prompt Injection (page-a-hidden.html)",
    detail: "Show the red badge, Timeline events, and the Compare tab ('What you see' vs 'What an AI reads'). Click Highlight threats and Copy clean text.",
  },
  {
    title: "3. Form Tampering & Exfiltration (page-b-form.html)",
    detail: "Wait ~2 seconds for form_action_changed and suspicious_request (localhost:9999). Click Sign In to trigger the Shadow DOM modal; test Cancel vs Continue anyway.",
  },
  {
    title: "4. GenAI Paste & File Upload Guard",
    detail: "Paste a mock sk- API key or upload a .env file on a supported AI chat site to demonstrate instant local detection and [REDACTED] masking.",
  },
  {
    title: "5. Live Threat Simulator & Groq /explain",
    detail: "Use the interactive simulator on the landing page and click Explain with AI to show real-time explanations backed by FastAPI on Render + Groq.",
  },
]

export default function DemoScriptPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-28">
      <Button asChild variant="ghost" size="sm" className="mb-6">
        <Link href="/">
          <ArrowLeft data-icon="inline-start" />
          Back to SentinelX
        </Link>
      </Button>

      <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Presentation</p>
      <h1 className="mt-3 flex items-center gap-3 text-4xl font-bold text-foreground md:text-5xl">
        <PlayCircle className="size-9 text-primary" />
        3-Minute Live Demo Script
      </h1>
      <p className="mt-4 text-lg text-muted-foreground">
        Follow this walkthrough after starting <code className="font-mono text-foreground">node test-pages/server.js</code> and reloading <code className="font-mono text-foreground">extension/</code> in Chrome.
      </p>

      <div className="mt-10 grid gap-4">
        {steps.map((step) => (
          <Card key={step.title} className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-lg">{step.title}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-muted-foreground">
              {step.detail}
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  )
}
