import { ArrowUpRight } from "lucide-react"
import { Button } from "@/components/ui/button"

export function CTASection() {
  return (
    <section id="install" className="scroll-mt-20 border-y border-border bg-background px-6 py-24">
      <div className="mx-auto max-w-4xl text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Get started</p>
        <h2 className="mt-3 text-balance text-4xl font-bold text-foreground md:text-5xl">Try SentinelX in 60 Seconds</h2>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">Load the extension/ folder in chrome://extensions (Developer Mode) and run node test-pages/server.js to test live attacks.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg"><a href="https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world" target="_blank" rel="noreferrer">Read Setup Guide <ArrowUpRight data-icon="inline-end" /></a></Button>
          <Button asChild size="lg" variant="outline"><a href="#simulator">View 3-Min Demo Script</a></Button>
        </div>
      </div>
    </section>
  )
}
