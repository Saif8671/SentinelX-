"use client"

import { useState } from "react"
import { Menu, ShieldCheck, X } from "lucide-react"
import { Button } from "@/components/ui/button"

const links = [
  { label: "Features", href: "#features" },
  { label: "Live Simulator", href: "#simulator" },
  { label: "Privacy", href: "#privacy" },
  { label: "Pricing", href: "#pricing" },
]

export function Navbar() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <nav aria-label="Main navigation" className="fixed inset-x-0 top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <a href="#top" aria-label="SentinelX home" className="flex items-center gap-2 text-xl font-bold text-foreground">
          <ShieldCheck className="size-5 text-primary" />
          <span>Sentinel<span className="text-primary">X</span></span>
        </a>
        <div className="hidden items-center gap-7 md:flex">
          {links.map((link) => <a key={link.href} href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">{link.label}</a>)}
        </div>
        <div className="hidden md:block"><Button asChild size="sm"><a href="#install">Install Extension</a></Button></div>
        <button type="button" aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={isOpen} aria-controls="mobile-navigation" onClick={() => setIsOpen(!isOpen)} className="inline-flex size-10 items-center justify-center rounded-md text-foreground hover:bg-muted md:hidden">
          {isOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {isOpen && <div id="mobile-navigation" className="border-t border-border bg-background px-4 py-4 md:hidden"><div className="flex flex-col gap-2">{links.map((link) => <a key={link.href} href={link.href} onClick={() => setIsOpen(false)} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">{link.label}</a>)}<Button asChild className="mt-2"><a href="#install" onClick={() => setIsOpen(false)}>Install Extension</a></Button></div></div>}
    </nav>
  )
}
