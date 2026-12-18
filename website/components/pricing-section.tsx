import { Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"

const plans = [
  { name: "Free (Open-Core)", price: "$0", cadence: "/mo", audience: "For developers, researchers, and everyday AI users.", items: ["Full-frame prompt injection & Unicode scanner", "Form tampering & network monitor", "Paste & file-upload secret masking", "What you see vs. AI reads compare"] },
  { name: "Pro", price: "$15", cadence: "/user/mo", audience: "For AI power users, founders, and security engineers.", popular: true, items: ["Everything in Free", "On-device semantic code & doc DLP", "Custom AI host registry & rules", "Agentic HITL approval gates"] },
  { name: "Enterprise", price: "$6", cadence: "/user/mo", note: "Billed annually", audience: "For teams of 100+ seats.", items: ["MDM force-deploy via storage.managed", "Shadow AI discovery dashboard", "OIDC/SAML SSO & SIEM streaming", "SOC 2 & EU AI Act audit exports"] },
]

export function PricingSection() {
  return (
    <section id="pricing" className="scroll-mt-24 bg-card px-6 py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mb-12 text-center"><p className="font-mono text-xs uppercase tracking-[0.2em] text-primary">Plans</p><h2 className="mt-3 text-4xl font-bold text-foreground md:text-5xl">Security that scales with your AI use</h2></div>
        <div className="grid gap-5 lg:grid-cols-3">{plans.map((plan) => <Card key={plan.name} className={`flex flex-col border-border bg-background ${plan.popular ? "ring-1 ring-primary" : ""}`}>
          <CardHeader><div className="flex items-center justify-between gap-3"><CardTitle>{plan.name}</CardTitle>{plan.popular && <span className="rounded-full bg-primary px-3 py-1 font-mono text-[11px] text-primary-foreground">Most Popular</span>}</div><CardDescription>{plan.audience}</CardDescription><div className="pt-3"><span className="text-4xl font-bold text-foreground">{plan.price}</span><span className="text-sm text-muted-foreground">{plan.cadence}</span>{plan.note && <p className="mt-1 text-xs text-muted-foreground">{plan.note}</p>}</div></CardHeader>
          <CardContent className="flex-1"><ul className="flex flex-col gap-3">{plan.items.map((item) => <li key={item} className="flex gap-2 text-sm leading-relaxed text-muted-foreground"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{item}</li>)}</ul></CardContent>
          <CardFooter><Button asChild variant={plan.popular ? "default" : "outline"} className="w-full"><a href="#install">Get started</a></Button></CardFooter>
        </Card>)}</div>
      </div>
    </section>
  )
}
