import { useState, type ReactNode } from 'react'
import { ChevronRight, Layers, ShieldCheck, Activity } from 'lucide-react'
import { type LifecycleStage } from '../data/content'
import { useContent } from '../data/ContentContext'
import { Tilt3D } from './Tilt3D'

/* ---------- Isometric digital-twin geometry ---------- */

const ISO_X = 38
const ISO_Y = 19
const FLOOR_H = 52
const SLAB_T = 9
const OX = 280
const OY = 198
const GRID = 3 // 3×3 пролёта → 4×4 колонны

type P = [number, number]

function iso(gx: number, gy: number, lv: number): P {
  return [OX + (gx - gy) * ISO_X, OY + (gx + gy) * ISO_Y - lv * FLOOR_H]
}

const pts = (arr: P[]) => arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

/** Монолитная плита перекрытия с толщиной (верхняя грань + две видимые боковые). */
function Slab({
  level,
  topFill,
  topStroke,
  dashed,
}: {
  level: number
  topFill: string
  topStroke: string
  dashed?: boolean
}) {
  const c0 = iso(0, 0, level)
  const c1 = iso(GRID, 0, level)
  const c2 = iso(GRID, GRID, level)
  const c3 = iso(0, GRID, level)
  const c1b: P = [c1[0], c1[1] + SLAB_T]
  const c2b: P = [c2[0], c2[1] + SLAB_T]
  const c3b: P = [c3[0], c3[1] + SLAB_T]
  return (
    <g>
      {/* юго-западная грань */}
      <polygon
        points={pts([c3, c2, c2b, c3b])}
        fill="rgba(8,14,24,0.55)"
        stroke="rgba(255,255,255,0.10)"
        strokeWidth="1"
      />
      {/* юго-восточная грань */}
      <polygon
        points={pts([c1, c2, c2b, c1b])}
        fill="rgba(14,24,40,0.6)"
        stroke="rgba(255,255,255,0.10)"
        strokeWidth="1"
      />
      {/* верхняя грань */}
      <polygon
        points={pts([c0, c1, c2, c3])}
        fill={topFill}
        stroke={topStroke}
        strokeWidth="1.4"
        strokeDasharray={dashed ? '7 5' : undefined}
        className="transition-all duration-500"
      />
    </g>
  )
}

/** Колонны этажа между отметками level → level+1. */
function Columns({ level, dashed }: { level: number; dashed?: boolean }) {
  const nodes: ReactNode[] = []
  for (let gx = 0; gx <= GRID; gx++) {
    for (let gy = 0; gy <= GRID; gy++) {
      const back = gx + gy < GRID // дальние колонны приглушены
      const [x, yTop] = iso(gx, gy, level + 1)
      const [, yBot] = iso(gx, gy, level)
      nodes.push(
        <line
          key={`${gx}-${gy}`}
          x1={x}
          y1={yTop}
          x2={x}
          y2={yBot}
          stroke={back ? 'rgba(190,215,255,0.28)' : 'rgba(205,225,255,0.55)'}
          strokeWidth={back ? 4 : 5}
          strokeLinecap="round"
          strokeDasharray={dashed ? '5 5' : undefined}
        />,
      )
    }
  }
  return <g>{nodes}</g>
}

/** Надстройка (венткамера/лестнично-лифтовой узел) на кровле. */
function Penthouse() {
  const B = 1.35
  const H = 0.45
  const b0 = iso(0, 0, 3)
  const b1 = iso(B, 0, 3)
  const b2 = iso(B, B, 3)
  const b3 = iso(0, B, 3)
  const t0 = iso(0, 0, 3 + H)
  const t1 = iso(B, 0, 3 + H)
  const t2 = iso(B, B, 3 + H)
  const t3 = iso(0, B, 3 + H)
  return (
    <g>
      <polygon points={pts([b3, b2, t2, t3])} fill="rgba(10,18,30,0.6)" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      <polygon points={pts([b1, b2, t2, t1])} fill="rgba(18,30,48,0.65)" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      <polygon points={pts([t0, t1, t2, t3])} fill="rgba(255,255,255,0.13)" stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
      <polygon points={pts([b0, b1, b2, b3])} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="1" />
    </g>
  )
}

