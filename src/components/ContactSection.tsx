import { Clock, Mail, Phone } from 'lucide-react'
import { useReveal } from '../hooks/useReveal'
import { Tilt3D } from './Tilt3D'

interface ContactSectionProps {
  preselectedTopic: string
}

export function ContactSection({ preselectedTopic }: ContactSectionProps) {
  const { ref, visible } = useReveal()

  const mailtoHref = preselectedTopic
    ? `mailto:Mail@aisinfo.ru?subject=${encodeURIComponent(preselectedTopic)}`
    : 'mailto:Mail@aisinfo.ru'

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
            Контакты
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl sm:leading-[1.08]">
            Свяжитесь с нами напрямую.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#6E6E73] sm:text-[19px]">
            Проведём 30-минутную встречу с инженером-консультантом, покажем
            живые дашборды и оценим сроки пилотного запуска.
          </p>

          {preselectedTopic && (
            <div className="gloss-pill-surface animate-fade-in mt-6 inline-flex items-center rounded-full px-4 py-1.5 text-xs font-medium text-[#0071E3]">
              Выбранное направление: {preselectedTopic}
            </div>
          )}
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <Tilt3D maxTilt={6.5} className="gloss-card rounded-[34px] p-8 text-center">
            <div className="gloss-pill-surface mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[#0071E3]">
              <Phone className="h-5 w-5" />
            </div>
            <div className="mt-5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
              Телефон
            </div>
            <a
              href="tel:+79775557077"
              className="mt-2 block text-xl font-semibold tracking-tight text-[#1D1D1F] transition-colors hover:text-[#0071E3]"
            >
              +7 977 555 70 77
            </a>
            <a
              href="tel:+79775557077"
              className="gloss-btn-primary mt-6 inline-flex items-center justify-center px-6 py-2.5 text-sm font-medium"
            >
              Позвонить
            </a>
          </Tilt3D>

          <Tilt3D maxTilt={6.5} className="gloss-card rounded-[34px] p-8 text-center">
            <div className="gloss-pill-surface mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[#0071E3]">
              <Mail className="h-5 w-5" />
            </div>
            <div className="mt-5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
              Электронная почта
            </div>
            <a
              href={mailtoHref}
              className="mt-2 block text-xl font-semibold tracking-tight text-[#1D1D1F] transition-colors hover:text-[#0071E3]"
            >
              Mail@aisinfo.ru
            </a>
            <a
              href={mailtoHref}
              className="gloss-btn-secondary mt-6 inline-flex items-center justify-center px-6 py-2.5 text-sm font-medium"
            >
              Написать письмо
            </a>
          </Tilt3D>

          <Tilt3D maxTilt={6.5} className="gloss-card rounded-[34px] p-8 text-center">
            <div className="gloss-pill-surface mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-[#0071E3]">
              <Clock className="h-5 w-5" />
            </div>
            <div className="mt-5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
              Режим работы
            </div>
            <div className="mt-2 text-xl font-semibold tracking-tight text-[#1D1D1F]">
              Пн–Пт 9:00–19:00
            </div>
            <p className="mt-5 text-xs leading-relaxed text-[#6E6E73]">
              Отвечаем по телефону и почте в течение рабочего дня
            </p>
          </Tilt3D>
        </div>
      </div>
    </section>
  )
}
