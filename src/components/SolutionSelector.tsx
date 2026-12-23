import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { type SolutionProfile } from '../data/content'
import { useContent } from '../data/ContentContext'
import { useReveal } from '../hooks/useReveal'
import { Tilt3D } from './Tilt3D'

interface SolutionSelectorProps {
  onApplyRecommendation: (summary: string) => void
}

export function SolutionSelector({
  onApplyRecommendation,
}: SolutionSelectorProps) {
  const { selector } = useContent()
  const [selectedRole, setSelectedRole] =
    useState<SolutionProfile['roleId']>('developer')
  const [scale, setScale] = useState<'small' | 'medium' | 'large'>('medium')
  const { ref, visible } = useReveal()

  const profile =
    selector.profiles.find((item) => item.roleId === selectedRole) ??
    selector.profiles[0]
  const effect = profile.effects[scale]
  const scaleObj =
    selector.scales.find((item) => item.id === scale) ?? selector.scales[0]

  return (
    <section
      id="selector"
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
            {selector.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#1D1D1F] sm:text-5xl sm:leading-[1.08]">
            {selector.title}
          </h2>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-12">
          {/* Apple Store-style option tiles */}
          <div className="space-y-8 lg:col-span-5">
            <div>
              <div className="text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
                {selector.step1}
              </div>
              <div className="mt-3 space-y-2.5">
                {selector.profiles.map((item) => {
                  const isActive = item.roleId === selectedRole
                  return (
                    <button
                      key={item.roleId}
                      type="button"
                      onClick={() => setSelectedRole(item.roleId)}
                      className={`flex w-full items-center justify-between rounded-[24px] px-5 py-4 text-left transition-all ${
                        isActive
                          ? 'gloss-card ring-2 ring-[#0071E3]/70'
                          : 'gloss-pill-surface hover:-translate-y-0.5'
                      }`}
                    >
                      <span className="text-[15px] font-medium text-[#1D1D1F]">
                        {item.roleLabel}
                      </span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors ${
                          isActive
                            ? 'bg-[#0071E3] text-white'
                            : 'bg-[#F5F5F7] text-transparent'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
                {selector.step2}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                {selector.scales.map((item) => {
                  const isActive = item.id === scale
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setScale(item.id)}
                      className={`rounded-full px-3 py-3 text-center text-xs font-medium transition-all sm:text-[13px] ${
                        isActive
                          ? 'gloss-btn-dark'
                          : 'gloss-pill-surface text-[#1D1D1F] hover:-translate-y-0.5'
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Sticky summary showcase card */}
          <div className="lg:col-span-7">
            <Tilt3D
              key={`${selectedRole}-${scale}`}
              maxTilt={4.2}
              className="gloss-card animate-fade-in h-full rounded-[36px] p-7 sm:p-10"
            >
              <div className="flex h-full flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-[#F5F5F7] px-3.5 py-1 text-xs font-medium text-[#1D1D1F]">
                    {profile.roleLabel} · {scaleObj.label}
                  </span>
                  <span className="text-xs font-semibold text-[#0071E3]">
                    {selector.optimalLabel}
                  </span>
                </div>

                <p className="mt-4 text-[15px] leading-relaxed text-[#6E6E73]">
                  {profile.summary}
                </p>

                <div className="mt-6">
                  <div className="text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">
                    {selector.recommendedLabel}
                  </div>
                  <ul className="mt-3 space-y-2.5">
                    {profile.recommendedServices.map((serviceName) => (
                      <li
                        key={serviceName}
                        className="flex items-center gap-3 rounded-2xl bg-[#F5F5F7] px-4 py-3 text-[14px] font-medium text-[#1D1D1F]"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0071E3] text-white">
                          <Check className="h-3 w-3" />
                        </span>
                        <span>{serviceName}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Visual efficiency indicator bar */}
                <div className="mt-6 rounded-2xl bg-[#F5F5F7] p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#6E6E73]">
                      {selector.indexLabel}
                    </span>
                    <span className="font-semibold text-[#1D1D1F]">
                      {scaleObj.score}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-black/[0.06]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0071E3] to-[#5AC8FA] transition-all duration-700"
                      style={{ width: `${scaleObj.score}%` }}
                    />
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-[#F5F5F7] p-4">
                    <div className="text-[11px] text-[#6E6E73]">{selector.effectLabels.timeline}</div>
                    <div className="mt-1 text-sm font-semibold text-[#1D1D1F] sm:text-base">
                      {effect.timeline}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F5F5F7] p-4">
                    <div className="text-[11px] text-[#6E6E73]">{selector.effectLabels.savings}</div>
                    <div className="mt-1 text-sm font-semibold text-[#0071E3] sm:text-base">
                      {effect.savings}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F5F5F7] p-4">
                    <div className="text-[11px] text-[#6E6E73]">{selector.effectLabels.scheduleGain}</div>
                    <div className="mt-1 text-sm font-semibold text-[#1D1D1F] sm:text-base">
                      {effect.scheduleGain}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-black/[0.06] pt-6">
                <span className="text-xs text-[#6E6E73]">
                  {selector.footnote}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onApplyRecommendation(
                      `Конфигурация: ${profile.roleLabel} (${scaleObj.label})`,
                    )
                  }
                  className="gloss-btn-primary group inline-flex items-center gap-1.5 px-7 py-3 text-sm font-medium"
                >
                  <span>{selector.cta}</span>
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>
              </div>
            </Tilt3D>
          </div>
        </div>
      </div>
    </section>
  )
}
