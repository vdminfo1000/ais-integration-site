import { MapPin } from 'lucide-react'
import { useContent } from '../data/ContentContext'
import { useReveal } from '../hooks/useReveal'
import { Tilt3D } from './Tilt3D'

export function CasesSection() {
  const { cases } = useContent()
  const { ref, visible } = useReveal()

  return (
    <section
      id="cases"
      className="gloss-surface-silk scroll-mt-14 py-24 sm:py-32"
    >
      <div
        ref={ref}
        className={`reveal-block mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-8 ${
          visible ? 'is-visible' : ''
        }`}
      >
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[13px] font-semibold tracking-wide text-[#0071E3] uppercase">
            {cases.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl sm:leading-[1.08]">
            {cases.title}
          </h2>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {cases.items.map((item) => (
            <Tilt3D
              key={item.id}
              maxTilt={6.5}
              className="gloss-card rounded-[34px] p-7"
            >
              <article className="flex h-full flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-[#F5F5F7] px-3 py-1 font-medium text-[#1D1D1F]">
                    {item.tag}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#6E6E73]">
                    <MapPin className="h-3.5 w-3.5" />
                    {item.location}
                  </span>
                </div>

                <h3 className="mt-5 text-xl font-semibold tracking-tight text-[#1D1D1F]">
                  {item.title}
                </h3>

                <div className="mt-4 space-y-2.5 text-[14px] leading-relaxed text-[#6E6E73]">
                  <p>
                    <span className="font-medium text-[#1D1D1F]">{cases.challengeLabel} </span>
                    {item.challenge}
                  </p>
                  <p>
                    <span className="font-medium text-[#1D1D1F]">{cases.solutionLabel} </span>
                    {item.result}
                  </p>
                </div>
              </div>

              <div className="mt-7 rounded-2xl bg-[#F5F5F7] px-5 py-4">
                <div className="text-gradient-blue text-2xl font-semibold tracking-tight">
                  {item.kpiValue}
                </div>
                <div className="mt-0.5 text-xs text-[#6E6E73]">{item.kpiLabel}</div>
              </div>
              </article>
            </Tilt3D>
          ))}
        </div>
      </div>
    </section>
  )
}
