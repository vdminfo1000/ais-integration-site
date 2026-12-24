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
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const up = (p: P, h: number): P => [p[0], p[1] - h]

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

/** Квадратные монолитные колонны этажа (две видимые грани каждой). */
function Columns({ level, dashed }: { level: number; dashed?: boolean }) {
  const nodes: ReactNode[] = []
  const w = 4.4 // половина сечения колонны
  for (let gx = 0; gx <= GRID; gx++) {
    for (let gy = 0; gy <= GRID; gy++) {
      const back = gx + gy < GRID // дальние колонны приглушены
      const [x, yT] = iso(gx, gy, level + 1)
      const [, yB] = iso(gx, gy, level)
      const o = back ? 0.55 : 1
      nodes.push(
        <g key={`${gx}-${gy}`} opacity={o}>
          {/* юго-западная грань колонны */}
          <polygon
            points={pts([[x - w, yB], [x, yB + w * 0.5], [x, yT + w * 0.5], [x - w, yT]])}
            fill="rgba(140,165,205,0.32)"
            stroke={dashed ? 'rgba(255,255,255,0.3)' : undefined}
            strokeDasharray={dashed ? '4 4' : undefined}
          />
          {/* юго-восточная грань колонны */}
          <polygon
            points={pts([[x, yB + w * 0.5], [x + w, yB], [x + w, yT], [x, yT + w * 0.5]])}
            fill="rgba(195,215,245,0.4)"
            stroke={dashed ? 'rgba(255,255,255,0.3)' : undefined}
            strokeDasharray={dashed ? '4 4' : undefined}
          />
        </g>,
      )
    }
  }
  return <g>{nodes}</g>
}

/** Произвольная изометрическая коробка (надстройка, кровельные агрегаты). */
function Box({
  g0x,
  g0y,
  w,
  d,
  lv,
  h,
  topFill = 'rgba(255,255,255,0.13)',
  swFill = 'rgba(10,18,30,0.6)',
  seFill = 'rgba(18,30,48,0.65)',
}: {
  g0x: number
  g0y: number
  w: number
  d: number
  lv: number
  h: number
  topFill?: string
  swFill?: string
  seFill?: string
}) {
  const b1 = iso(g0x + w, g0y, lv)
  const b2 = iso(g0x + w, g0y + d, lv)
  const b3 = iso(g0x, g0y + d, lv)
  const t0 = iso(g0x, g0y, lv + h)
  const t1 = iso(g0x + w, g0y, lv + h)
  const t2 = iso(g0x + w, g0y + d, lv + h)
  const t3 = iso(g0x, g0y + d, lv + h)
  return (
    <g>
      <polygon points={pts([b3, b2, t2, t3])} fill={swFill} stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      <polygon points={pts([b1, b2, t2, t1])} fill={seFill} stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      <polygon points={pts([t0, t1, t2, t3])} fill={topFill} stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
    </g>
  )
}

/** Лестнично-лифтовой узел — монолитные стены от фундамента до надстройки. */
function Core() {
  const mk = (a: [number, number], b: [number, number]) => {
    const b0 = iso(a[0], a[1], 0)
    const b1 = iso(b[0], b[1], 0)
    const t0 = iso(a[0], a[1], 3.45)
    const t1 = iso(b[0], b[1], 3.45)
    return pts([b0, b1, t1, t0])
  }
  return (
    <g>
      <polygon points={mk([1, 0.05], [1, 1.05])} fill="rgba(160,180,215,0.13)" stroke="rgba(255,255,255,0.2)" strokeWidth="1.1" />
      <polygon points={mk([0.05, 1], [1.05, 1])} fill="rgba(130,150,185,0.12)" stroke="rgba(255,255,255,0.18)" strokeWidth="1.1" />
    </g>
  )
}

