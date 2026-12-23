import { useState } from 'react'
import { FileCheck2 } from 'lucide-react'
import { useContent } from '../data/ContentContext'
import { useReveal } from '../hooks/useReveal'
import { Tilt3D } from './Tilt3D'

export function ProcessSection() {
  const { process } = useContent()
  const [activeIndex, setActiveIndex] = useState(0)
  const activeStep = process.steps[activeIndex] ?? process.steps[0]
  const { ref, visible } = useReveal()

  return (
    <section className="gloss-surface-pearl py-24 sm:py-32">
      <div
        ref={ref}
        className={`reveal-block mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-8 ${
          visible ? 'is-visible' : ''
        }`}
      >
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[13px] font-semibold tracking-wide text-[#0071E3] uppercase">
            {process.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl sm:leading-[1.08]">
            {process.title}
          </h2>
        </div>

        {/* Apple-style segmented step bar */}
        <div
          className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          role="tablist"
          aria-label="Этапы внедрения"
        >
          {process.steps.map((step, index) => {
            const isActive = index === activeIndex
            return (
              <button
                key={step.number}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveIndex(index)}
                className={`rounded-[28px] p-5 text-left transition-all ${
                  isActive
                    ? 'gloss-card-dark text-white'
                    : 'gloss-card text-[#1D1D1F] hover:-translate-y-1'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`font-semibold ${
                      isActive ? 'text-[#2997FF]' : 'text-[#6E6E73]'
                    }`}
                  >
                    {process.stagePrefix} {step.number}
                  </span>
                  <span className={isActive ? 'text-white/60' : 'text-[#6E6E73]'}>
                    {step.duration}
                  </span>
                </div>
                <div className="mt-2.5 text-[17px] font-semibold tracking-tight">
                  {step.title}
                </div>
              </button>
            )
          })}
        </div>

        {/* Focused single detail panel */}
        <Tilt3D
          key={activeStep.number}
          maxTilt={3.8}
          className="gloss-card animate-fade-in mt-6 rounded-[36px] p-7 sm:p-10"
        >
          <div className="grid gap-8 md:grid-cols-12 md:items-center">
            <div className="md:col-span-7">
              <div className="text-xs font-semibold text-[#0071E3]">
                {process.stagePrefix} {activeStep.number} · {activeStep.duration}
              </div>
              <h3 className="mt-2 text-2xl font-semibold tracking-tight text-[#1D1D1F] sm:text-3xl">
                {activeStep.title}
              </h3>
              <p className="mt-3 text-[16px] leading-relaxed text-[#6E6E73]">
                {activeStep.summary}
              </p>
            </div>

            <div className="gloss-pill-surface rounded-[24px] p-6 md:col-span-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0071E3]">
                <FileCheck2 className="h-4 w-4" />
                {process.resultLabel}
              </div>
              <p className="mt-2 text-[15px] font-medium leading-relaxed text-[#1D1D1F]">
                {activeStep.deliverable}
              </p>
            </div>
          </div>
        </Tilt3D>
      </div>
    </section>
  )
}
