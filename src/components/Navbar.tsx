import { useState } from 'react'
import { Menu, Phone, X } from 'lucide-react'
import { useContent } from '../data/ContentContext'

/** Облако из трёх окружностей: большая по центру, меньшие по бокам. */
function CloudMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="6.8" cy="14.2" r="3.8" />
      <circle cx="17.2" cy="14.2" r="3.8" />
      <circle cx="12" cy="12.8" r="5.2" />
    </svg>
  )
}

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { nav, contact } = useContent()

  return (
    <header className="apple-glass sticky top-0 z-40 border-b border-black/[0.06]">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <a href="#" className="flex items-center gap-2.5 text-[#1D1D1F]">
          <img
            src="/logo.png"
            alt={`Логотип ${nav.brand}`}
            className="h-8 w-auto object-contain"
          />
          <span className="text-[15px] font-semibold tracking-tight">
            {nav.brand}
          </span>
        </a>

        <nav
          className="hidden items-center gap-8 md:flex"
          aria-label="Основная навигация"
        >
          {nav.links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-[13px] font-normal text-[#1D1D1F]/75 transition-colors hover:text-[#1D1D1F]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <a
            href={`tel:${contact.phoneHref}`}
            className="gloss-pill-surface inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold text-[#1D1D1F] transition-all hover:-translate-y-0.5 hover:text-[#0071E3]"
          >
            <Phone className="h-3.5 w-3.5 text-[#0071E3]" />
            <span>{contact.phoneDisplay}</span>
          </a>
          <a
            href="/cloud/"
            title="Рабочее пространство"
            aria-label="Вход в рабочее пространство"
            className="gloss-pill-surface inline-flex h-8 w-8 items-center justify-center rounded-full text-[#0071E3] transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <CloudMark className="h-[18px] w-[18px]" />
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#1D1D1F] transition-colors hover:bg-black/5 md:hidden"
          aria-label={mobileOpen ? 'Закрыть меню' : 'Открыть меню'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-black/[0.06] bg-white/95 px-4 py-4 backdrop-blur-xl md:hidden">
          <nav className="flex flex-col gap-1">
            {nav.links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-[15px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                {link.label}
              </a>
            ))}
            <a
              href="/cloud/"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-full border border-black/10 px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              <CloudMark className="h-4 w-4 text-[#0071E3]" />
              <span>Рабочее пространство</span>
            </a>
            <a
              href={`tel:${contact.phoneHref}`}
              onClick={() => setMobileOpen(false)}
              className="gloss-pill-surface mt-2 inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-[#1D1D1F]"
            >
              <Phone className="h-4 w-4 text-[#0071E3]" />
              <span>{contact.phoneDisplay}</span>
            </a>
          </nav>
        </div>
      )}
    </header>
  )
}
