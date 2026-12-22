export function Footer() {
  return (
    <footer className="border-t border-border bg-background px-6 py-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <a href="#top" aria-label="SentinelX home" className="flex items-center">
          <img src="/sentinelx-logo.png" alt="SentinelX" className="h-6 w-auto" />
        </a>
        <p className="text-sm text-muted-foreground">SentinelX © 2026 • Saif, Razan, Nabila &amp; Shakir</p>
        <p className="text-sm text-muted-foreground">Privacy-First Browser AI Security</p>
      </div>
    </footer>
  )
}
