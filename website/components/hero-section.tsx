import Link from "next/link"
import { ArrowDown, ArrowUpRight, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"

export function HeroSection() {
  return (
    <section id="top" className="relative flex min-h-[90svh] scroll-mt-20 items-center overflow-hidden bg-background px-6 pb-20 pt-32">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_72%_45%,oklch(0.65_0.25_25_/_0.12),transparent_42%)]" />
      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-14 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="max-w-3xl">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-card px-4 py-2 font-mono text-xs text-foreground">
            <span className="size-2 rounded-full bg-primary" />
            Manifest V3 <span className="text-muted-foreground">•</span> Zero-Trust Browser Defense
          </div>
          <h1 className="text-balance font-sans text-5xl font-bold leading-[1.06] tracking-tight text-foreground md:text-7xl">
            Stop Prompt Injections &amp; AI Data Leaks <span className="text-primary">Inside the Browser.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground md:text-xl">
            SentinelX is an agentless Chrome extension that defends both sides of the AI browser: catching hidden DOM
            prompt injections and agent hijacks before they execute, and masking secrets or files before they reach
            external LLMs.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="text-base">
              <Link href="/guide">Load Unpacked / Add to Chrome <ArrowUpRight data-icon="inline-end" /></Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="text-base">
              <a href="#simulator">Try Live Threat Simulator <ArrowDown data-icon="inline-end" /></a>
            </Button>
          </div>
          <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-primary" />On-device scanning</span>
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-primary" />Zero form/body logging</span>
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-primary" />Agentic HITL guardrails</span>
          </div>
        </div>
        <div aria-label="SentinelX local browser defense status" className="mx-auto w-full max-w-lg rounded-xl border border-border bg-card p-5 shadow-2xl shadow-primary/10 md:p-7">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10"><img src="/icon.svg" alt="SentinelX" className="size-7" /></div>
              <div><p className="font-mono text-sm font-semibold text-foreground">SENTINELX / LIVE</p><p className="text-xs text-muted-foreground">Browser-native defense</p></div>
            </div>
            <span className="rounded-full border border-primary/40 px-2.5 py-1 font-mono text-[11px] text-primary">ON DEVICE</span>
          </div>
          <div className="mt-5 flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-lg bg-background px-4 py-3"><span className="text-sm text-muted-foreground">DOM inspection</span><span className="font-mono text-xs text-primary">ACTIVE</span></div>
            <div className="flex items-center justify-between rounded-lg bg-background px-4 py-3"><span className="text-sm text-muted-foreground">Request monitoring</span><span className="font-mono text-xs text-primary">ACTIVE</span></div>
            <div className="flex items-center justify-between rounded-lg bg-background px-4 py-3"><span className="text-sm text-muted-foreground">Sensitive data masking</span><span className="font-mono text-xs text-primary">READY</span></div>
          </div>
          <div className="mt-5 border-t border-border pt-4 font-mono text-xs leading-relaxed text-muted-foreground">
            <p><span className="text-primary">●</span> Raw page content stays in this browser</p>
            <p className="mt-1"><span className="text-primary">●</span> Human approval before risky agent actions</p>
          </div>
        </div>
      </div>
    </section>
  )
}
