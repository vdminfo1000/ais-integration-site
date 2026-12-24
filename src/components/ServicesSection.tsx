import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BarChart3,
  Box,
  Check,
  ClipboardCheck,
  Clock,
  Cpu,
  Plus,
  Radio,
  Users,
  X,
} from 'lucide-react'
import { type ServiceCategory, type ServiceItem } from '../data/content'
import { useContent } from '../data/ContentContext'
import { useReveal } from '../hooks/useReveal'
import { Tilt3D } from './Tilt3D'

interface ServicesSectionProps {
  onSelectServiceForContact: (serviceTitle: string) => void
}

function getCategoryIcon(category: ServiceItem['category'], id: string) {
  if (id === 'digital-twin') return <Cpu className="h-5 w-5" />
  switch (category) {
    case 'bim':
      return <Box className="h-5 w-5" />
    case 'site':
      return <ClipboardCheck className="h-5 w-5" />
    case 'monitoring':
      return <Radio className="h-5 w-5" />
    case 'analytics':
      return <BarChart3 className="h-5 w-5" />
  }
}

export function ServicesSection({
  onSelectServiceForContact,
}: ServicesSectionProps) {
  const { services } = useContent()
  const [activeCategory, setActiveCategory] = useState<ServiceCategory>('all')
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null)
  const { ref, visible } = useReveal()

  const filteredServices =
    activeCategory === 'all'
      ? services.items
      : services.items.filter((service) => service.category === activeCategory)

  useEffect(() => {
    if (!selectedService) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedService(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [selectedService])

  return (
    <section
      id="services"
      className="scroll-mt-14 bg-black py-24 text-white sm:py-32"
    >
      <div
        ref={ref}
        className={`reveal-block mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-8 ${
          visible ? 'is-visible' : ''
        }`}
      >
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[13px] font-semibold tracking-wide text-[#2997FF] uppercase">
            {services.eyebrow}
          </p>
          <h2 className="text-gradient-light mt-3 text-3xl font-semibold tracking-[-0.03em] sm:text-5xl sm:leading-[1.08]">
            {services.title}
          </h2>
          <p className="mt-4 text-base text-[#A1A1A6] sm:text-[19px]">
            {services.subtitle}
          </p>
        </div>

        {/* Frosted Apple dark pill filters */}
        <div
          className="mt-10 flex flex-wrap justify-center gap-2"
          role="tablist"
          aria-label="Фильтр услуг по направлениям"
        >
          {services.categories.map((category) => {
            const isActive = category.id === activeCategory
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(category.id)}
                className={`rounded-full px-4 py-2 text-[13px] font-medium transition-all ${
                  isActive
                    ? 'bg-white text-[#1D1D1F]'
                    : 'bg-white/[0.08] text-white/75 hover:bg-white/[0.14] hover:text-white'
                }`}
              >
                {category.label}
              </button>
            )
          })}
        </div>

        {/* Apple Pro Dark Bento Grid */}
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredServices.map((service) => (
            <Tilt3D
              key={service.id}
              maxTilt={6.5}
              glareTone="dark"
              className="gloss-card-dark rounded-[34px]"
            >
              <button
                type="button"
                onClick={() => setSelectedService(service)}
                className="group relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[34px] p-7 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2997FF]"
              >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.08] text-[#2997FF] transition-colors group-hover:bg-[#0071E3] group-hover:text-white">
                    {getCategoryIcon(service.category, service.id)}
                  </span>
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white/70 transition-all group-hover:bg-white group-hover:text-[#1D1D1F]">
                    <Plus className="h-4 w-4" />
                  </span>
                </div>

                <div className="mt-5 text-xs font-medium text-[#86868B]">
                  {service.categoryLabel} · {service.timeline}
                </div>

                <h3 className="mt-2 text-xl font-semibold leading-snug tracking-tight text-white">
                  {service.title}
                </h3>

                <p className="mt-2.5 text-[14px] leading-relaxed text-[#A1A1A6]">
                  {service.shortDescription}
                </p>
              </div>

              <div className="mt-7 flex items-baseline justify-between border-t border-white/[0.08] pt-4">
                <div>
                  <span className="text-2xl font-semibold tracking-tight text-white">
                    {service.metric}
                  </span>
                  <span className="ml-2 text-xs text-[#86868B]">
                    {service.metricLabel}
                  </span>
                </div>
              </div>
              </button>
            </Tilt3D>
          ))}
        </div>
      </div>

      {/* Apple-style centered frosted detail sheet modal */}
      {selectedService &&
        createPortal(
          <div
            className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-md"
            onClick={() => setSelectedService(null)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="service-sheet-title"
          >
            <div className="flex min-h-full items-center justify-center p-4 sm:p-6">
              <div
                className="gloss-card animate-modal-sheet my-auto w-full max-w-2xl rounded-[32px] p-6 text-[#1D1D1F] shadow-2xl sm:p-10"
                onClick={(e) => e.stopPropagation()}
              >
            <div className="flex items-start justify-between gap-4">
              <span className="inline-flex rounded-full bg-[#F5F5F7] px-3.5 py-1 text-xs font-semibold text-[#0071E3]">
                {selectedService.categoryLabel}
              </span>
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-[#E8E8ED]"
                aria-label="Закрыть окно"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h3
              id="service-sheet-title"
              className="mt-4 text-2xl font-semibold tracking-tight text-[#1D1D1F] sm:text-3xl"
            >
              {selectedService.title}
            </h3>

            <p className="mt-3 text-[15px] leading-relaxed text-[#6E6E73]">
              {selectedService.shortDescription}
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-[#F5F5F7] p-4">
                <div className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
                  <Clock className="h-3.5 w-3.5 text-[#0071E3]" />
                  {services.labels.launchTime}
                </div>
                <div className="mt-1 text-base font-semibold text-[#1D1D1F]">
                  {selectedService.timeline}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F5F5F7] p-4">
                <div className="text-xs text-[#6E6E73]">{services.labels.targetEffect}</div>
                <div className="mt-1 text-base font-semibold text-[#0071E3]">
                  {selectedService.metric} {selectedService.metricLabel}
                </div>
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
                <Users className="h-3.5 w-3.5 text-[#0071E3]" />
                {services.labels.audience}
              </div>
              <p className="mt-1.5 text-[15px] text-[#1D1D1F]">
                {selectedService.audience}
              </p>
            </div>

            <div className="mt-6">
              <h4 className="text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
                {services.labels.included}
              </h4>
              <ul className="mt-3 space-y-2.5">
                {selectedService.included.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 text-[15px] text-[#1D1D1F]"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0071E3]/10 text-[#0071E3]">
                      <Check className="h-3 w-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 rounded-2xl bg-[#F5F5F7] p-5">
              <div className="text-xs font-semibold text-[#1D1D1F]">
                {services.labels.outcome}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-[#6E6E73]">
                {selectedService.outcome}
              </p>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  const title = selectedService.title
                  setSelectedService(null)
                  onSelectServiceForContact(title)
                }}
                className="gloss-btn-primary flex-1 px-6 py-3.5 text-[15px] font-medium"
              >
                {services.labels.requestCta}
              </button>
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                className="gloss-btn-secondary px-6 py-3.5 text-[15px] font-medium text-[#1D1D1F]"
              >
                {services.labels.close}
              </button>
            </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  )
}
