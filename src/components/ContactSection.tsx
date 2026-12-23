import { Clock, Mail, Phone } from 'lucide-react'
import { useContent } from '../data/ContentContext'
import { useReveal } from '../hooks/useReveal'
import { Tilt3D } from './Tilt3D'

interface ContactSectionProps {
  preselectedTopic: string
}

export function ContactSection({ preselectedTopic }: ContactSectionProps) {
  const { ref, visible } = useReveal()
  const { contact } = useContent()

  const mailtoHref = preselectedTopic
    ? `mailto:${contact.email}?subject=${encodeURIComponent(preselectedTopic)}`
    : `mailto:${contact.email}`

  return (
    <section
      id="contact"
      className="gloss-surface-pearl scroll-mt-14 py-24 sm:py-32"
    >
      <div
        ref={ref}
        className={`reveal-block mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-8 ${
          visible ? 'is-visible' : ''
        }`}
      >
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[13px] font-semibold tracking-wide text-[#0071E3] uppercase">
            {contact.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl sm:leading-[1.08]">
            {contact.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#6E6E73] sm:text-[19px]">
            {contact.lead}
          </p>

          {preselectedTopic && (
            <div className="gloss-pill-surface animate-fade-in mt-6 inline-flex items-center rounded-full px-4 py-1.5 text-xs font-medium text-[#0071E3]">
              {contact.selectedTopicLabel} {preselectedTopic}
            </div>
          )}
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <Tilt3D maxTilt={6.5} className="gloss-card rounded-[34px] p-8 text-center">
            <div className="gloss-pill-surface mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[#0071E3]">
              <Phone className="h-5 w-5" />
            </div>
            <div className="mt-5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
              {contact.phoneLabel}
            </div>
            <a
              href={`tel:${contact.phoneHref}`}
              className="mt-2 block text-xl font-semibold tracking-tight text-[#1D1D1F] transition-colors hover:text-[#0071E3]"
            >
              {contact.phoneDisplay}
            </a>
            <a
              href={`tel:${contact.phoneHref}`}
              className="gloss-btn-primary mt-6 inline-flex items-center justify-center px-6 py-2.5 text-sm font-medium"
            >
              {contact.callBtn}
            </a>
          </Tilt3D>

          <Tilt3D maxTilt={6.5} className="gloss-card rounded-[34px] p-8 text-center">
            <div className="gloss-pill-surface mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[#0071E3]">
              <Mail className="h-5 w-5" />
            </div>
            <div className="mt-5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
              {contact.emailLabel}
            </div>
            <a
              href={mailtoHref}
              className="mt-2 block text-xl font-semibold tracking-tight text-[#1D1D1F] transition-colors hover:text-[#0071E3]"
            >
              {contact.email}
            </a>
            <a
              href={mailtoHref}
              className="gloss-btn-secondary mt-6 inline-flex items-center justify-center px-6 py-2.5 text-sm font-medium"
            >
              {contact.writeBtn}
            </a>
          </Tilt3D>

          <Tilt3D maxTilt={6.5} className="gloss-card rounded-[34px] p-8 text-center">
            <div className="gloss-pill-surface mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[#0071E3]">
              <Clock className="h-5 w-5" />
            </div>
            <div className="mt-5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
              {contact.hoursLabel}
            </div>
            <div className="mt-2 text-xl font-semibold tracking-tight text-[#1D1D1F]">
              {contact.hours}
            </div>
            <p className="mt-5 text-xs leading-relaxed text-[#6E6E73]">
              {contact.hoursNote}
            </p>
          </Tilt3D>
        </div>
      </div>
    </section>
  )
}