/** Подпотолочные трассы инженерных систем этажа. */
function MepRuns({ level, flow }: { level: number; flow: boolean }) {
  const dy = SLAB_T + 7
  const run = (gx: number, gy: number): string => {
    const [x, y] = iso(gx, gy, level)
    return `${x.toFixed(1)},${(y + dy).toFixed(1)}`
  }
  const cls = flow ? 'mep-flow' : undefined
  return (
    <g>
      {/* вентиляция — вдоль оси X */}
      <polyline
        points={`${run(0.15, 1.15)} ${run(2.85, 1.15)}`}
        stroke="#5AC8FA"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
        className={cls}
      />
      {/* водоснабжение — вдоль оси Y */}
      <polyline
        points={`${run(2.05, 0.15)} ${run(2.05, 2.85)}`}
        stroke="#2997FF"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
        className={cls}
      />
      {/* электрика — вдоль оси X у фасада */}
      <polyline
        points={`${run(0.3, 2.55)} ${run(2.7, 2.55)}`}
        stroke="#BF5AF2"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
        className={cls}
      />
      {/* узловые коробки */}
      {[
        run(2.05, 1.15),
        run(2.05, 2.55),
        run(1.15, 1.15),
      ].map((p, i) => {
        const [x, y] = p.split(',').map(Number)
        return <rect key={i} x={x - 2.6} y={y - 2.6} width="5.2" height="5.2" rx="1.4" fill="#0B1524" stroke="#5AC8FA" strokeWidth="1.1" />
      })}
    </g>
  )
}

/** Вертикальные стояки инженерных систем на всю высоту здания. */
function MepRisers({ flow }: { flow: boolean }) {
  const cls = flow ? 'mep-flow' : undefined
  const riser = (gx: number, gy: number, color: string, w: number) => {
    const [x, yTop] = iso(gx, gy, 3)
    const [, yBot] = iso(gx, gy, 0)
    return (
      <line
        x1={x}
        y1={yTop}
        x2={x}
        y2={yBot}
        stroke={color}
        strokeWidth={w}
        strokeLinecap="round"
        strokeOpacity="0.9"
        className={cls}
      />
    )
  }
  return (
    <g>
      {riser(0.5, 0.5, '#BF5AF2', 2.6)}
      {riser(2.65, 2.65, '#5AC8FA', 3)}
      {riser(2.65, 0.35, '#2997FF', 2.2)}
    </g>
  )
}