/** Внутренние перегородки этажа (стены с дверными проёмами). */
const PARTITION_WALLS: { a: [number, number]; b: [number, number] }[][] = [
  // 1-й этаж — лобби и переговорная
  [
    { a: [1.55, 0.15], b: [1.55, 1.35] },
    { a: [1.55, 1.95], b: [1.55, 2.85] },
    { a: [0.15, 2.1], b: [1.05, 2.1] },
  ],
  // 2-й этаж — open-space и кабинеты
  [
    { a: [0.15, 1.5], b: [1.15, 1.5] },
    { a: [1.7, 1.5], b: [2.85, 1.5] },
    { a: [2.05, 1.5], b: [2.05, 2.85] },
  ],
  // 3-й этаж — зал с перегородкой и нишей
  [
    { a: [0.15, 1.0], b: [1.2, 1.0] },
    { a: [1.8, 1.0], b: [2.85, 1.0] },
    { a: [1.0, 1.0], b: [1.0, 2.0] },
    { a: [0.15, 2.3], b: [0.9, 2.3] },
  ],
]

function Partitions({ level }: { level: number }) {
  const walls = PARTITION_WALLS[level % PARTITION_WALLS.length]
  return (
    <g>
      {walls.map(({ a, b }, i) => {
        const b0 = iso(a[0], a[1], level)
        const b1 = iso(b[0], b[1], level)
        const t0a = iso(a[0], a[1], level + 1)
        const t1a = iso(b[0], b[1], level + 1)
        const t0: P = [t0a[0], t0a[1] + SLAB_T]
        const t1: P = [t1a[0], t1a[1] + SLAB_T]
        return (
          <polygon
            key={i}
            points={pts([b0, b1, t1, t0])}
            fill="rgba(205,220,245,0.10)"
            stroke="rgba(255,255,255,0.17)"
            strokeWidth="1"
          />
        )
      })}
    </g>
  )
}

/** Панорамное структурное остекление двух южных фасадов этажа. */
function GlassLevel({ level }: { level: number }) {
  const panels: ReactNode[] = []
  const edges: [number, number, number, number][] = []
  for (let g = 0; g < GRID; g++) edges.push([g, GRID, g + 1, GRID]) // западный фасад
  for (let g = 0; g < GRID; g++) edges.push([GRID, g, GRID, g + 1]) // восточный фасад
  edges.forEach(([ax, ay, bx, by], i) => {
    const b0 = iso(ax, ay, level)
    const b1 = iso(bx, by, level)
    const t0a = iso(ax, ay, level + 1)
    const t1a = iso(bx, by, level + 1)
    const t0: P = [t0a[0], t0a[1] + SLAB_T]
    const t1: P = [t1a[0], t1a[1] + SLAB_T]
    const isDoor = level === 0 && i === 2 // входная группа на западном фасаде
    const s0 = lerp(b0, t0, 0.78)
    const s1 = lerp(b1, t1, 0.78)
    panels.push(
      <g key={i}>
        <polygon
          points={pts([b0, b1, t1, t0])}
          fill={isDoor ? 'rgba(15,35,60,0.5)' : 'url(#glassGrad)'}
          stroke="rgba(150,205,255,0.32)"
          strokeWidth="0.9"
        />
        {/* импосты — трети пролёта */}
        {[1 / 3, 2 / 3].map((f) => {
          const l = lerp(b0, b1, f)
          const u = lerp(t0, t1, f)
          return (
            <line key={f} x1={l[0]} y1={l[1]} x2={u[0]} y2={u[1]} stroke="rgba(185,220,255,0.2)" strokeWidth="0.8" />
          )
        })}
        {/* глухая зона у перекрытия (спандрель) */}
        <polygon points={pts([s0, s1, t1, t0])} fill="rgba(8,20,38,0.34)" />
        <line x1={s0[0]} y1={s0[1]} x2={s1[0]} y2={s1[1]} stroke="rgba(185,220,255,0.2)" strokeWidth="0.8" />
        {isDoor && (
          <line
            x1={lerp(b0, b1, 0.5)[0]}
            y1={lerp(b0, b1, 0.5)[1]}
            x2={lerp(t0, t1, 0.5)[0]}
            y2={lerp(t0, t1, 0.5)[1] + 6}
            stroke="rgba(200,230,255,0.5)"
            strokeWidth="1.4"
          />
        )}
      </g>,
    )
  })
  return <g>{panels}</g>
}

