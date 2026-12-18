import { Bot, Braces, Eye, FileWarning, Network, ShieldCheck } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

const features = [
  { title: "Full-Frame DOM & Unicode Scanner", description: "Detects hidden text (display:none, scale(0)), CSS ::before/::after, same-color ink, and Unicode tag chars across all frames and Shadow DOMs.", icon: Eye },
  { title: "Unspoofable Network Guard", description: "Service-worker webRequest and declarativeNetRequest enforcement catches fetch, XHR, WebSockets, beacons, and query-string leaks with Warn/Block/Redact policies.", icon: Network },
  { title: "Universal GenAI & File DLP", description: "Monitors AI SaaS apps and LLM API endpoints, masking API keys, PII, and sensitive file uploads (.env, .pem, CSVs) before they leave your tab.", icon: FileWarning },
  { title: "On-Device Semantic Classifier", description: "Zero-dependency local semantic scorer catches paraphrased prompt injections and proprietary source code or SQL leaks without sending raw text to the cloud.", icon: Braces },
  { title: "Agentic \"Rule of Two\" Gate", description: "Detects synthetic agent clicks (isTrusted === false) and enforces Human-in-the-Loop approval before an agent submits forms or grants OAuth after reading untrusted DOM.", icon: Bot },
  { title: "Extension Risk Auditor", description: "Inventories installed browser extensions via chrome.management and flags over-privileged combinations like <all_urls> + cookies.", icon: ShieldCheck },
]

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-24 bg-background px-6 py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-16 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Layered defense</p>
          <h2 className="mt-3 text-balance text-4xl font-bold text-foreground md:text-5xl">Full-Spectrum Browser AI Defense</h2>
          <p className="mx-auto mt-5 max-w-3xl text-lg leading-relaxed text-muted-foreground">Built for developers, security teams, and organizations adopting AI browsers without migrating off Chrome.</p>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map(({ title, description, icon: Icon }) => (
            <Card key={title} className="border-border bg-card transition-colors hover:border-primary/50">
              <CardHeader><div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary/15 text-primary"><Icon className="size-5" /></div><CardTitle className="text-xl font-bold text-card-foreground">{title}</CardTitle></CardHeader>
              <CardContent><CardDescription className="text-sm leading-relaxed text-muted-foreground">{description}</CardDescription></CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
