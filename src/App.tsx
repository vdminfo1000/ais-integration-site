import { useState } from 'react'
import { Navbar } from './components/Navbar'
import { HeroInteractive } from './components/HeroInteractive'
import { AboutSection } from './components/AboutSection'
import { ServicesSection } from './components/ServicesSection'
import { SolutionSelector } from './components/SolutionSelector'
import { ProcessSection } from './components/ProcessSection'
import { CasesSection } from './components/CasesSection'
import { ContactSection } from './components/ContactSection'
import { useContent } from './data/ContentContext'

export function App() {
  const [contactTopic, setContactTopic] = useState('')
  const { nav, footer } = useContent()

  const handleRequestWithTopic = (topic: string) => {
    setContactTopic(topic)
    const contactEl = document.getElementById('contact')
    if (contactEl) {
      contactEl.scrollIntoView({ behavior: 'smooth' })
    }
  }

  return (
    <div className="min-h-screen text-[#1D1D1F]">
      <Navbar />
      <main>
        <HeroInteractive />
        <AboutSection />
        <ServicesSection onSelectServiceForContact={handleRequestWithTopic} />
        <SolutionSelector onApplyRecommendation={handleRequestWithTopic} />
        <ProcessSection />
        <CasesSection />
        <ContactSection preselectedTopic={contactTopic} />
      </main>

      <footer className="gloss-surface-hero border-t border-white/80">
        <div className="mx-auto flex max-w-[1120px] flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-[#6E6E73] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 font-medium text-[#1D1D1F]">
            <img
              src="/logo.png"
              alt={nav.brand}
              className="h-6 w-auto object-contain"
            />
            <span>
              © {new Date().getFullYear()} {nav.brand} · {footer.tagline}
            </span>
          </div>
          <div className="flex items-center gap-6">
            {footer.links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="transition-colors hover:text-[#1D1D1F]"
              >
                {link.label}
              </a>
            ))}
          </div>
        </div>
        <div className="mx-auto max-w-[1120px] border-t border-white/60 px-4 pt-5 pb-2 text-center text-[11px] leading-relaxed text-[#86868B] sm:px-6 lg:px-8">
          <p>
            {footer.requisites.company} · {footer.requisites.inn} ·{' '}
            {footer.requisites.ogrn}
          </p>
          <p>
            Адрес: {footer.requisites.address} · Адрес для корреспонденции:{' '}
            {footer.requisites.postalAddress}
          </p>
          <p>
            E-mail: {footer.requisites.email} · Тел.:{' '}
            {footer.requisites.phone}
          </p>
        </div>
      </footer>
    </div>
  )
}

export default App