/** Парапет по периметру кровли. */
function Parapet() {
  const h = 9
  const walls: [P, P][] = [
    [iso(0, 0, 3), iso(0, GRID, 3)],
    [iso(0, 0, 3), iso(GRID, 0, 3)],
    [iso(0, GRID, 3), iso(GRID, GRID, 3)],
    [iso(GRID, 0, 3), iso(GRID, GRID, 3)],
  ]
  return (
    <g>
      {walls.map(([a, b], i) => (
        <polygon
          key={i}
          points={pts([a, b, up(b, h), up(a, h)])}
          fill={i >= 2 ? 'rgba(14,24,40,0.72)' : 'rgba(14,24,40,0.45)'}
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />
      ))}
    </g>
  )
}

/** Маркиза над входной группой на южном углу. */
function Canopy() {
  const lv = 0.72
  const c = [iso(1.8, GRID, lv), iso(2.95, GRID, lv), iso(2.95, 3.7, lv), iso(1.8, 3.7, lv)]
  return (
    <g>
      <polygon points={pts(c)} fill="rgba(20,34,55,0.78)" stroke="#5AC8FA" strokeOpacity="0.45" strokeWidth="1.1" />
      {[
        [2.05, 3.62],
        [2.85, 3.62],
      ].map(([gx, gy], i) => {
        const [x, yT] = iso(gx, gy, lv - 0.04)
        const [, yB] = iso(gx, gy, -0.02)
        return <line key={i} x1={x} y1={yT} x2={x} y2={yB} stroke="rgba(210,225,250,0.5)" strokeWidth="3" strokeLinecap="round" />
      })}
    </g>
  )
}

/** Прямоугольный воздуховод ОВиК под перекрытием. */
function Duct({ level }: { level: number }) {
  const g1 = 0.35
  const g2 = 2.6
  const gy = 2.25
  const dy = SLAB_T + 9
  const h = 10
  const s: P = [-9, -4.5] // глубина сечения в изометрии
  const A = iso(g1, gy, level)
  const B = iso(g2, gy, level)
  const a: P = [A[0], A[1] + dy]
  const b: P = [B[0], B[1] + dy]
  const as: P = [a[0] + s[0], a[1] + s[1]]
  const bs: P = [b[0] + s[0], b[1] + s[1]]
  return (
    <g>
      {/* верхняя грань */}
      <polygon points={pts([a, b, bs, as])} fill="rgba(150,165,190,0.5)" stroke="rgba(255,255,255,0.2)" strokeWidth="0.9" />
      {/* лицевая грань */}
      <polygon points={pts([a, b, [b[0], b[1] + h], [a[0], a[1] + h]])} fill="rgba(92,107,132,0.58)" stroke="rgba(255,255,255,0.18)" strokeWidth="0.9" />
      {/* торец */}
      <polygon points={pts([b, bs, [bs[0], bs[1] + h], [b[0], b[1] + h]])} fill="rgba(70,82,105,0.62)" stroke="rgba(255,255,255,0.16)" strokeWidth="0.8" />
      {/* хомуты по длине */}
      {[0.25, 0.55, 0.85].map((f) => {
        const p = lerp(a, b, f)
        return <line key={f} x1={p[0]} y1={p[1]} x2={p[0]} y2={p[1] + h} stroke="rgba(255,255,255,0.16)" strokeWidth="0.8" />
      })}
    </g>
  )
}

