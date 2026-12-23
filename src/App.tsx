import { useState } from 'react'
import { Navbar } from './components/Navbar'
import { HeroInteractive } from './components/HeroInteractive'
import { AboutSection } from './components/AboutSection'
import { ServicesSection } from './components/ServicesSection'
import { SolutionSelector } from './components/SolutionSelector'
import { ProcessSection } from './components/ProcessSection'
import { CasesSection } from './components/CasesSection'
import { ContactSection } from './components/ContactSection'

export function App() {
  const [contactTopic, setContactTopic] = useState('')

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
              alt="АИС ИНТЕГРАЦИЯ"
              className="h-6 w-auto object-contain"
            />
            <span>
              © {new Date().getFullYear()} АИС ИНТЕГРАЦИЯ · Цифровые решения в строительстве
            </span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#about" className="transition-colors hover:text-[#1D1D1F]">
              О компании
            </a>
            <a href="#services" className="transition-colors hover:text-[#1D1D1F]">
              Услуги
            </a>
            <a href="#selector" className="transition-colors hover:text-[#1D1D1F]">
              Конфигуратор
            </a>
            <a href="#contact" className="transition-colors hover:text-[#1D1D1F]">
              Контакты
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default App
