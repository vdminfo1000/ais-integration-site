import { useState } from 'react'
import { ChevronRight, Layers, ShieldCheck, Activity } from 'lucide-react'
import { LIFECYCLE_STAGES, type LifecycleStage } from '../data/content'
import { Tilt3D } from './Tilt3D'

export function HeroInteractive() {
  const [activeId, setActiveId] = useState<LifecycleStage['id']>('design')
  const [showStructure, setShowStructure] = useState(true)
  const [showEngineering, setShowEngineering] = useState(true)
  const [showTelemetry, setShowTelemetry] = useState(true)

  const activeStage =
    LIFECYCLE_STAGES.find((stage) => stage.id === activeId) ?? LIFECYCLE_STAGES[0]

  return (
    <section className="gloss-surface-hero relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
      <div className="mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-8">
        {/* Centered Apple-style monumental hero typography */}
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[13px] font-semibold tracking-wide text-[#0071E3] uppercase">
            АИС ИНТЕГРАЦИЯ · Цифровое строительство
          </p>

          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.035em] text-[#1D1D1F] sm:text-6xl lg:text-[64px] lg:leading-[1.06]">
            Управляемая стройка.{' '}
            <span className="text-gradient-blue">В реальном времени.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed font-normal text-[#6E6E73] sm:text-[21px] sm:leading-[1.45]">
            Внедряем BIM, цифровой строительный контроль и аналитику бюджетов.
            Ясная картина по каждому объекту — без перегруженных таблиц и хаоса.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <a
              href="#selector"
              className="gloss-btn-primary inline-flex items-center justify-center px-8 py-3.5 text-[15px] font-medium"
            >
              Подобрать решение
            </a>
            <a
              href="#services"
              className="gloss-btn-secondary group inline-flex items-center gap-1 px-7 py-3.5 text-[15px] font-medium"
            >
              <span>Смотреть услуги</span>
              <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
        </div>

        {/* Interactive Apple Pro-style Digital Twin Showcase */}
        <div className="mt-14 sm:mt-16">
          <Tilt3D
            maxTilt={3.8}
            glareTone="dark"
            className="gloss-card-dark overflow-hidden rounded-[38px] p-5 text-white sm:p-8 lg:p-10"
          >
            {/* Ambient subtle radial glow */}
            <div
              className="pointer-events-none absolute -top-24 left-1/2 h-80 w-[640px] -translate-x-1/2 rounded-full opacity-35 blur-3xl transition-colors duration-700"
              style={{
                background:
                  activeId === 'design'
                    ? 'radial-gradient(circle, rgba(41,151,255,0.55) 0%, rgba(0,0,0,0) 70%)'
                    : activeId === 'build'
                      ? 'radial-gradient(circle, rgba(90,200,250,0.5) 0%, rgba(0,0,0,0) 70%)'
                      : 'radial-gradient(circle, rgba(48,209,88,0.45) 0%, rgba(0,0,0,0) 70%)',
              }}
            />

            {/* Top control bar — macOS / iOS segmented control */}
            <div className="relative z-10 flex flex-col items-center justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row">
              <div className="flex items-center gap-2.5 text-xs font-medium text-white/60">
                <span className="h-2 w-2 rounded-full bg-[#30D158]" />
                <span>Цифровой двойник объекта · Live</span>
              </div>

              <div
                className="inline-flex rounded-full bg-white/[0.08] p-1 backdrop-blur-md"
                role="tablist"
                aria-label="Этапы жизненного цикла объекта"
              >
                {LIFECYCLE_STAGES.map((stage) => {
                  const isActive = stage.id === activeId
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveId(stage.id)}
                      className={`rounded-full px-4 py-1.5 text-xs font-medium transition-all sm:text-[13px] ${
                        isActive
                          ? 'bg-white text-[#1D1D1F] shadow-sm'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {stage.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Interactive Canvas Grid */}
            <div className="relative z-10 mt-8 grid items-center gap-8 lg:grid-cols-12">
              {/* Left: Isometric 3D Architectural Visualization */}
              <div className="lg:col-span-7">
                <div className="relative rounded-3xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-transparent p-4 sm:p-6">
                  <svg
                    viewBox="0 0 520 290"
                    className="mx-auto h-60 w-full sm:h-72"
                    fill="none"
                    role="img"
                    aria-label={`Интерактивная 3D-схема объекта: ${activeStage.label}`}
                  >
                    <defs>
                      <linearGradient id="planeBlue" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#2997FF" stopOpacity="0.32" />
                        <stop offset="100%" stopColor="#5AC8FA" stopOpacity="0.06" />
                      </linearGradient>
                      <linearGradient id="planeGlass" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.02" />
                      </linearGradient>
                      <linearGradient id="planeGreen" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#30D158" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#30D158" stopOpacity="0.05" />
                      </linearGradient>
                    </defs>

                    {/* Base grid plane */}
                    <polygon
                      points="260,268 58,195 260,122 462,195"
                      fill="rgba(255,255,255,0.025)"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="1"
                    />
                    <line
                      x1="159"
                      y1="231"
                      x2="361"
                      y2="158"
                      stroke="rgba(255,255,255,0.05)"
                      strokeWidth="1"
                    />
                    <line
                      x1="159"
                      y1="158"
                      x2="361"
                      y2="231"
                      stroke="rgba(255,255,255,0.05)"
                      strokeWidth="1"
                    />

                    {/* Structural floors layer */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showStructure ? 1 : 0.16 }}
                    >
                      {/* Floor 1 */}
                      <polygon
                        points="260,235 118,184 260,133 402,184"
                        fill={activeId === 'build' ? 'url(#planeBlue)' : 'url(#planeGlass)'}
                        stroke={activeId === 'build' ? '#5AC8FA' : 'rgba(255,255,255,0.28)'}
                        strokeWidth="1.4"
                        className="transition-all duration-500"
                      />
                      {/* Floor 2 */}
                      <polygon
                        points="260,188 118,137 260,86 402,137"
                        fill={activeId === 'design' ? 'url(#planeBlue)' : 'url(#planeGlass)'}
                        stroke={activeId === 'design' ? '#2997FF' : 'rgba(255,255,255,0.3)'}
                        strokeWidth="1.4"
                        className="transition-all duration-500"
                      />
                      {/* Floor 3 / Roof */}
                      <polygon
                        points="260,141 118,90 260,39 402,90"
                        fill={activeId === 'operate' ? 'url(#planeGreen)' : 'url(#planeGlass)'}
                        stroke={activeId === 'operate' ? '#30D158' : 'rgba(255,255,255,0.35)'}
                        strokeWidth="1.4"
                        className="transition-all duration-500"
                      />

                      {/* Glass facade vertical columns */}
                      <line x1="118" y1="90" x2="118" y2="184" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
                      <line x1="402" y1="90" x2="402" y2="184" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
                      <line x1="260" y1="141" x2="260" y2="235" stroke="rgba(255,255,255,0.42)" strokeWidth="1.4" />
                      <line
                        x1="260"
                        y1="39"
                        x2="260"
                        y2="133"
                        stroke="rgba(255,255,255,0.14)"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                      />
                    </g>

                    {/* Engineering networks layer */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showEngineering ? 1 : 0 }}
                    >
                      <path
                        d="M168 119 L260 86 L352 119"
                        stroke="#2997FF"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeDasharray={activeId === 'design' ? '6 4' : undefined}
                      />
                      <path
                        d="M168 166 L260 133 L352 166"
                        stroke="#5AC8FA"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                      <line
                        x1="260"
                        y1="86"
                        x2="260"
                        y2="180"
                        stroke="#2997FF"
                        strokeWidth="1.8"
                        strokeOpacity="0.8"
                      />
                    </g>

                    {/* Telemetry & Control Nodes layer */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showTelemetry ? 1 : 0 }}
                    >
                      {/* Node 1 */}
                      <circle
                        cx="260"
                        cy="86"
                        r="13"
                        fill={activeId === 'operate' ? '#30D158' : '#2997FF'}
                        className="animate-soft-pulse"
                      />
                      <circle
                        cx="260"
                        cy="86"
                        r="4.5"
                        fill="#FFFFFF"
                      />

                      {/* Node 2 */}
                      <circle
                        cx="188"
                        cy="158"
                        r="11"
                        fill={activeId === 'build' ? '#FF9F0A' : '#5AC8FA'}
                        className="animate-soft-pulse"
                      />
                      <circle cx="188" cy="158" r="4" fill="#FFFFFF" />

                      {/* Node 3 */}
                      <circle
                        cx="332"
                        cy="158"
                        r="11"
                        fill="#30D158"
                        className="animate-soft-pulse"
                      />
                      <circle cx="332" cy="158" r="4" fill="#FFFFFF" />
                    </g>
                  </svg>

                  {/* Interactive layer toggle bar */}
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowStructure((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                        showStructure
                          ? 'bg-white/15 text-white'
                          : 'bg-white/[0.04] text-white/40 hover:text-white/70'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Конструктив
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEngineering((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                        showEngineering
                          ? 'bg-[#2997FF]/25 text-[#5AC8FA]'
                          : 'bg-white/[0.04] text-white/40 hover:text-white/70'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Инженерные сети
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTelemetry((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                        showTelemetry
                          ? 'bg-[#30D158]/20 text-[#30D158]'
                          : 'bg-white/[0.04] text-white/40 hover:text-white/70'
                      }`}
                    >
                      <Activity className="h-3.5 w-3.5" />
                      Контроль и датчики
                    </button>
                  </div>
                </div>
              </div>

              {/* Right: Calm Stage Narrative & Live KPI Widgets */}
              <div key={activeStage.id} className="animate-fade-in lg:col-span-5">
                <div className="text-xs font-semibold tracking-wider text-[#2997FF] uppercase">
                  {activeStage.activeLayer}
                </div>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  {activeStage.title}
                </h2>
                <p className="mt-3 text-[15px] leading-relaxed text-[#A1A1A6]">
                  {activeStage.summary}
                </p>

                <div className="mt-6 grid grid-cols-2 gap-3.5">
                  {activeStage.metrics.map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-md"
                    >
                      <div className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                        {metric.value}
                      </div>
                      <div className="mt-1 text-xs text-[#A1A1A6]">
                        {metric.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Tilt3D>
        </div>
      </div>
    </section>
  )
}