/** Подпотолочные трассы инженерных систем этажа: воздуховод + трубы с отводами + коробки. */
function MepRuns({ level, flow }: { level: number; flow: boolean }) {
  const cls = flow ? 'mep-flow' : undefined
  const run = (gx: number, gy: number, dy = SLAB_T + 14): P => {
    const [x, y] = iso(gx, gy, level)
    return [x, y + dy]
  }
  const seg = (arr: P[]) => pts(arr)
  return (
    <g>
      <Duct level={level} />
      {/* водоснабжение с отводом */}
      <polyline
        points={seg([run(0.25, 2.6, 17), run(1.5, 2.6, 17), run(1.5, 1.75, 17)])}
        stroke="#2997FF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        className={cls}
      />
      {/* электрика */}
      <polyline
        points={seg([run(0.3, 1.5, 16), run(2.7, 1.5, 16)])}
        stroke="#BF5AF2"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
        className={cls}
      />
      {/* спринклер/отопление */}
      <polyline
        points={seg([run(1.05, 0.2, 20), run(1.05, 2.8, 20)])}
        stroke="#5AC8FA"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
        className={cls}
      />
      {/* узловые коробки */}
      {[run(1.05, 1.5), run(2.05, 1.5), run(1.5, 2.6)].map(([x, y], i) => (
        <rect key={i} x={x - 2.4} y={y - 2.4} width="4.8" height="4.8" rx="1.2" fill="#0B1524" stroke="#5AC8FA" strokeWidth="1" />
      ))}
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
                      <linearGradient id="glassGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#9CD2FF" stopOpacity="0.3" />
                        <stop offset="55%" stopColor="#4A90D9" stopOpacity="0.16" />
                        <stop offset="100%" stopColor="#12233C" stopOpacity="0.34" />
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

                    {/* Здание: каркас, перегородки, остекление, кровля */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showStructure ? 1 : 0.14 }}
                    >
                      <Slab
                        level={0}
                        topFill={activeId === 'build' ? 'url(#planeBlue)' : 'url(#planeGlass)'}
                        topStroke={activeId === 'build' ? '#5AC8FA' : 'rgba(255,255,255,0.26)'}
                      />
                      <Core />
                      {[0, 1, 2].map((lv) => (
                        <g key={lv}>
                          <Partitions level={lv} />
                          <Columns level={lv} dashed={lv === 2 && activeId === 'build'} />
                          <GlassLevel level={lv} />
                          <Slab
                            level={lv + 1}
                            topFill={
                              lv + 1 === 3
                                ? activeId === 'operate'
                                  ? 'url(#planeGreen)'
                                  : activeId === 'build'
                                    ? 'rgba(255,159,10,0.10)'
                                    : 'url(#planeGlass)'
                                : activeId === 'build'
                                  ? 'url(#planeBlue)'
                                  : activeId === 'design' && lv + 1 === 2
                                    ? 'url(#planeBlue)'
                                    : 'url(#planeGlass)'
                            }
                            topStroke={
                              lv + 1 === 3
                                ? activeId === 'operate'
                                  ? '#30D158'
                                  : activeId === 'build'
                                    ? '#FF9F0A'
                                    : 'rgba(255,255,255,0.35)'
                                : activeId === 'build'
                                  ? '#5AC8FA'
                                  : activeId === 'design' && lv + 1 === 2
                                    ? '#2997FF'
                                    : 'rgba(255,255,255,0.28)'
                            }
                            dashed={lv + 1 === 3 && activeId === 'build'}
                          />
                        </g>
                      ))}

                      {/* Кровля: парапет, надстройка ЛЛУ, кровельные агрегаты, антенна */}
                      <Parapet />
                      <Box g0x={0} g0y={0} w={1.35} d={1.35} lv={3} h={0.45} />
                      <Box g0x={1.9} g0y={0.45} w={0.55} d={0.55} lv={3} h={0.28} topFill="rgba(150,165,190,0.4)" />
                      <Box g0x={2.5} g0y={1.7} w={0.42} d={0.42} lv={3} h={0.24} topFill="rgba(150,165,190,0.4)" />
                      {(() => {
                        const [x, yT] = iso(0.67, 0.67, 3.85)
                        const [, yB] = iso(0.67, 0.67, 3.45)
                        return (
                          <line x1={x} y1={yT} x2={x} y2={yB} stroke="rgba(255,255,255,0.4)" strokeWidth="1.4" />
                        )
                      })()}

                      <Canopy />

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
