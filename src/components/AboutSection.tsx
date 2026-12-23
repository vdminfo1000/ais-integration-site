import { COMPANY_METRICS, COMPANY_PRINCIPLES } from '../data/content'
import { useReveal } from '../hooks/useReveal'
import { Tilt3D } from './Tilt3D'

export function AboutSection() {
  const { ref, visible } = useReveal()

  return (
    <section id="about" className="gloss-surface-pearl scroll-mt-14 py-24 sm:py-32">
      <div
        ref={ref}
        className={`reveal-block mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-8 ${
          visible ? 'is-visible' : ''
        }`}
      >
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[13px] font-semibold tracking-wide text-[#0071E3] uppercase">
            О компании
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl sm:leading-[1.08]">
            Прозрачность, встроенная в каждый этап стройки.
          </h2>
          <p className="mt-5 text-base leading-relaxed text-[#6E6E73] sm:text-[19px] sm:leading-[1.5]">
            «АИС ИНТЕГРАЦИЯ» объединяет инженеров строительного контроля,
            BIM-архитекторов и ИТ-разработчиков. Мы создаём простые в работе
            цифровые контуры, которыми ежедневно пользуются на площадке и в офисе.
          </p>
        </div>

        {/* Monumental Apple-style numeric showcase */}
        <div className="mt-14 grid gap-6 sm:grid-cols-3">
          {COMPANY_METRICS.map((item) => (
            <Tilt3D
              key={item.label}
              maxTilt={6.5}
              className="gloss-card rounded-[34px] p-8 text-center"
            >
              <div className="text-gradient-blue text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">
                {item.value}
              </div>
              <div className="mt-2.5 text-sm leading-snug text-[#6E6E73]">
                {item.label}
              </div>
            </Tilt3D>
          ))}
        </div>

        {/* Apple Bento Principle Cards */}
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {COMPANY_PRINCIPLES.map((principle, idx) => (
            <Tilt3D
              key={principle.title}
              maxTilt={6.5}
              className="gloss-card rounded-[34px] p-8"
            >
              <div className="gloss-pill-surface inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-[#1D1D1F]">
                0{idx + 1}
              </div>
              <h3 className="mt-5 text-xl font-semibold tracking-tight text-[#1D1D1F]">
                {principle.title}
              </h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-[#6E6E73]">
                {principle.description}
              </p>
            </Tilt3D>
          ))}
        </div>
      </div>
    </section>
  )
}
