import { HeroSection } from "@/components/hero-section"
import { FeaturesSection } from "@/components/features-section"
import { SimulatorSection } from "@/components/simulator-section"
import { PrivacySection } from "@/components/privacy-section"
import { PricingSection } from "@/components/pricing-section"
import { CTASection } from "@/components/cta-section"

export default function HomePage() {
  return (
    <main>
      <HeroSection />
      <FeaturesSection />
      <SimulatorSection />
      <PrivacySection />
      <PricingSection />
      <CTASection />
    </main>
  )
}