export function HeroInteractive() {
  const { hero } = useContent()
  const [activeId, setActiveId] = useState<LifecycleStage['id']>('design')
  const [showStructure, setShowStructure] = useState(true)
  const [showEngineering, setShowEngineering] = useState(true)
  const [showTelemetry, setShowTelemetry] = useState(true)

  const activeStage =
    hero.stages.find((stage) => stage.id === activeId) ?? hero.stages[0]

  return (
    <section className="gloss-surface-hero relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
      <div className="mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-8">
        {/* Centered Apple-style monumental hero typography */}
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[13px] font-semibold tracking-wide text-[#0071E3] uppercase">
            {hero.eyebrow}
          </p>

          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.035em] text-[#1D1D1F] sm:text-6xl lg:text-[64px] lg:leading-[1.06]">
            {hero.titleTop}{' '}
            <span className="text-gradient-blue">{hero.titleAccent}</span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed font-normal text-[#6E6E73] sm:text-[21px] sm:leading-[1.45]">
            {hero.subtitle}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <a
              href={hero.primaryCta.href}
              className="gloss-btn-primary inline-flex items-center justify-center px-8 py-3.5 text-[15px] font-medium"
            >
              {hero.primaryCta.label}
            </a>
            <a
              href={hero.secondaryCta.href}
              className="gloss-btn-secondary group inline-flex items-center gap-1 px-7 py-3.5 text-[15px] font-medium"
            >
              <span>{hero.secondaryCta.label}</span>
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
                <span>{hero.twinBadge}</span>
              </div>

              <div
                className="inline-flex rounded-full bg-white/[0.08] p-1 backdrop-blur-md"
                role="tablist"
                aria-label="Этапы жизненного цикла объекта"
              >
                {hero.stages.map((stage) => {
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
                    viewBox="0 0 560 360"
                    className="mx-auto h-64 w-full sm:h-80"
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

                    {/* Плоскость-основание с разбивочной сеткой осей */}
                    <polygon
                      points={pts([iso(-0.6, -0.6, -0.4), iso(3.6, -0.6, -0.4), iso(3.6, 3.6, -0.4), iso(-0.6, 3.6, -0.4)])}
                      fill="rgba(255,255,255,0.025)"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="1"
                    />
                    {[0, 1, 2, 3].map((g) => {
                      const [ax, ay] = iso(g, -0.6, -0.4)
                      const [bx, by] = iso(g, 3.6, -0.4)
                      const [cx, cy] = iso(-0.6, g, -0.4)
                      const [dx, dy2] = iso(3.6, g, -0.4)
                      return (
                        <g key={g}>
                          <line x1={ax} y1={ay} x2={bx} y2={by} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                          <line x1={cx} y1={cy} x2={dx} y2={dy2} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                        </g>
                      )
                    })}

                    {/* Монолитный каркас: плиты + колонны + надстройка */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showStructure ? 1 : 0.14 }}
                    >
                      <Slab
                        level={0}
                        topFill={activeId === 'build' ? 'url(#planeBlue)' : 'url(#planeGlass)'}
                        topStroke={activeId === 'build' ? '#5AC8FA' : 'rgba(255,255,255,0.26)'}
                      />
                      <Columns level={0} />
                      <Slab
                        level={1}
                        topFill={activeId === 'build' ? 'url(#planeBlue)' : 'url(#planeGlass)'}
                        topStroke={activeId === 'build' ? '#5AC8FA' : 'rgba(255,255,255,0.28)'}
                      />
                      <Columns level={1} />
                      <Slab
                        level={2}
                        topFill={activeId === 'design' ? 'url(#planeBlue)' : 'url(#planeGlass)'}
                        topStroke={activeId === 'design' ? '#2997FF' : 'rgba(255,255,255,0.3)'}
                      />
                      {/* верхний этаж при «Стройплощадке» — в работе, показан пунктиром */}
                      <Columns level={2} dashed={activeId === 'build'} />
                      <Slab
                        level={3}
                        topFill={activeId === 'operate' ? 'url(#planeGreen)' : activeId === 'build' ? 'rgba(255,159,10,0.10)' : 'url(#planeGlass)'}
                        topStroke={activeId === 'operate' ? '#30D158' : activeId === 'build' ? '#FF9F0A' : 'rgba(255,255,255,0.35)'}
                        dashed={activeId === 'build'}
                      />
                      <Penthouse />

                      {/* Отметки этажей */}
                      {[0, 1, 2, 3].map((lv) => {
                        const [x, y] = iso(GRID, 0, lv)
                        return (
                          <text
                            key={lv}
                            x={x + 14}
                            y={y + 4}
                            fontSize="9.5"
                            fill="rgba(255,255,255,0.42)"
                            fontFamily="ui-monospace, monospace"
                          >
                            {`+${(lv * 3.6).toFixed(3)}`}
                          </text>
                        )
                      })}
                    </g>

                    {/* Инженерные сети: подпотолочные трассы + стояки */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showEngineering ? 1 : 0 }}
                    >
                      <MepRuns level={1} flow={activeId === 'design'} />
                      <MepRuns level={2} flow={activeId === 'design'} />
                      <MepRuns level={3} flow={activeId === 'design'} />
                      <MepRisers flow={activeId === 'design'} />
                    </g>

                    {/* Датчики мониторинга */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showTelemetry ? 1 : 0 }}
                    >
                      {(
                        [
                          [0, 1, 0.55, '#30D158'],
                          [1, 0, 1.5, '#2997FF'],
                          [2, 0, 2.55, '#30D158'],
                          [3, 1, 1.5, '#FF9F0A'],
                          [3, 3, 0.6, '#5AC8FA'],
                          [2, 3, 2.55, '#30D158'],
                          [0, 0, 2.5, '#30D158'],
                        ] as [number, number, number, string][]
                      ).map(([gx, gy, lv, color], i) => {
                        const [cx, cy] = iso(gx, gy, lv)
                        const fill = activeId === 'operate' ? '#30D158' : activeId === 'build' && i === 3 ? '#FF9F0A' : color
                        return (
                          <g key={i}>
                            <circle
                              cx={cx}
                              cy={cy}
                              r={activeId === 'operate' ? 12.5 : 10.5}
                              fill={fill}
                              className="animate-soft-pulse"
                            />
                            <circle cx={cx} cy={cy} r="3.8" fill="#FFFFFF" />
                          </g>
                        )
                      })}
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
                      {hero.layerButtons.structure}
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
                      {hero.layerButtons.engineering}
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
                      {hero.layerButtons.telemetry}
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
