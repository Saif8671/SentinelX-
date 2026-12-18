import { Fingerprint, FileLock2, Route } from "lucide-react"

const principles = [
  { icon: FileLock2, title: "Metadata-Only Events", description: "200-character evidence cap, query and hash stripped from URLs." },
  { icon: Fingerprint, title: "Shadow DOM Isolation", description: "In-page warning modals and highlight overlays cannot be styled or spoofed by host pages." },
  { icon: Route, title: "SPA-Aware Lifecycle", description: "Automatically resets route state on history.pushState navigation." },
]

export function PrivacySection() {
  return (
    <section id="privacy" className="scroll-mt-24 px-6 py-24">
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
        <div><p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Built for trust</p><h2 className="mt-3 text-4xl font-bold text-foreground md:text-5xl">Privacy-First by Architecture</h2><p className="mt-6 text-lg leading-relaxed text-muted-foreground">SentinelX never stores, logs, or transmits form values, passwords, cookies, or request bodies. All scanning runs locally in your browser; optional AI explanations send only a 500-char sanitized snippet.</p></div>
        <div className="flex flex-col gap-3">{principles.map(({ icon: Icon, title, description }) => <article key={title} className="flex gap-4 rounded-lg border border-border bg-card p-5"><div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Icon className="size-5" /></div><div><h3 className="font-semibold text-foreground">{title}</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p></div></article>)}</div>
      </div>
    </section>
  )
}
