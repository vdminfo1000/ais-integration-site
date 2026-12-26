import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, Layers, ShieldCheck, Activity, Truck } from 'lucide-react'
import { type LifecycleStage } from '../data/content'
import { useContent } from '../data/ContentContext'
import { Tilt3D } from './Tilt3D'

/* ---------- Isometric digital-twin geometry ---------- */

const ISO_X = 36
const ISO_Y = 18
const FLOOR_H = 46
const SLAB_T = 8
const OX = 310
const OY = 214
const GX = 5 // пролёты башни по X
const GY = 4 // пролёты башни по Y
const FLOORS = 4

type P = [number, number]

function iso(gx: number, gy: number, lv: number): P {
  return [OX + (gx - gy) * ISO_X, OY + (gx + gy) * ISO_Y - lv * FLOOR_H]
}

const pts = (arr: P[]) => arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const up = (p: P, h: number): P => [p[0], p[1] - h]

/** Монолитная плита по прямоугольному контуру в осях с толщиной. */
function Slab({
  level,
  x0 = 0,
  y0 = 0,
  x1 = GX,
  y1 = GY,
  topFill,
  topStroke,
  dashed,
}: {
  level: number
  x0?: number
  y0?: number
  x1?: number
  y1?: number
  topFill: string
  topStroke: string
  dashed?: boolean
}) {
  const c0 = iso(x0, y0, level)
  const c1 = iso(x1, y0, level)
  const c2 = iso(x1, y1, level)
  const c3 = iso(x0, y1, level)
  const c1b: P = [c1[0], c1[1] + SLAB_T]
  const c2b: P = [c2[0], c2[1] + SLAB_T]
  const c3b: P = [c3[0], c3[1] + SLAB_T]
  return (
    <g>
      <polygon
        points={pts([c3, c2, c2b, c3b])}
        fill="rgba(8,14,24,0.55)"
        stroke="rgba(255,255,255,0.10)"
        strokeWidth="1"
      />
      <polygon
        points={pts([c1, c2, c2b, c1b])}
        fill="rgba(14,24,40,0.6)"
        stroke="rgba(255,255,255,0.10)"
        strokeWidth="1"
      />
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

/** Квадратные монолитные колонны этажа в диапазоне осей. */
function Columns({
  level,
  x0 = 0,
  y0 = 0,
  x1 = GX,
  y1 = GY,
  dashed,
}: {
  level: number
  x0?: number
  y0?: number
  x1?: number
  y1?: number
  dashed?: boolean
}) {
  const nodes: ReactNode[] = []
  const w = 4 // половина сечения колонны
  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      const back = gx + gy <= (GX + GY) / 2 // дальние колонны приглушены
      const [x, yT] = iso(gx, gy, level + 1)
      const [, yB] = iso(gx, gy, level)
      nodes.push(
        <g key={`${gx}-${gy}`} opacity={back ? 0.55 : 1}>
          <polygon
            points={pts([[x - w, yB], [x, yB + w * 0.5], [x, yT + w * 0.5], [x - w, yT]])}
            fill="rgba(140,165,205,0.32)"
            stroke={dashed ? 'rgba(255,255,255,0.3)' : undefined}
            strokeDasharray={dashed ? '4 4' : undefined}
          />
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

/** Произвольная изометрическая коробка (кровельные агрегаты). */
function Box({
  g0x,
  g0y,
  w,
  d,
  lv,
  h,
  topFill = 'rgba(150,165,190,0.4)',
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

/** Лестнично-лифтовой узел — монолитные стены на всю высоту башни. */
function Core() {
  const mk = (a: [number, number], b: [number, number]) => {
    const b0 = iso(a[0], a[1], 0)
    const b1 = iso(b[0], b[1], 0)
    const t0 = iso(a[0], a[1], FLOORS)
    const t1 = iso(b[0], b[1], FLOORS)
    return pts([b0, b1, t1, t0])
  }
  return (
    <g>
      <polygon points={mk([3.7, 0.05], [3.7, 1.0])} fill="rgba(160,180,215,0.13)" stroke="rgba(255,255,255,0.2)" strokeWidth="1.1" />
      <polygon points={mk([3.75, 1.0], [4.65, 1.0])} fill="rgba(130,150,185,0.12)" stroke="rgba(255,255,255,0.18)" strokeWidth="1.1" />
    </g>
  )
}

/** Внутренние перегородки этажа: коридорная схема с кабинетами и дверными проёмами. */
const PARTITION_WALLS: { a: [number, number]; b: [number, number] }[][] = [
  // 1-й этаж — лобби, ресепшн и переговорные
  [
    { a: [0.15, 2.2], b: [1.35, 2.2] },
    { a: [1.95, 2.2], b: [3.05, 2.2] },
    { a: [3.65, 2.2], b: [4.85, 2.2] },
    { a: [1.55, 0.15], b: [1.55, 2.05] },
    { a: [1.55, 2.35], b: [1.55, 3.0] },
    { a: [3.2, 0.15], b: [3.2, 2.05] },
    { a: [4.35, 0.15], b: [4.35, 1.35] },
  ],
  // 2-й этаж — open-space и кабинеты по периметру
  [
    { a: [0.15, 1.8], b: [1.2, 1.8] },
    { a: [1.8, 1.8], b: [2.9, 1.8] },
    { a: [3.5, 1.8], b: [4.85, 1.8] },
    { a: [1.55, 1.95], b: [1.55, 3.85] },
    { a: [3.2, 1.95], b: [3.2, 3.85] },
    { a: [3.2, 0.15], b: [3.2, 1.65] },
    { a: [4.5, 1.8], b: [4.5, 3.4] },
  ],
  // 3-й этаж — смешанная планировка
  [
    { a: [0.15, 2.5], b: [1.0, 2.5] },
    { a: [1.6, 2.5], b: [4.85, 2.5] },
    { a: [2.35, 0.15], b: [2.35, 2.35] },
    { a: [4.0, 0.15], b: [4.0, 2.35] },
    { a: [0.15, 3.3], b: [1.9, 3.3] },
    { a: [2.5, 3.3], b: [3.6, 3.3] },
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

/** Панорамное структурное остекление южных фасадов прямоугольного объёма. */
function GlassEdges({
  level,
  x0,
  y0,
  x1,
  y1,
  doorAt,
}: {
  level: number
  x0: number
  y0: number
  x1: number
  y1: number
  doorAt?: number
}) {
  const panels: ReactNode[] = []
  const edges: [number, number, number, number][] = []
  for (let g = x0; g < x1; g++) edges.push([g, y1, g + 1, y1]) // западный фасад (по X)
  for (let g = y0; g < y1; g++) edges.push([x1, g, x1, g + 1]) // восточный фасад (по Y)
  edges.forEach(([ax, ay, bx, by], i) => {
    const b0 = iso(ax, ay, level)
    const b1 = iso(bx, by, level)
    const t0a = iso(ax, ay, level + 1)
    const t1a = iso(bx, by, level + 1)
    const t0: P = [t0a[0], t0a[1] + SLAB_T]
    const t1: P = [t1a[0], t1a[1] + SLAB_T]
    const isDoor = doorAt === i
    const s0 = lerp(b0, t0, 0.78)
    const s1 = lerp(b1, t1, 0.78)
    panels.push(
      <g key={i}>
        <polygon
          points={pts([b0, b1, t1, t0])}
          fill={isDoor ? 'rgba(15,35,60,0.55)' : 'url(#glassGrad)'}
          stroke="rgba(150,205,255,0.32)"
          strokeWidth="0.9"
        />
        {[1 / 3, 2 / 3].map((f) => {
          const l = lerp(b0, b1, f)
          const u = lerp(t0, t1, f)
          return (
            <line key={f} x1={l[0]} y1={l[1]} x2={u[0]} y2={u[1]} stroke="rgba(185,220,255,0.2)" strokeWidth="0.8" />
          )
        })}
        {/* спандрельная зона у перекрытия */}
        <polygon points={pts([s0, s1, t1, t0])} fill="rgba(8,20,38,0.34)" />
        <line x1={s0[0]} y1={s0[1]} x2={s1[0]} y2={s1[1]} stroke="rgba(185,220,255,0.2)" strokeWidth="0.8" />
        {isDoor && (
          <line
            x1={lerp(b0, b1, 0.5)[0]}
            y1={lerp(b0, b1, 0.5)[1]}
            x2={lerp(t0, t1, 0.5)[0]}
            y2={lerp(t0, t1, 0.5)[1] + 6}
            stroke="rgba(200,230,255,0.55)"
            strokeWidth="1.4"
          />
        )}
      </g>,
    )
  })
  return <g>{panels}</g>
}

/** Парапет по периметру плоской кровли. */
function Parapet({ x0, y0, x1, y1, lv }: { x0: number; y0: number; x1: number; y1: number; lv: number }) {
  const h = 8
  const walls: [P, P][] = [
    [iso(x0, y0, lv), iso(x0, y1, lv)],
    [iso(x0, y0, lv), iso(x1, y0, lv)],
    [iso(x0, y1, lv), iso(x1, y1, lv)],
    [iso(x1, y0, lv), iso(x1, y1, lv)],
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

/** Прямоугольный воздуховод ОВиК под перекрытием. */
function Duct({
  level,
  at,
  from,
  to,
  dir = 'x',
  h = 10,
  dy = SLAB_T + 9,
  tone = 'steel',
}: {
  level: number
  at: number
  from: number
  to: number
  dir?: 'x' | 'y'
  h?: number
  dy?: number
  tone?: 'steel' | 'violet'
}) {
  const c =
    tone === 'steel'
      ? { top: 'rgba(150,165,190,0.5)', face: 'rgba(92,107,132,0.58)', end: 'rgba(70,82,105,0.62)' }
      : { top: 'rgba(150,125,195,0.45)', face: 'rgba(84,66,118,0.6)', end: 'rgba(62,47,92,0.65)' }
  const s: P = dir === 'x' ? [-8, -4] : [8, -4] // глубина сечения в изометрии
  const A = dir === 'x' ? iso(from, at, level) : iso(at, from, level)
  const B = dir === 'x' ? iso(to, at, level) : iso(at, to, level)
  const a: P = [A[0], A[1] + dy]
  const b: P = [B[0], B[1] + dy]
  const as: P = [a[0] + s[0], a[1] + s[1]]
  const bs: P = [b[0] + s[0], b[1] + s[1]]
  return (
    <g>
      <polygon points={pts([a, b, bs, as])} fill={c.top} stroke="rgba(255,255,255,0.2)" strokeWidth="0.9" />
      <polygon points={pts([a, b, [b[0], b[1] + h], [a[0], a[1] + h]])} fill={c.face} stroke="rgba(255,255,255,0.18)" strokeWidth="0.9" />
      <polygon points={pts([b, bs, [bs[0], bs[1] + h], [b[0], b[1] + h]])} fill={c.end} stroke="rgba(255,255,255,0.16)" strokeWidth="0.8" />
      {[0.25, 0.5, 0.75].map((f) => {
        const p = lerp(a, b, f)
        const ps = lerp(as, bs, f)
        return (
          <line key={f} x1={p[0]} y1={p[1]} x2={ps[0]} y2={ps[1] + h} stroke="rgba(255,255,255,0.14)" strokeWidth="0.8" />
        )
      })}
    </g>
  )
}

/** Труба-цилиндр: тело с бликом, колена, торцы, подвесы от перекрытия. */
function Pipe({
  path,
  level,
  color,
  light,
  r = 2.4,
  dy = 16,
  hangers = true,
  flow,
}: {
  path: [number, number][]
  level: number
  color: string
  light: string
  r?: number
  dy?: number
  hangers?: boolean
  flow?: boolean
}) {
  const p3 = path.map(([gx, gy]) => {
    const [x, y] = iso(gx, gy, level)
    return [x, y + dy] as P
  })
  const line = pts(p3)
  return (
    <g>
      {/* подвесы от перекрытия */}
      {hangers &&
        p3.slice(0, -1).map((p, i) => {
          const q = lerp(p, p3[i + 1], 0.5)
          return (
            <line
              key={i}
              x1={q[0]}
              y1={q[1] - dy + SLAB_T}
              x2={q[0]}
              y2={q[1] - r}
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="0.9"
            />
          )
        })}
      {/* тело трубы */}
      <polyline points={line} stroke={color} strokeWidth={r * 2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {/* блик — светлая кромка сверху */}
      <polyline
        points={line}
        stroke={light}
        strokeWidth={r * 0.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="0.85"
        transform={`translate(0 ${(-r * 0.6).toFixed(1)})`}
      />
      {/* анимация потока внутри трубы */}
      {flow && (
        <polyline
          points={line}
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="1.1"
          fill="none"
          className="mep-flow"
        />
      )}
      {/* колена */}
      {p3.slice(1, -1).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={r * 1.15} fill={color} stroke={light} strokeWidth="0.8" />
      ))}
      {/* торцы-заглушки */}
      {[p3[0], p3[p3.length - 1]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx={r * 0.95} ry={r * 0.5} fill="#0B1524" stroke={light} strokeWidth="0.7" />
      ))}
    </g>
  )
}

/** Детализированные трассы инженерных систем этажа. */
function MepRuns({ level, flow }: { level: number; flow: boolean }) {
  const run = (gx: number, gy: number, dy = SLAB_T + 14): P => {
    const [x, y] = iso(gx, gy, level)
    return [x, y + dy]
  }
  return (
    <g>
      {/* приточный воздуховод + ответвление */}
      <Duct level={level} at={1.3} from={0.35} to={4.55} h={11} />
      <Duct level={level} at={2.0} from={2.0} to={3.3} dir="y" h={7} dy={SLAB_T + 12} />
      {/* вытяжной воздуховод меньшего сечения */}
      <Duct level={level} at={1.75} from={0.6} to={3.3} h={7} dy={SLAB_T + 11} />
      {/* диффузоры под приточным воздуховодом */}
      {[0.9, 2.1, 3.4, 4.3].map((gx) => {
        const [x, y] = run(gx, 1.3, SLAB_T + 23)
        return (
          <g key={gx}>
            <rect x={x - 2.8} y={y - 2.8} width="5.6" height="5.6" rx="0.8" fill="rgba(150,165,190,0.45)" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
            <line x1={x - 1.6} y1={y} x2={x + 1.6} y2={y} stroke="rgba(255,255,255,0.3)" strokeWidth="0.7" />
            <line x1={x} y1={y - 1.6} x2={x} y2={y + 1.6} stroke="rgba(255,255,255,0.3)" strokeWidth="0.7" />
          </g>
        )
      })}
      {/* водоснабжение: подача и обратка спаренными трубами с отводом */}
      <Pipe
        path={[
          [4.25, 0.2],
          [4.25, 3.6],
          [3.5, 3.6],
        ]}
        level={level}
        color="#1D6FD1"
        light="#7EC0FF"
        r={2.3}
        dy={16}
        flow={flow}
      />
      <Pipe
        path={[
          [4.45, 0.2],
          [4.45, 3.7],
          [3.6, 3.7],
        ]}
        level={level}
        color="#2E8FBF"
        light="#9EDFFF"
        r={1.8}
        dy={19}
        hangers={false}
        flow={flow}
      />
      {/* задвижки на подаче */}
      {[1.2, 2.6].map((gy) => {
        const [x, y] = run(4.25, gy, 16)
        return (
          <g key={gy}>
            <circle cx={x} cy={y} r="2.6" fill="#1D6FD1" stroke="#9EDFFF" strokeWidth="0.9" />
            <line x1={x - 1.4} y1={y - 1.4} x2={x + 1.4} y2={y + 1.4} stroke="#E8F4FF" strokeWidth="0.9" />
          </g>
        )
      })}
      {/* спринклерная магистраль с оросителями */}
      <Pipe path={[[0.25, 3.3], [4.6, 3.3]]} level={level} color="#C24A3E" light="#FF8A75" r={2.1} dy={21} flow={flow} />
      {[0.8, 1.6, 2.4, 3.2, 4.0].map((gx) => {
        const [x, y] = run(gx, 3.3, 21)
        return (
          <g key={gx}>
            <line x1={x} y1={y} x2={x} y2={y + 4.5} stroke="#C24A3E" strokeWidth="2" strokeLinecap="round" />
            <circle cx={x} cy={y + 5} r="1.3" fill="#FF8A75" />
          </g>
        )
      })}
      {/* кабельный лоток */}
      <Duct level={level} at={0.7} from={0.3} to={4.7} h={5} dy={SLAB_T + 12} tone="violet" />
      {/* узловые коробки */}
      {[run(1.05, 2.6), run(2.6, 3.3), run(4.25, 3.6)].map(([x, y], i) => (
        <rect key={i} x={x - 2.4} y={y - 2.4} width="4.8" height="4.8" rx="1.2" fill="#0B1524" stroke="#5AC8FA" strokeWidth="1" />
      ))}
    </g>
  )
}

/** Вертикальные стояки инженерных систем на всю высоту здания. */
function MepRisers({ flow }: { flow: boolean }) {
  const riser = (gx: number, gy: number, color: string, light: string, w: number) => {
    const [x, yTop] = iso(gx, gy, FLOORS)
    const [, yBot] = iso(gx, gy, 0)
    return (
      <g key={`${gx}-${gy}`}>
        <line x1={x} y1={yTop} x2={x} y2={yBot} stroke={color} strokeWidth={w * 2} strokeLinecap="round" />
        <line
          x1={x - w * 0.35}
          y1={yTop}
          x2={x - w * 0.35}
          y2={yBot}
          stroke={light}
          strokeWidth={w * 0.7}
          opacity="0.8"
        />
        {flow && <line x1={x} y1={yTop} x2={x} y2={yBot} stroke="rgba(255,255,255,0.5)" strokeWidth="1" className="mep-flow" />}
        {/* муфты на каждом этаже */}
        {[1, 2, 3].map((l) => {
          const [, y] = iso(gx, gy, l)
          return <line key={l} x1={x - w} y1={y} x2={x + w} y2={y} stroke={light} strokeWidth="0.9" />
        })}
        <ellipse cx={x} cy={yBot} rx={w * 0.9} ry={w * 0.45} fill="#0B1524" stroke={light} strokeWidth="0.7" />
      </g>
    )
  }
  return (
    <g>
      {riser(4.3, 0.4, '#8B3DC7', '#DCA5FF', 1.4)}
      {riser(4.55, 3.9, '#1D6FD1', '#7EC0FF', 1.6)}
      {riser(4.35, 3.95, '#2E8FBF', '#9EDFFF', 1.1)}
      {riser(0.4, 3.9, '#C24A3E', '#FF8A75', 1.4)}
      {riser(0.45, 0.45, '#C77E0A', '#FFC266', 1.7)}
    </g>
  )
}

/* ---------- Элементы стройплощадки (вкладка «Стройплощадка») ---------- */

/** Башенный кран на заднем плане площадки. */
function TowerCrane() {
  const mast: ReactNode[] = []
  for (let y = 14; y < 198; y += 12) {
    mast.push(
      <line key={`a${y}`} x1={136} y1={y} x2={144} y2={y + 12} stroke="rgba(150,165,190,0.4)" strokeWidth="0.9" />,
      <line key={`b${y}`} x1={144} y1={y} x2={136} y2={y + 12} stroke="rgba(150,165,190,0.26)" strokeWidth="0.9" />,
    )
  }
  const jib: ReactNode[] = []
  for (let x = 142; x < 428; x += 14) {
    jib.push(
      <line key={x} x1={x} y1={12} x2={x + 14} y2={17} stroke="rgba(150,165,190,0.38)" strokeWidth="0.9" />,
    )
  }
  return (
    <g opacity={0.85}>
      {/* опорная плита */}
      <rect x={130} y={209} width={20} height={7} rx={1.5} fill="rgba(20,32,50,0.8)" stroke="rgba(255,255,255,0.18)" strokeWidth="0.8" />
      {/* решётчатая башня */}
      <line x1={136} y1={210} x2={136} y2={12} stroke="rgba(150,165,190,0.55)" strokeWidth="1.6" />
      <line x1={144} y1={210} x2={144} y2={12} stroke="rgba(150,165,190,0.55)" strokeWidth="1.6" />
      {mast}
      {/* оголовок и оттяжки */}
      <line x1={140} y1={12} x2={140} y2={1} stroke="rgba(150,165,190,0.55)" strokeWidth="1.4" />
      <line x1={140} y1={3} x2={290} y2={11} stroke="rgba(170,190,215,0.4)" strokeWidth="0.9" />
      <line x1={140} y1={3} x2={428} y2={12} stroke="rgba(170,190,215,0.4)" strokeWidth="0.9" />
      <line x1={140} y1={3} x2={98} y2={11} stroke="rgba(170,190,215,0.4)" strokeWidth="0.9" />
      {/* стрела и противострела */}
      <line x1={96} y1={12} x2={430} y2={12} stroke="rgba(150,165,190,0.55)" strokeWidth="1.6" />
      <line x1={140} y1={17} x2={430} y2={17} stroke="rgba(150,165,190,0.35)" strokeWidth="1.1" />
      {jib}
      {/* противовес */}
      <rect x={94} y={12} width={10} height={14} rx={1} fill="rgba(18,28,44,0.85)" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
      {/* кабина */}
      <rect x={136} y={8} width={11} height={7} rx={1.5} fill="rgba(90,140,200,0.35)" stroke="rgba(180,215,255,0.4)" strokeWidth="0.7" />
      {/* грузовая тележка и крюк слева от здания */}
      <rect x={171} y={10} width={8} height={5} rx={1} fill="rgba(20,32,50,0.9)" stroke="rgba(255,255,255,0.25)" strokeWidth="0.8" />
      <line x1={175} y1={15} x2={175} y2={80} stroke="rgba(255,255,255,0.35)" strokeWidth="0.9" strokeDasharray="3 3" />
      <rect x={170.5} y={80} width={9} height={5.5} rx={1} fill="rgba(20,32,50,0.9)" stroke="rgba(255,255,255,0.3)" strokeWidth="0.8" />
      <path d="M 175 85.5 q -4 4 -1 6" stroke="rgba(255,255,255,0.4)" strokeWidth="1" fill="none" />
    </g>
  )
}

/** Ограждение площадки: столбики и две направляющие по рёбрам участка (в осях). */
function Fence({ edges, dim }: { edges: [number, number, number, number][]; dim?: boolean }) {
  const H = 15
  const c = dim ? 'rgba(155,170,195,0.32)' : 'rgba(168,182,205,0.62)'
  const nodes: ReactNode[] = []
  edges.forEach(([ax, ay, bx, by], ei) => {
    const a = iso(ax, ay, -0.4)
    const b = iso(bx, by, -0.4)
    ;[0.4, 0.92].forEach((f, fi) => {
      nodes.push(
        <line
          key={`r${ei}-${fi}`}
          x1={a[0]}
          y1={a[1] - H * f}
          x2={b[0]}
          y2={b[1] - H * f}
          stroke={c}
          strokeWidth={fi ? 1 : 0.7}
        />,
      )
    })
    const len = Math.hypot(bx - ax, by - ay)
    const n = Math.max(1, Math.round(len / 0.92))
    for (let i = 0; i <= n; i++) {
      const p = lerp(a, b, i / n)
      nodes.push(
        <line
          key={`p${ei}-${i}`}
          x1={p[0]}
          y1={p[1]}
          x2={p[0]}
          y2={p[1] - H}
          stroke={c}
          strokeWidth="1.3"
          strokeLinecap="round"
        />,
      )
    }
  })
  return <g>{nodes}</g>
}

/** Видеокамера на столбе ограждения: мачта, корпус, зона обзора, статус. */
function FenceCamera({ gx, gy, aim, hot }: { gx: number; gy: number; aim: P; hot?: boolean }) {
  const [x, y] = iso(gx, gy, -0.4)
  const top = y - 26
  const vx = aim[0] - x
  const vy = aim[1] - top
  const L = Math.hypot(vx, vy)
  const ux = vx / L
  const uy = vy / L
  const d = 36
  const sp = 11
  const deg = (Math.atan2(uy, ux) * 180) / Math.PI
  return (
    <g>
      <polygon
        points={pts([
          [x, top + 4],
          [x + ux * d - uy * sp, top + 4 + uy * d + ux * sp],
          [x + ux * d + uy * sp, top + 4 + uy * d - ux * sp],
        ])}
        fill={hot ? 'rgba(90,200,250,0.30)' : 'rgba(90,200,250,0.07)'}
        stroke={hot ? 'rgba(90,200,250,0.55)' : 'none'}
        strokeWidth={hot ? 0.7 : 0}
      />
      <line x1={x} y1={y - 6} x2={x} y2={top} stroke="rgba(168,182,205,0.6)" strokeWidth="1.6" />
      {hot && (
        <>
          <circle cx={x} cy={top + 2} r={6} fill="rgba(48,209,88,0.3)" className="animate-soft-pulse" />
          <circle cx={x} cy={top + 2} r={10.5} fill="none" stroke="rgba(48,209,88,0.95)" strokeWidth="1.7" className="animate-soft-pulse" />
        </>
      )}
      <g transform={`translate(${x} ${top}) rotate(${deg.toFixed(1)})`}>
        <rect x={-3} y={-2.6} width={9} height={5.2} rx={1.4} fill="#0B1524" stroke="rgba(200,220,245,0.5)" strokeWidth="0.9" />
        <rect x={5} y={-1.6} width={2.6} height={3.2} rx={0.8} fill="rgba(90,200,250,0.55)" />
      </g>
      <circle cx={x} cy={top - 3} r={1.7} fill="#FF453A" className="animate-soft-pulse" />
    </g>
  )
}

/** КПП: будка охраны, шлагбаум и стойка биометрического доступа. */
function Checkpoint({ hot, open }: { hot?: boolean; open?: boolean }) {
  const lv = -0.4
  const h = 0.34
  const b1 = iso(3.67, 6.15, lv)
  const b2 = iso(3.67, 6.57, lv)
  const b3 = iso(3.15, 6.57, lv)
  const t0 = iso(3.15, 6.15, lv + h)
  const t1 = iso(3.67, 6.15, lv + h)
  const t2 = iso(3.67, 6.57, lv + h)
  const t3 = iso(3.15, 6.57, lv + h)
  const wA = lerp(t1, t2, 0.2)
  const wB = lerp(t1, t2, 0.8)
  const wA2 = lerp(lerp(b1, b2, 0.2), wA, 0.62)
  const wB2 = lerp(lerp(b1, b2, 0.8), wB, 0.62)
  const post = iso(2.92, 6.6, lv)
  const bio = iso(2.02, 6.8, lv)
  const armEnd: P = [post[0] - 36.0, post[1] - 27.8]
  return (
    <g>
      {/* будка охраны */}
      <polygon points={pts([b3, b2, t2, t3])} fill="rgba(10,18,30,0.75)" stroke="rgba(255,255,255,0.16)" strokeWidth="0.9" />
      <polygon points={pts([b1, b2, t2, t1])} fill="rgba(18,30,48,0.8)" stroke="rgba(255,255,255,0.16)" strokeWidth="0.9" />
      <polygon points={pts([wA2, wB2, wB, wA])} fill="url(#glassGrad)" stroke="rgba(150,205,255,0.4)" strokeWidth="0.7" />
      <polygon points={pts([t0, t1, t2, t3])} fill="rgba(120,140,170,0.5)" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      <text x={195} y={376} fontSize="7" fill="rgba(255,255,255,0.55)" fontFamily="ui-monospace, monospace" textAnchor="middle" letterSpacing="1.5">
        КПП
      </text>
      {/* шлагбаум — открывается при въезде фургона */}
      <line x1={post[0]} y1={post[1]} x2={post[0]} y2={post[1] - 13} stroke="rgba(168,182,205,0.7)" strokeWidth="1.8" />
      <g
        className={open ? 'barrier-arm' : undefined}
        style={{ transformOrigin: `${post[0]}px ${post[1] - 13}px` }}
      >
        <line x1={post[0]} y1={post[1] - 13} x2={armEnd[0]} y2={armEnd[1]} stroke="rgba(230,235,245,0.85)" strokeWidth="2.6" strokeLinecap="round" />
        <line x1={post[0]} y1={post[1] - 13} x2={armEnd[0]} y2={armEnd[1]} stroke="#FF453A" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="5 6" />
      </g>
      {/* стойка биометрического доступа */}
      <line x1={bio[0]} y1={bio[1]} x2={bio[0]} y2={bio[1] - 17} stroke="rgba(168,182,205,0.65)" strokeWidth="1.8" />
      <rect x={bio[0] - 3.5} y={bio[1] - 27} width={7} height={11} rx={1.6} fill="#0B1524" stroke="rgba(200,220,245,0.55)" strokeWidth="0.9" />
      <circle cx={bio[0]} cy={bio[1] - 21.5} r={1.9} fill="none" stroke="rgba(90,200,250,0.8)" strokeWidth="0.8" />
      <circle cx={bio[0]} cy={bio[1] - 21.5} r={0.8} fill="rgba(90,200,250,0.8)" />
      <circle cx={bio[0]} cy={bio[1] - 25.2} r={1} fill="#30D158" className="animate-soft-pulse" />
      {/* подсветка СКУД */}
      {hot && (
        <>
          <circle cx={bio[0]} cy={bio[1] - 21.5} r={7.5} fill="none" stroke="rgba(48,209,88,0.9)" strokeWidth="1.4" className="animate-soft-pulse" />
          <ellipse cx={204} cy={390} rx={17} ry={7} fill="none" stroke="rgba(48,209,88,0.7)" strokeWidth="1.3" strokeDasharray="4 3" className="animate-soft-pulse" />
        </>
      )}
    </g>
  )
}

/** Маршрут фургона в координатах сетки площадки: t цикла, gx, gy, yaw (градусы, непрерывный). */
const TRUCK_ROUTE: [number, number, number, number][] = [
  [0.0, -2.6, 7.5, 0],
  [0.05, -2.0, 7.5, 0],
  [0.17, 2.45, 7.5, 0],
  [0.21, 2.55, 6.55, -75],
  [0.25, 2.35, 6.2, -110],
  [0.3, 1.7, 6.1, -160],
  [0.33, 0.9, 6.25, -170],
  [0.35, 0.8, 6.25, -170],
  [0.49, 0.8, 6.25, -170],
  [0.56, 2.0, 6.1, -170],
  [0.62, 2.55, 7.1, -170],
  [0.66, 2.4, 7.6, -178],
  [0.72, 1.4, 7.7, -182],
  [0.8, -0.8, 7.6, -181],
  [0.88, -2.8, 7.5, -180],
  [1.0, -2.6, 7.5, -360],
]

/**
 * Фургон снабжения — объёмный кузов, проецируемый той же iso-функцией, что и здание:
 * позиция и курс заданы в координатах сетки, грани пересчитываются каждый кадр,
 * поэтому поворот — корректная смена ракурса, а не вращение плоской картинки.
 */
function SupplyTruck() {
  const gRef = useRef<SVGGElement | null>(null)
  const logRef = useRef<SVGGElement | null>(null)

  useEffect(() => {
    const g = gRef.current
    if (!g) return
    const shadow = g.querySelector('[data-k="sh"]') as SVGEllipseElement
    const wheels = [...g.querySelectorAll('[data-wh]')] as SVGEllipseElement[]
    const slots = [...g.querySelectorAll('[data-fc]')] as SVGPolygonElement[]
    const beacon = g.querySelector('[data-k="bc"]') as SVGCircleElement
    const log = logRef.current
    const logLines = log ? ([...log.querySelectorAll('[data-ln]')] as SVGRectElement[]) : []
    const D = 14000
    const t0 = performance.now()
    const L0 = -0.4 // уровень земли
    let raf = 0

    interface Face {
      points: P[]
      fill: string
      depth: number
    }

    const frame = (now: number) => {
      const ft = ((now - t0) % D) / D
      let i = 0
      while (i < TRUCK_ROUTE.length - 2 && TRUCK_ROUTE[i + 1][0] <= ft) i++
      const [tA, xA, yA, wA] = TRUCK_ROUTE[i]
      const [tB, xB, yB, wB] = TRUCK_ROUTE[i + 1]
      const f = tB > tA ? Math.min(1, Math.max(0, (ft - tA) / (tB - tA))) : 0
      const gx = xA + (xB - xA) * f
      const gy = yA + (yB - yA) * f
      const yaw = ((wA + (wB - wA) * f) * Math.PI) / 180
      const cos = Math.cos(yaw)
      const sin = Math.sin(yaw)

      const op = ft < 0.05 ? ft / 0.05 : ft > 0.86 ? Math.max(0, 1 - (ft - 0.86) / 0.04) : 1
      g.setAttribute('opacity', op.toFixed(3))
      const [scx, scy] = iso(gx, gy, L0 - 0.05)
      shadow.setAttribute('cx', scx.toFixed(1))
      shadow.setAttribute('cy', scy.toFixed(1))

      const faces: Face[] = []
      interface Panel {
        k: number
        u0: number
        u1: number
        v0: number
        v1: number
        fill: string
      }
      const box = (bcx: number, hl: number, hw: number, h: number, base: [number, number, number], top: string, panels: Panel[] = []) => {
        const lc: P[] = [
          [bcx + hl, hw],
          [bcx + hl, -hw],
          [bcx - hl, -hw],
          [bcx - hl, hw],
        ]
        const wc = lc.map(([lx, ly]): P => [gx + lx * cos - ly * sin, gy + lx * sin + ly * cos])
        const bp = wc.map(([wx, wy]) => iso(wx, wy, L0))
        const tp = wc.map(([wx, wy]) => iso(wx, wy, L0 + h))
        for (let k = 0; k < 4; k++) {
          const a = lc[k]
          const b = lc[(k + 1) % 4]
          const mx = (a[0] + b[0]) / 2 - bcx
          const my = (a[1] + b[1]) / 2
          const nx = mx * cos - my * sin
          const ny = mx * sin + my * cos
          const nl = Math.hypot(nx, ny) || 1
          const nX = nx / nl
          const nY = ny / nl
          if (nX + nY <= 0.05) continue // грань отвернута от камеры
          const shade = 0.66 + 0.34 * Math.max(0, (nX - nY) / Math.SQRT2)
          const depth = gx + gy + mx * cos - my * sin + (mx * sin + my * cos) + k * 0.001
          const p0 = bp[k]
          const p1 = bp[(k + 1) % 4]
          const p2 = tp[(k + 1) % 4]
          const p3 = tp[k]
          faces.push({
            points: [p0, p1, p2, p3],
            fill: `rgb(${Math.round(base[0] * shade)},${Math.round(base[1] * shade)},${Math.round(base[2] * shade)})`,
            depth,
          })
          // декали на грани: билинейная вставка (u — вдоль низа, v — вверх)
          for (const pn of panels) {
            if (pn.k !== k) continue
            const uv = (u: number, v: number): P => lerp(lerp(p0, p1, u), lerp(p3, p2, u), v)
            faces.push({
              points: [uv(pn.u0, pn.v0), uv(pn.u1, pn.v0), uv(pn.u1, pn.v1), uv(pn.u0, pn.v1)],
              fill: pn.fill,
              depth: depth + 0.002,
            })
          }
        }
        faces.push({ points: tp, fill: top, depth: gx + gy + 10 }) // крыша поверх граней
      }
      box(-0.14, 0.34, 0.24, 0.5, [39, 64, 95], 'rgb(52,82,120)', [
        { k: 1, u0: 0.06, u1: 0.94, v0: 0.42, v1: 0.6, fill: 'rgba(90,200,250,0.28)' }, // полоса на борту
        { k: 3, u0: 0.06, u1: 0.94, v0: 0.42, v1: 0.6, fill: 'rgba(90,200,250,0.28)' },
        { k: 2, u0: 0.15, u1: 0.85, v0: 0.15, v1: 0.9, fill: 'rgba(10,18,30,0.22)' }, // задние двери
      ])
      box(0.36, 0.16, 0.22, 0.3, [27, 46, 74], 'rgb(70,110,150)', [
        { k: 0, u0: 0.12, u1: 0.88, v0: 0.5, v1: 0.95, fill: 'rgba(150,210,255,0.6)' }, // лобовое стекло
        { k: 0, u0: 0.08, u1: 0.92, v0: 0.02, v1: 0.3, fill: 'rgba(10,18,30,0.5)' }, // бампер/решётка
        { k: 1, u0: 0.15, u1: 0.8, v0: 0.55, v1: 0.9, fill: 'rgba(150,210,255,0.45)' }, // боковое стекло
        { k: 3, u0: 0.15, u1: 0.8, v0: 0.55, v1: 0.9, fill: 'rgba(150,210,255,0.45)' },
      ])

      faces.sort((a, b) => a.depth - b.depth)
      faces.forEach((face, fi) => {
        const el = slots[fi]
        if (!el) return
        el.setAttribute('points', pts(face.points))
        el.setAttribute('fill', face.fill)
        el.removeAttribute('display')
        g.appendChild(el)
      })
      for (let fi = faces.length; fi < slots.length; fi++) slots[fi].setAttribute('display', 'none')

      // колёса: только на бортах, повёрнутых к камере
      const wl: [number, number][] = [
        [0.3, 0.26],
        [-0.3, 0.26],
        [0.3, -0.26],
        [-0.3, -0.26],
      ]
      wl.forEach(([lx, ly], wi) => {
        const el = wheels[wi]
        const s = Math.sign(ly)
        if (-s * sin + s * cos <= 0.05) {
          el.setAttribute('display', 'none')
          return
        }
        const wx = gx + lx * cos - ly * sin
        const wy = gy + lx * sin + ly * cos
        const [px, py] = iso(wx, wy, L0 - 0.04)
        el.setAttribute('cx', px.toFixed(1))
        el.setAttribute('cy', py.toFixed(1))
        el.removeAttribute('display')
        g.appendChild(el)
      })

      const [bx, by] = iso(gx + 0.36 * cos, gy + 0.36 * sin, L0 + 0.32)
      beacon.setAttribute('cx', bx.toFixed(1))
      beacon.setAttribute('cy', by.toFixed(1))
      g.appendChild(beacon)

      // окно журнала разгрузки: появляется на остановке, строки бегут вниз
      if (log) {
        const visible = ft >= 0.34 && ft <= 0.57
        const fade = ft < 0.38 ? (ft - 0.34) / 0.04 : ft > 0.53 ? (0.57 - ft) / 0.04 : 1
        log.setAttribute('opacity', (visible ? Math.max(0, Math.min(1, fade)) : 0).toFixed(3))
        const p = Math.min(1, Math.max(0, (ft - 0.34) / 0.23))
        logLines.forEach((el, i) => {
          el.setAttribute('y', (162 + ((i * 11 + p * 77) % 88)).toFixed(1))
        })
      }

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <g>
      {/* осевые линии подъездной дороги и внутриплощадочного проезда */}
      <line x1={-54} y1={321} x2={344} y2={520} stroke="rgba(255,255,255,0.10)" strokeWidth="1.4" strokeDasharray="9 8" />
      <line x1={175} y1={392} x2={114} y2={359} stroke="rgba(255,255,255,0.08)" strokeWidth="1.4" strokeDasharray="6 7" />
      <g ref={gRef} opacity={0}>
        <ellipse data-k="sh" cx={0} cy={0} rx={20} ry={5.5} fill="rgba(0,0,0,0.3)" />
        {[0, 1, 2, 3].map((i) => (
          <ellipse key={i} data-wh={i} rx={4} ry={2.2} fill="#0B1524" stroke="rgba(180,200,230,0.5)" strokeWidth="0.7" />
        ))}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <polygon key={i} data-fc={i} points="" stroke="rgba(195,218,248,0.5)" strokeWidth="0.7" strokeLinejoin="round" />
        ))}
        <circle data-k="bc" cx={0} cy={0} r={1.8} fill="#FF9F0A" className="animate-soft-pulse" />
      </g>

      {/* интерактивное окно журнала разгрузки над левым углом площадки */}
      <g ref={logRef} opacity={0}>
        <rect x={10} y={135} width={150} height={104} rx={10} fill="rgba(10,16,28,0.9)" stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
        <rect x={10} y={135} width={150} height={19} rx={9} fill="rgba(255,255,255,0.07)" />
        <line x1={10} y1={154} x2={160} y2={154} stroke="rgba(255,255,255,0.18)" strokeWidth="0.8" />
        <circle cx={20} cy={144.5} r={2.4} fill="#FF5F57" />
        <circle cx={28.5} cy={144.5} r={2.4} fill="#FEBC2E" />
        <circle cx={37} cy={144.5} r={2.4} fill="#28C840" />
        <text x={46} y={147.5} fontSize="7.5" fill="rgba(255,255,255,0.65)" fontFamily="ui-monospace, monospace" letterSpacing="1">
          ЖУРНАЛ ПОСТАВКИ
        </text>
        <clipPath id="truckLogClip">
          <rect x={14} y={158} width={142} height={77} rx={4} />
        </clipPath>
        <g clipPath="url(#truckLogClip)">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <rect
              key={i}
              data-ln={i}
              x={18}
              y={162 + i * 11}
              width={52 + ((i * 41) % 82)}
              height={5.5}
              rx={2.75}
              fill={i % 3 === 0 ? 'rgba(90,200,250,0.55)' : i % 3 === 1 ? 'rgba(48,209,88,0.5)' : 'rgba(255,255,255,0.4)'}
            />
          ))}
        </g>
      </g>
    </g>
  )
}

/**
 * Бионическая собака-робот — объёмная модель, проецируемая той же iso-функцией:
 * корпус, голова и сенсор — 3D-боксы с отбраковкой граней, лапы — трёхзвенные
 * полилинии с рысью (диагональные пары), патруль по маршруту с плавным разворотом.
 */
function RoboDog({
  lv,
  from,
  to,
  beam,
  targets,
  orbit,
  hot,
  period = 10,
}: {
  lv: number
  from: [number, number]
  to: [number, number]
  beam?: [P, P]
  targets?: P[]
  orbit?: boolean
  hot?: boolean
  period?: number
}) {
  const gRef = useRef<SVGGElement | null>(null)
  const hotRef = useRef(hot)
  hotRef.current = hot

  useEffect(() => {
    const g = gRef.current
    if (!g) return
    const slots = [...g.querySelectorAll('[data-bf]')] as SVGPolygonElement[]
    const legsFar = [...g.querySelectorAll('[data-lg-f]')] as SVGPolylineElement[]
    const legsNear = [...g.querySelectorAll('[data-lg-n]')] as SVGPolylineElement[]
    const eye = g.querySelector('[data-eye]') as SVGCircleElement
    const beamPoly = g.querySelector('[data-bm]') as SVGPolygonElement
    const beamLines = [...g.querySelectorAll('[data-bl]')] as SVGLineElement[]
    const beamRing = g.querySelector('[data-br]') as SVGEllipseElement
    const halo = g.querySelector('[data-hl]') as SVGEllipseElement

    const D = period * 1000
    const t0 = performance.now()
    const yawRef = { v: Math.atan2(to[1] - from[1], to[0] - from[0]) }
    let phase = 0
    let last = t0
    let raf = 0

    // стены и перегородки этажа для рейкаста луча (внешний контур + PARTITION_WALLS)
    const roomWalls: [number, number, number, number][] = [
      [0.15, 0.15, 4.85, 0.15],
      [4.85, 0.15, 4.85, 3.85],
      [4.85, 3.85, 0.15, 3.85],
      [0.15, 3.85, 0.15, 0.15],
      ...PARTITION_WALLS[Math.max(0, Math.round(lv)) % PARTITION_WALLS.length].map(
        ({ a, b }) => [a[0], a[1], b[0], b[1]] as [number, number, number, number]
      ),
    ]

    const LEGH = 0.22
    const BH = 0.16
    const BL = 0.6
    const BW = 0.24
    // передние/задние × лево/право, фаза рыси: диагональные пары
    const LEGS = [
      { fx: 0.21, sy: 1, off: 0 },
      { fx: 0.21, sy: -1, off: 0.5 },
      { fx: -0.21, sy: 1, off: 0.5 },
      { fx: -0.21, sy: -1, off: 0 },
    ]

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const u = ((((now - t0) / D) % 2) + 2) % 2
      const f = u < 1 ? u : 2 - u
      const dir = u < 1 ? 1 : -1
      const gx = from[0] + (to[0] - from[0]) * f
      const gy = from[1] + (to[1] - from[1]) * f

      const targetYaw = Math.atan2((to[1] - from[1]) * dir, (to[0] - from[0]) * dir)
      let dy = targetYaw - yawRef.v
      while (dy > Math.PI) dy -= 2 * Math.PI
      while (dy < -Math.PI) dy += 2 * Math.PI
      yawRef.v += dy * Math.min(1, dt * 5)
      const yaw = yawRef.v
      const cos = Math.cos(yaw)
      const sin = Math.sin(yaw)

      const turning = Math.abs(dy) > 0.3
      if (!turning) phase += dt * 7.5
      const bob = turning ? 0 : 0.012 * Math.sin(phase * 2)

      const proj = (lx: number, ly: number, lz: number): P =>
        iso(gx + lx * cos - ly * sin, gy + lx * sin + ly * cos, lv + lz)

      // грани объёмных частей
      interface Face {
        points: P[]
        fill: string
        depth: number
      }
      const faces: Face[] = []
      const emit = (cx: number, hl: number, hw: number, z0: number, z1: number, base: [number, number, number], top: string) => {
        const lc: P[] = [
          [cx + hl, hw],
          [cx + hl, -hw],
          [cx - hl, -hw],
          [cx - hl, hw],
        ]
        const bp = lc.map(([lx, ly]) => proj(lx, ly, z0))
        const tp = lc.map(([lx, ly]) => proj(lx, ly, z1))
        for (let k = 0; k < 4; k++) {
          const a = lc[k]
          const b = lc[(k + 1) % 4]
          const mx = (a[0] + b[0]) / 2 - cx
          const my = (a[1] + b[1]) / 2
          const nx = mx * cos - my * sin
          const ny = mx * sin + my * cos
          if (nx + ny <= 0.05) continue
          const shade = 0.66 + 0.34 * Math.max(0, (nx - ny) / Math.SQRT2)
          faces.push({
            points: [bp[k], bp[(k + 1) % 4], tp[(k + 1) % 4], tp[k]],
            fill: `rgb(${Math.round(base[0] * shade)},${Math.round(base[1] * shade)},${Math.round(base[2] * shade)})`,
            depth: nx + ny + k * 0.001,
          })
        }
        faces.push({ points: tp, fill: top, depth: 10 })
      }
      emit(0, BL / 2, BW / 2, LEGH + bob, LEGH + BH + bob, [26, 40, 64], 'rgb(52,74,105)') // корпус
      emit(BL / 2 + 0.13, 0.11, 0.085, LEGH + 0.05 + bob, LEGH + 0.19 + bob, [26, 40, 64], 'rgb(45,65,92)') // голова
      emit(0.02, 0.09, 0.075, LEGH + BH + bob, LEGH + BH + 0.07 + bob, [12, 22, 38], 'rgb(80,140,190)') // сенсор

      faces.sort((a, b) => a.depth - b.depth)
      faces.forEach((face, fi) => {
        const el = slots[fi]
        if (!el) return
        el.setAttribute('points', pts(face.points))
        el.setAttribute('fill', face.fill)
        el.removeAttribute('display')
        g.appendChild(el)
      })
      for (let fi = faces.length; fi < slots.length; fi++) slots[fi].setAttribute('display', 'none')

      // лапы: рысь — дальняя пара под корпус, ближняя поверх
      const legPts = LEGS.map((leg) => {
        const c = (((phase / (2 * Math.PI)) + leg.off) % 1 + 1) % 1
        let fxOff = 0
        let fz = 0
        if (!turning) {
          if (c < 0.55) fxOff = 0.07 * (1 - (2 * c) / 0.55)
          else {
            const v = (c - 0.55) / 0.45
            fxOff = -0.07 + 0.14 * v
            fz = 0.055 * Math.sin(Math.PI * v)
          }
        }
        const sideY = leg.sy * 0.125
        const hip = proj(leg.fx, sideY * 0.9, LEGH + bob)
        const knee = proj((leg.fx + leg.fx + fxOff) / 2 + (leg.fx > 0 ? -0.055 : 0.055), sideY, LEGH * 0.55 + bob * 0.5)
        const foot = proj(leg.fx + fxOff, sideY * 1.05, fz)
        const near = leg.sy * (cos - sin) > 0
        return { near, d: `${hip[0].toFixed(1)},${hip[1].toFixed(1)} ${knee[0].toFixed(1)},${knee[1].toFixed(1)} ${foot[0].toFixed(1)},${foot[1].toFixed(1)}` }
      })
      const far = legPts.filter((l) => !l.near)
      const near = legPts.filter((l) => l.near)
      legsFar.forEach((el, i) => {
        if (far[i]) {
          el.setAttribute('points', far[i].d)
          el.removeAttribute('display')
          g.insertBefore(el, slots[0])
        } else el.setAttribute('display', 'none')
      })
      legsNear.forEach((el, i) => {
        if (near[i]) {
          el.setAttribute('points', near[i].d)
          el.removeAttribute('display')
          g.appendChild(el)
        } else el.setAttribute('display', 'none')
      })

      // глаз-сенсор на ближнем борту головы
      const eyeSide = (cos - sin) > 0 ? 1 : -1
      const [ex, ey] = proj(BL / 2 + 0.18, eyeSide * 0.09, LEGH + 0.12 + bob)
      eye.setAttribute('cx', ex.toFixed(1))
      eye.setAttribute('cy', ey.toFixed(1))
      g.appendChild(eye)

      // сканирующий луч: круговой обзор, обход окон или качание по цели
      const showBeam = hotRef.current && !!(orbit || targets || beam)
      ;[beamPoly, ...beamLines, beamRing].forEach((el) => {
        if (el) el.setAttribute('display', showBeam ? '' : 'none')
      })
      if (showBeam) {
        const nose = proj(BL / 2 + 0.26, 0, LEGH + 0.1 + bob)
        let center: P | null = null
        let t1: P | null = null
        let t2: P | null = null
        let fan: P[] | null = null
        if (orbit) {
          // круговой луч-рейкаст: каждый луч веера обрезается ближайшей стеной/перегородкой
          const a = -Math.PI / 2 + ((now - t0) / 6000) * 2 * Math.PI
          const R = 2.3
          const da = Math.atan(0.24 / R)
          const cast = (ang: number): P => {
            const dx = Math.cos(ang)
            const dyy = Math.sin(ang)
            let t = R
            for (const [x1, y1, x2, y2] of roomWalls) {
              const sx = x2 - x1
              const sy = y2 - y1
              const den = dx * sy - dyy * sx
              if (Math.abs(den) < 1e-9) continue
              const ox = x1 - gx
              const oy = y1 - gy
              const tt = (ox * sy - oy * sx) / den
              const uu = (ox * dyy - oy * dx) / den
              if (tt > 0.01 && uu >= 0 && uu <= 1 && tt < t) t = tt
            }
            return iso(gx + dx * t, gy + dyy * t, lv + LEGH + 0.08 + bob)
          }
          fan = [-1, -0.5, 0, 0.5, 1].map((k) => cast(a + k * da))
          center = fan[2]
          t1 = fan[0]
          t2 = fan[4]
        } else if (targets && targets.length > 1) {
          const n = targets.length
          const s = ((((now - t0) / D) % 1) + 1) % 1
          const seg = Math.floor(s * n)
          const uu = s * n - seg
          const e = uu < 0.72 ? 0 : (uu - 0.72) / 0.28
          const a2 = targets[seg]
          const b2 = targets[(seg + 1) % n]
          center = [a2[0] + (b2[0] - a2[0]) * e, a2[1] + (b2[1] - a2[1]) * e]
        } else if (beam) {
          const mx = (beam[0][0] + beam[1][0]) / 2
          const my = (beam[0][1] + beam[1][1]) / 2
          const dx0 = mx - nose[0]
          const dy0 = my - nose[1]
          const len0 = Math.hypot(dx0, dy0) || 1
          const sw = Math.sin((now - t0) / 1300) * 16
          center = [mx + (-dy0 / len0) * sw, my + (dx0 / len0) * sw]
        }
        if (center) {
          if (!t1 || !t2) {
            const dx = center[0] - nose[0]
            const dyy = center[1] - nose[1]
            const len = Math.hypot(dx, dyy) || 1
            const half = 9
            t1 = [center[0] - (-dyy / len) * half, center[1] - (dx / len) * half]
            t2 = [center[0] + (-dyy / len) * half, center[1] + (dx / len) * half]
          }
          beamPoly.setAttribute('points', fan ? pts([nose, ...fan]) : pts([nose, t1, t2]))
          beamLines[0].setAttribute('x1', nose[0].toFixed(1))
          beamLines[0].setAttribute('y1', nose[1].toFixed(1))
          beamLines[0].setAttribute('x2', t1[0].toFixed(1))
          beamLines[0].setAttribute('y2', t1[1].toFixed(1))
          beamLines[1].setAttribute('x1', nose[0].toFixed(1))
          beamLines[1].setAttribute('y1', nose[1].toFixed(1))
          beamLines[1].setAttribute('x2', t2[0].toFixed(1))
          beamLines[1].setAttribute('y2', t2[1].toFixed(1))
          beamRing.setAttribute('cx', center[0].toFixed(1))
          beamRing.setAttribute('cy', center[1].toFixed(1))
          g.appendChild(beamPoly)
          beamLines.forEach((el) => g.appendChild(el))
          g.appendChild(beamRing)
        }
      }

      // кольцо ИИ-контроля и общая прозрачность
      const [hx2, hy2] = iso(gx, gy, lv)
      halo.setAttribute('cx', hx2.toFixed(1))
      halo.setAttribute('cy', (hy2 - 8).toFixed(1))
      halo.setAttribute('display', hotRef.current ? '' : 'none')
      g.setAttribute('opacity', hotRef.current ? '1' : '0.3')

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <g ref={gRef} className="transition-opacity duration-500">
      {[0, 1].map((i) => (
        <polyline key={`f${i}`} data-lg-f={i} points="" fill="none" stroke="rgba(110,125,150,0.75)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <polygon key={i} data-bf={i} points="" stroke="rgba(195,218,248,0.4)" strokeWidth="0.6" strokeLinejoin="round" />
      ))}
      {[0, 1].map((i) => (
        <polyline key={`n${i}`} data-lg-n={i} points="" fill="none" stroke="rgba(215,230,250,0.95)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      <circle data-eye cx={0} cy={0} r={1.4} fill="#5AC8FA" />
      <ellipse data-hl cx={0} cy={0} rx={17} ry={7} fill="none" stroke="rgba(48,209,88,0.8)" strokeWidth="1.2" strokeDasharray="5 4" className="animate-soft-pulse" />
      <polygon data-bm points="" fill="rgba(255,69,58,0.2)" className="scan-pulse" />
      <line data-bl stroke="rgba(255,140,130,0.85)" strokeWidth="1.3" strokeDasharray="4 4" className="mep-flow" />
      <line data-bl stroke="rgba(255,140,130,0.85)" strokeWidth="1.3" strokeDasharray="4 4" className="mep-flow" />
      <ellipse data-br cx={0} cy={0} rx={8} ry={4.5} fill="none" stroke="rgba(255,140,130,0.75)" strokeWidth="1" className="animate-soft-pulse" />
    </g>
  )
}

/** Квадрокоптер, сканирующий кровлю здания сверху. */
function Drone({ hot }: { hot?: boolean }) {
  const cx = 390
  const cy = 50
  const gRef = useRef<SVGGElement>(null)
  const hotRef = useRef(hot)
  hotRef.current = hot

  useEffect(() => {
    const g = gRef.current
    if (!g) return
    const wedge = g.querySelector('[data-dw]') as SVGPolygonElement
    const [l1, l2, lc] = [...g.querySelectorAll('[data-dl]')] as SVGLineElement[]
    const ring = g.querySelector('[data-dr]') as SVGEllipseElement
    const spot = g.querySelector('[data-ds]') as SVGEllipseElement
    const apex: P = [cx, cy + 13]
    const t0 = performance.now()
    let raf = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const show = !!hotRef.current
      ;[wedge, l1, l2, lc, ring, spot].forEach((el) => el.setAttribute('display', show ? '' : 'none'))
      if (!show) return
      // зигзаг-развёртка пятна по правой половине крыши (gx 2.5–4.85, gy 0.3–3.7)
      const T = 9000
      const ROWS = 6
      const s = (((now - t0) / T) % 1 + 1) % 1
      const row = Math.floor(s * ROWS)
      const u = s * ROWS - row
      const back = row % 2 === 1
      const gx = 2.55 + 2.3 * (back ? 1 - u : u)
      const gy = 0.3 + ((row + 0.5) / ROWS) * 3.4
      const p = iso(gx, gy, FLOORS)
      const dx = p[0] - apex[0]
      const dy = p[1] - apex[1]
      const len = Math.hypot(dx, dy) || 1
      const px = (-dy / len) * 8
      const py = (dx / len) * 8
      const a: P = [p[0] + px, p[1] + py]
      const b: P = [p[0] - px, p[1] - py]
      wedge.setAttribute('points', pts([apex, a, b]))
      l1.setAttribute('x2', a[0].toFixed(1))
      l1.setAttribute('y2', a[1].toFixed(1))
      l2.setAttribute('x2', b[0].toFixed(1))
      l2.setAttribute('y2', b[1].toFixed(1))
      lc.setAttribute('x2', p[0].toFixed(1))
      lc.setAttribute('y2', p[1].toFixed(1))
      ring.setAttribute('cx', p[0].toFixed(1))
      ring.setAttribute('cy', p[1].toFixed(1))
      spot.setAttribute('cx', p[0].toFixed(1))
      spot.setAttribute('cy', p[1].toFixed(1))
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <g>
      {/* луч сканирует правую половину крыши: пятно ездит зигзагом по плоскости кровли, луч мерцает */}
      <clipPath id="droneRoofClip">
        <polygon points={pts([iso(0, 0, FLOORS), iso(GX, 0, FLOORS), iso(GX, GY, FLOORS), iso(0, GY, FLOORS)])} />
        <circle cx={cx} cy={cy + 13} r={14} />
      </clipPath>
      <g clipPath="url(#droneRoofClip)">
        <g ref={gRef}>
          <animate
            attributeName="opacity"
            values="1;0.1;1"
            keyTimes="0;0.45;1"
            calcMode="discrete"
            dur="0.32s"
            repeatCount="indefinite"
          />
          <polygon data-dw fill="rgba(255,69,58,0.16)" />
          <line data-dl x1={cx} y1={cy + 13} stroke="rgba(255,140,130,0.8)" strokeWidth="1.3" strokeDasharray="4 4" className="mep-flow" />
          <line data-dl x1={cx} y1={cy + 13} stroke="rgba(255,140,130,0.8)" strokeWidth="1.3" strokeDasharray="4 4" className="mep-flow" />
          <line data-dl x1={cx} y1={cy + 13} stroke="rgba(255,170,160,0.9)" strokeWidth="1.1" strokeDasharray="3 5" className="mep-flow" />
          <ellipse data-dr rx={15} ry={5} fill="none" stroke="rgba(255,140,130,0.7)" strokeWidth="1.1" strokeDasharray="5 4" />
          <ellipse data-ds rx={8} ry={3} fill="rgba(255,69,58,0.4)" />
        </g>
      </g>
      {hot && (
        <>
          {/* подсветка ИИ-контроля */}
          <circle cx={cx} cy={cy} r={22} fill="none" stroke="rgba(48,209,88,0.8)" strokeWidth="1.2" strokeDasharray="5 4" className="animate-soft-pulse" />
        </>
      )}
      {/* рама, корпус и роторы (увеличены) */}
      <g
        transform={`translate(${cx} ${cy}) scale(1.45) translate(${-cx} ${-cy})`}
        opacity={hot ? 1 : 0.3}
        className="transition-opacity duration-500"
      >
        <line x1={cx - 13} y1={cy - 7} x2={cx + 13} y2={cy + 7} stroke="rgba(210,225,245,0.8)" strokeWidth="2.2" strokeLinecap="round" />
        <line x1={cx - 13} y1={cy + 7} x2={cx + 13} y2={cy - 7} stroke="rgba(210,225,245,0.8)" strokeWidth="2.2" strokeLinecap="round" />
        <rect x={cx - 8} y={cy - 4} width={16} height={8} rx={3} fill="#12233C" stroke="rgba(200,225,255,0.6)" strokeWidth="1" />
        <rect x={cx - 3} y={cy + 4} width={6} height={4} rx={1.2} fill="rgba(90,200,250,0.4)" stroke="rgba(150,205,255,0.6)" strokeWidth="0.7" />
        {[
          [-13, -7],
          [13, 7],
          [-13, 7],
          [13, -7],
        ].map(([dx, dy], i) => (
          <g key={i} transform={`translate(${cx + dx} ${cy + dy})`}>
            <ellipse rx={8} ry={2.6} fill="rgba(150,205,255,0.14)" />
            <g className="drone-rotor">
              <line x1={-7} y1={0} x2={7} y2={0} stroke="rgba(220,235,255,0.8)" strokeWidth="1.2" strokeLinecap="round" />
            </g>
          </g>
        ))}
        <circle cx={cx - 8} cy={cy - 4} r={1.3} fill="#FF453A" className="animate-soft-pulse" />
        <circle cx={cx + 8} cy={cy + 4} r={1.3} fill="#30D158" />
      </g>
    </g>
  )
}

/** Дерево благоустройства: ствол и объёмная крона из двух эллипсов. */
function Tree({ gx, gy, s = 1 }: { gx: number; gy: number; s?: number }) {
  const [x, y] = iso(gx, gy, -0.35)
  return (
    <g>
      <ellipse cx={x} cy={y} rx={5.5 * s} ry={2.4 * s} fill="rgba(0,0,0,0.28)" />
      <line x1={x} y1={y} x2={x} y2={y - 13 * s} stroke="rgba(150,105,60,0.9)" strokeWidth={2 * s} strokeLinecap="round" />
      <ellipse cx={x} cy={y - 16 * s} rx={9.5 * s} ry={6.5 * s} fill="rgba(52,168,83,0.75)" stroke="rgba(120,220,120,0.8)" strokeWidth="1" />
      <ellipse cx={x - 2.5 * s} cy={y - 19.5 * s} rx={5 * s} ry={3.6 * s} fill="rgba(140,230,140,0.65)" />
    </g>
  )
}

/** Низкий кустарник на газоне. */
function Bush({ gx, gy }: { gx: number; gy: number }) {
  const [x, y] = iso(gx, gy, -0.35)
  return (
    <g>
      <ellipse cx={x} cy={y - 4} rx={5.5} ry={3.6} fill="rgba(52,168,83,0.7)" stroke="rgba(120,220,120,0.7)" strokeWidth="0.8" />
      <ellipse cx={x - 1.5} cy={y - 6} rx={3} ry={2.2} fill="rgba(140,230,140,0.55)" />
    </g>
  )
}

/** Плоская площадка земли: газон, тротуар или асфальт. */
function GroundPatch({ x0, y0, x1, y1, fill, stroke, sw = 1 }: { x0: number; y0: number; x1: number; y1: number; fill: string; stroke: string; sw?: number }) {
  return (
    <polygon
      points={pts([iso(x0, y0, -0.35), iso(x1, y0, -0.35), iso(x1, y1, -0.35), iso(x0, y1, -0.35)])}
      fill={fill}
      stroke={stroke}
      strokeWidth={sw}
    />
  )
}

const LAWN = { fill: 'rgba(52,168,83,0.22)', stroke: 'rgba(120,220,120,0.55)' }
const PAVE = { fill: 'rgba(215,226,242,0.3)', stroke: 'rgba(240,246,255,0.5)', sw: 1.1 }
const ASPHALT = { fill: 'rgba(90,100,115,0.55)', stroke: 'rgba(180,195,215,0.5)', sw: 1.1 }

/** Припаркованный автомобиль: колёса, кузов, кабина/клин-нос, решётка. */
function ParkedCar({
  gx,
  gy,
  cfg,
}: {
  gx: number
  gy: number
  cfg: {
    w: number
    d: number
    h: number
    top: string
    side: string
    cab: { x: number; w: number; h: number; top: string }
    wedge?: boolean
    grille?: boolean
  }
}) {
  const lv = -0.36
  const wheels: [number, number][] = [
    [gx + 0.14, gy + cfg.d - 0.02],
    [gx + cfg.w - 0.14, gy + cfg.d - 0.02],
    [gx + cfg.w - 0.02, gy + 0.12],
    [gx + cfg.w - 0.02, gy + cfg.d - 0.14],
  ]
  return (
    <g>
      {wheels.map(([px, py], i) => {
        const [x, y] = iso(px, py, lv)
        return <ellipse key={i} cx={x} cy={y} rx={2.6} ry={1.6} fill="rgba(8,10,14,0.9)" />
      })}
      <Box g0x={gx} g0y={gy} w={cfg.w} d={cfg.d} lv={lv} h={cfg.h} topFill={cfg.top} swFill={cfg.side} seFill={cfg.side} />
      {cfg.wedge && (
        <polygon
          points={pts([
            iso(gx + cfg.w, gy, lv + cfg.h * 0.4),
            iso(gx + cfg.w, gy + cfg.d, lv + cfg.h * 0.4),
            iso(gx + cfg.cab.x + cfg.cab.w, gy + cfg.d, lv + cfg.h + cfg.cab.h),
            iso(gx + cfg.cab.x + cfg.cab.w, gy, lv + cfg.h + cfg.cab.h),
          ])}
          fill={cfg.top}
          stroke="rgba(255,255,255,0.3)"
          strokeWidth="0.8"
        />
      )}
      <Box
        g0x={gx + cfg.cab.x}
        g0y={gy + 0.04}
        w={cfg.cab.w}
        d={cfg.d - 0.08}
        lv={lv + cfg.h}
        h={cfg.cab.h}
        topFill={cfg.cab.top}
        swFill="rgba(20,28,40,0.85)"
        seFill="rgba(20,28,40,0.85)"
      />
      {cfg.grille && (
        <polygon
          points={pts([
            iso(gx + cfg.w, gy + cfg.d * 0.28, lv + 0.02),
            iso(gx + cfg.w, gy + cfg.d * 0.72, lv + 0.02),
            iso(gx + cfg.w, gy + cfg.d * 0.72, lv + 0.11),
            iso(gx + cfg.w, gy + cfg.d * 0.28, lv + 0.11),
          ])}
          fill="rgba(235,240,245,0.95)"
          stroke="rgba(255,255,255,0.7)"
          strokeWidth="0.6"
        />
      )}
    </g>
  )
}

/** Благоустройство за зданием и слева (рисуется до башни). */
function SiteAmenitiesBack() {
  return (
    <g>
      {/* газоны */}
      <GroundPatch x0={-1.25} y0={-1.25} x1={4.95} y1={-0.35} {...LAWN} />
      <GroundPatch x0={-1.25} y0={-0.35} x1={-0.75} y1={6.0} {...LAWN} />
      <GroundPatch x0={5.1} y0={-0.35} x1={6.25} y1={4.5} {...LAWN} />
      {/* тротуар вдоль левой грани */}
      <GroundPatch x0={-0.7} y0={-0.35} x1={-0.3} y1={6.05} {...PAVE} />
      {/* деревья */}
      <Tree gx={0.9} gy={-0.85} s={1} />
      <Tree gx={2.5} gy={-0.95} s={1.1} />
      <Tree gx={4.1} gy={-0.8} s={0.95} />
      <Tree gx={-1.0} gy={0.9} s={1.05} />
      <Tree gx={-1.0} gy={2.6} s={1.15} />
      <Tree gx={-1.0} gy={4.4} s={1} />
      <Tree gx={5.7} gy={1.0} s={1} />
      <Tree gx={5.7} gy={3.2} s={1.1} />
      {/* кусты вдоль левого тротуара */}
      <Bush gx={-0.5} gy={1.6} />
      <Bush gx={-0.5} gy={3.6} />
      <Bush gx={-0.5} gy={5.3} />
    </g>
  )
}

/** Благоустройство перед зданием: площадь у входа, тротуар, парковка (рисуется после башни). */
function SiteAmenitiesFront() {
  const stalls = [5.1, 5.65, 6.2, 6.75]
  const cars = [
    {
      gy: 4.6,
      cfg: { w: 1.02, d: 0.5, h: 0.24, top: 'rgba(34,36,42,0.95)', side: 'rgba(18,20,26,0.92)', cab: { x: 0.26, w: 0.52, h: 0.16, top: 'rgba(95,105,118,0.85)' }, grille: true },
    },
    {
      gy: 5.72,
      cfg: { w: 0.98, d: 0.46, h: 0.14, top: 'rgba(228,42,36,0.92)', side: 'rgba(165,26,22,0.9)', cab: { x: 0.1, w: 0.4, h: 0.15, top: 'rgba(35,40,50,0.9)' } },
    },
    {
      gy: 6.76,
      cfg: { w: 1.0, d: 0.46, h: 0.12, top: 'rgba(248,208,40,0.92)', side: 'rgba(195,152,20,0.9)', cab: { x: 0.22, w: 0.42, h: 0.16, top: 'rgba(35,40,50,0.9)' }, wedge: true },
    },
  ]
  return (
    <g>
      {/* площадь перед входом и проходы у подиума */}
      <GroundPatch x0={-0.6} y0={4.55} x1={1.0} y1={6.02} {...PAVE} />
      <GroundPatch x0={3.0} y0={4.55} x1={4.5} y1={6.02} {...PAVE} />
      {/* тротуар вдоль переднего края */}
      <GroundPatch x0={-1.25} y0={6.05} x1={6.28} y1={7.25} {...PAVE} />
      {/* парковка: асфальт, разметка карманов, знак P */}
      <GroundPatch x0={4.55} y0={4.55} x1={6.25} y1={7.2} {...ASPHALT} />
      {stalls.map((gy) => {
        const [x1, y1] = iso(4.62, gy, -0.35)
        const [x2, y2] = iso(6.2, gy, -0.35)
        return <line key={gy} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.75)" strokeWidth="1.1" />
      })}
      {cars.map((c) => (
        <ParkedCar key={c.gy} gx={5.15} gy={c.gy} cfg={c.cfg} />
      ))}
      {(() => {
        const [x, y] = iso(4.85, 5.38, -0.35)
        return (
          <g>
            <line x1={x} y1={y} x2={x} y2={y - 14} stroke="rgba(200,215,235,0.8)" strokeWidth="1.4" />
            <rect x={x - 5.5} y={y - 24} width={11} height={11} rx={1.5} fill="#2E6BE6" stroke="rgba(255,255,255,0.8)" strokeWidth="1" />
            <text x={x} y={y - 15.5} fontSize="8" fontWeight="700" fill="#FFFFFF" textAnchor="middle">P</text>
          </g>
        )
      })()}
      {/* озеленение у входа */}
      <Tree gx={0.2} gy={5.35} s={1.1} />
      <Tree gx={3.9} gy={5.45} s={1} />
      <Bush gx={0.55} gy={6.4} />
      <Bush gx={3.45} gy={6.4} />
    </g>
  )
}

export function HeroInteractive() {
  const { hero } = useContent()
  const [activeId, setActiveId] = useState<LifecycleStage['id']>('build')
  const [showStructure, setShowStructure] = useState(true)
  const [showEngineering, setShowEngineering] = useState(true)
  const [showTelemetry, setShowTelemetry] = useState(true)
  const [showSkud, setShowSkud] = useState(true)
  const [showAI, setShowAI] = useState(true)
  const [showSupply, setShowSupply] = useState(true)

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
                className="flex max-w-full flex-wrap justify-center rounded-full bg-white/[0.08] p-1 backdrop-blur-md"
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
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all sm:px-4 sm:text-[13px] ${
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
                    viewBox="0 0 620 480"
                    className="mx-auto h-72 w-full sm:h-[26rem]"
                    fill="none"
                    role="img"
                    aria-label={`Интерактивная 3D-схема объекта: ${activeStage.label}`}
                  >
                    <defs>
                      <linearGradient id="planeBlue" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#2997FF" stopOpacity="0.32" />
                        <stop offset="100%" stopColor="#5AC8FA" stopOpacity="0.06" />
                      </linearGradient>
                      <linearGradient id="planeSite" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#2997FF" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#5AC8FA" stopOpacity="0.03" />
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

                    {/* Плоскость-основание с разбивочной сеткой и маркировкой осей */}
                    <polygon
                      points={pts([iso(-1.3, -1.3, -0.4), iso(6.3, -1.3, -0.4), iso(6.3, 7.3, -0.4), iso(-1.3, 7.3, -0.4)])}
                      fill="rgba(255,255,255,0.025)"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="1"
                    />
                    {Array.from({ length: GX + 1 }, (_, g) => {
                      const [ax, ay] = iso(g, -1.3, -0.4)
                      const [bx, by] = iso(g, 7.2, -0.4)
                      return <line key={g} x1={ax} y1={ay} x2={bx} y2={by} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                    })}
                    {Array.from({ length: GY + 1 }, (_, g) => {
                      const [cx, cy] = iso(-1.3, g, -0.4)
                      const [dx, dy2] = iso(6.3, g, -0.4)
                      return <line key={g} x1={cx} y1={cy} x2={dx} y2={dy2} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                    })}
                    {/* осевые марки: 1–6 с юга, А–Д с востока (на «Эксплуатации» скрыты) */}
                    {activeId !== 'operate' && Array.from({ length: GX + 1 }, (_, g) => {
                      const [x, y] = iso(g, 6.5, -0.4)
                      return (
                        <g key={g}>
                          <circle cx={x} cy={y} r="6.5" fill="#0B1524" stroke="rgba(255,255,255,0.35)" strokeWidth="0.9" />
                          <text x={x} y={y + 3} fontSize="8" fill="rgba(255,255,255,0.65)" textAnchor="middle" fontFamily="ui-monospace, monospace">
                            {g + 1}
                          </text>
                        </g>
                      )
                    })}
                    {activeId !== 'operate' && ['А', 'Б', 'В', 'Г', 'Д'].map((ch, g) => {
                      const [x, y] = iso(6.05, g, -0.4)
                      return (
                        <g key={ch}>
                          <circle cx={x} cy={y} r="6.5" fill="#0B1524" stroke="rgba(255,255,255,0.35)" strokeWidth="0.9" />
                          <text x={x} y={y + 3} fontSize="8" fill="rgba(255,255,255,0.65)" textAnchor="middle">
                            {ch}
                          </text>
                        </g>
                      )
                    })}

                    {/* Эксплуатация: благоустройство за и слева от башни */}
                    {activeId === 'operate' && <SiteAmenitiesBack />}

                    {/* Задний план стройплощадки: кран и дальние грани забора */}
                    {activeId === 'build' && (
                      <g>
                        <TowerCrane />
                        <Fence
                          edges={[
                            [-0.7, -0.7, 5.7, -0.7],
                            [-0.7, -0.7, -0.7, 6.7],
                          ]}
                          dim
                        />
                      </g>
                    )}

                    {/* Башня: каркас, перегородки, остекление, плоская кровля */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: activeId === 'build' || showStructure ? 1 : 0.14 }}
                    >
                      <Slab
                        level={0}
                        topFill={activeId === 'build' ? 'url(#planeSite)' : 'url(#planeGlass)'}
                        topStroke={activeId === 'build' ? '#5AC8FA' : 'rgba(255,255,255,0.26)'}
                      />
                      <Core />
                      {Array.from({ length: FLOORS }, (_, lv) => (
                        <g key={lv}>
                          <Partitions level={lv} />
                          <Columns level={lv} dashed={lv === FLOORS - 1 && activeId === 'build'} />
                          {activeId !== 'build' && (
                            <GlassEdges level={lv} x0={0} y0={0} x1={GX} y1={GY} doorAt={lv === 0 ? 8 : undefined} />
                          )}
                          <Slab
                            level={lv + 1}
                            topFill={
                              lv + 1 === FLOORS
                                ? activeId === 'operate'
                                  ? 'url(#planeGreen)'
                                  : activeId === 'build'
                                    ? 'rgba(255,159,10,0.05)'
                                    : 'url(#planeGlass)'
                                : activeId === 'build'
                                  ? 'url(#planeSite)'
                                  : activeId === 'design' && lv + 1 === FLOORS - 1
                                    ? 'url(#planeBlue)'
                                    : 'url(#planeGlass)'
                            }
                            topStroke={
                              lv + 1 === FLOORS
                                ? activeId === 'operate'
                                  ? '#30D158'
                                  : activeId === 'build'
                                    ? '#FF9F0A'
                                    : 'rgba(255,255,255,0.35)'
                                : activeId === 'build'
                                  ? '#5AC8FA'
                                  : activeId === 'design' && lv + 1 === FLOORS - 1
                                    ? '#2997FF'
                                    : 'rgba(255,255,255,0.28)'
                            }
                            dashed={lv + 1 === FLOORS && activeId === 'build'}
                          />
                        </g>
                      ))}

                      {/* Кровля: парапет, вентиляторы, молниеприёмники */}
                      <Parapet x0={0} y0={0} x1={GX} y1={GY} lv={FLOORS} />
                      <Box g0x={0.6} g0y={0.5} w={0.55} d={0.55} lv={FLOORS} h={0.28} />
                      <Box g0x={2.2} g0y={1.3} w={0.45} d={0.45} lv={FLOORS} h={0.22} />
                      <Box g0x={3.6} g0y={2.7} w={0.6} d={0.5} lv={FLOORS} h={0.3} />
                      {[
                        [1.1, 2.6],
                        [4.4, 0.9],
                      ].map(([gx, gy], i) => {
                        const [x, yT] = iso(gx, gy, FLOORS + 0.42)
                        const [, yB] = iso(gx, gy, FLOORS + 0.05)
                        return <line key={i} x1={x} y1={yT} x2={x} y2={yB} stroke="rgba(255,255,255,0.4)" strokeWidth="1.3" />
                      })}

                      {/* Подиум 1 этаж перед башней (переговорный центр) */}
                      <Slab level={0} x0={1} y0={4} x1={3} y1={6} topFill="url(#planeGlass)" topStroke="rgba(255,255,255,0.3)" />
                      {(() => {
                        const b0 = iso(1.2, 5.05, 0)
                        const b1 = iso(2.8, 5.05, 0)
                        const t0a = iso(1.2, 5.05, 1)
                        const t1a = iso(2.8, 5.05, 1)
                        return (
                          <polygon
                            points={pts([b0, b1, [t1a[0], t1a[1] + SLAB_T], [t0a[0], t0a[1] + SLAB_T]])}
                            fill="rgba(205,220,245,0.10)"
                            stroke="rgba(255,255,255,0.17)"
                            strokeWidth="1"
                          />
                        )
                      })()}
                      <Columns level={0} x0={1} y0={4} x1={3} y1={6} />
                      {activeId !== 'build' && <GlassEdges level={0} x0={1} y0={4} x1={3} y1={6} doorAt={1} />}
                      <Slab level={1} x0={1} y0={4} x1={3} y1={6} topFill="url(#planeGlass)" topStroke="rgba(255,255,255,0.32)" />
                      <Parapet x0={1} y0={4} x1={3} y1={6} lv={1} />

                      {/* Отметки этажей (на «Эксплуатации» скрыты) */}
                      {activeId !== 'operate' && Array.from({ length: FLOORS + 1 }, (_, lv) => {
                        const [x, y] = iso(GX, 0, lv)
                        return (
                          <text
                            key={lv}
                            x={x + 14}
                            y={y + 4}
                            fontSize="9.5"
                            fill="rgba(255,255,255,0.42)"
                            fontFamily="ui-monospace, monospace"
                          >
                            {`+${(lv * 3.3).toFixed(3)}`}
                          </text>
                        )
                      })}
                    </g>

                    {/* Эксплуатация: площадь у входа, тротуар, парковка перед башней */}
                    {activeId === 'operate' && <SiteAmenitiesFront />}

                    {/* Инженерные сети: трассы по этажам + стояки (на стройплощадке скрыты) */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showEngineering && activeId !== 'build' ? 1 : 0 }}
                    >
                      {[1, 2, 3, 4].map((lv) => (
                        <MepRuns key={lv} level={lv} flow={activeId === 'design'} />
                      ))}
                      <MepRisers flow={activeId === 'design'} />
                    </g>

                    {/* Датчики мониторинга (на стройплощадке — СКУД вместо датчиков) */}
                    <g
                      className="transition-opacity duration-500"
                      style={{ opacity: showTelemetry && activeId !== 'build' ? 1 : 0 }}
                    >
                      {(
                        [
                          [0, 1, 0.55, '#30D158'],
                          [1.5, 0, 1.5, '#2997FF'],
                          [4.5, 0, 2.55, '#30D158'],
                          [5, 1, 1.5, '#FF9F0A'],
                          [5, 4, 0.6, '#5AC8FA'],
                          [2.5, 4, 3.6, '#30D158'],
                          [3.1, 2.2, 2.5, '#2997FF'],
                          [0, 4, 3.5, '#30D158'],
                          [2, 5.4, 0.55, '#5AC8FA'],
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

                    {/* Проектирование: глянцевый чек-лист кнопок слева от здания */}
                    {activeId === 'design' && (
                      <g>
                        {['Коллизии', 'ИИ нормконтроль', 'Смета', 'Экспертиза'].map((label, i) => {
                          const ly = 11 + i * 24
                          return (
                            <g key={label} className="design-label" style={{ animationDelay: `${0.25 + i * 0.7}s` }}>
                              {/* стеклянная кнопка */}
                              <rect x={2} y={ly - 10} width={146} height={20} rx={10} fill="rgba(12,20,34,0.85)" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
                              <rect x={4.5} y={ly - 8.3} width={141} height={7.5} rx={4.5} fill="rgba(255,255,255,0.1)" />
                              <line x1={9} y1={ly - 9.5} x2={141} y2={ly - 9.5} stroke="rgba(255,255,255,0.32)" strokeWidth="0.7" />
                              {/* круг галочки */}
                              <circle cx={18} cy={ly} r={7} fill="rgba(48,209,88,0.14)" stroke="rgba(48,209,88,0.7)" strokeWidth="1.1" />
                              <path
                                className="design-check"
                                d={`M14.2 ${ly} l3 3.2 l5.4 -6.2`}
                                stroke="#30D158"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                fill="none"
                                style={{ animationDelay: `${0.55 + i * 0.7}s` }}
                              />
                              <text
                                x={31}
                                y={ly + 4}
                                fontSize="11.5"
                                fontWeight="600"
                                fill="rgba(255,255,255,0.95)"
                                fontFamily="system-ui, -apple-system, sans-serif"
                                letterSpacing="0.3"
                              >
                                {label}
                              </text>
                            </g>
                          )
                        })}
                      </g>
                    )}

                    {/* Периметр площадки: ближние грани забора, камеры, КПП, техника */}
                    {activeId === 'build' && (
                      <g>
                        <Fence
                          edges={[
                            [5.7, -0.7, 5.7, 6.7],
                            [-0.7, 6.7, 2.0, 6.7],
                            [3.05, 6.7, 5.7, 6.7],
                          ]}
                        />
                        <FenceCamera gx={-0.7} gy={4.8} aim={[230, 290]} hot={showSkud} />
                        <FenceCamera gx={-0.7} gy={6.7} aim={[240, 330]} hot={showSkud} />
                        <FenceCamera gx={5.7} gy={2.2} aim={[380, 300]} hot={showSkud} />
                        <FenceCamera gx={5.7} gy={6.7} aim={[330, 330]} hot={showSkud} />
                        <Checkpoint hot={showSkud} open={showSupply} />
                        {/* фургон снабжения — въезжает через ворота и выезжает */}
                        {showSupply && <SupplyTruck />}
                        {/* бионическая собака снаружи — патрулирует вдоль фасада, сканирует окна башни и входной группы */}
                        <RoboDog lv={-0.35} from={[3.1, 5.15]} to={[4.5, 5.05]} targets={[[144, 329], [188, 350], [288, 301], [321, 317]]} hot={showAI} period={12} />
                        {/* бионическая собака внутри — патрулирует левую часть 4-го этажа, круговой обзор помещения */}
                        <RoboDog lv={3} from={[0.35, 2.4]} to={[1.6, 2.4]} orbit hot={showAI} period={9} />
                        {/* квадрокоптер — сканирует здание сверху */}
                        <Drone hot={showAI} />
                      </g>
                    )}
                  </svg>

                  {/* Interactive layer toggle bar */}
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        activeId === 'build'
                          ? setShowSupply((prev) => !prev)
                          : setShowStructure((prev) => !prev)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                        (activeId === 'build' ? showSupply : showStructure)
                          ? 'bg-white/15 text-white'
                          : 'bg-white/[0.04] text-white/40 hover:text-white/70'
                      }`}
                    >
                      {activeId === 'build' ? <Truck className="h-3.5 w-3.5" /> : <Layers className="h-3.5 w-3.5" />}
                      {activeId === 'build' ? 'Снабжение' : hero.layerButtons.structure}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        activeId === 'build'
                          ? setShowAI((prev) => !prev)
                          : setShowEngineering((prev) => !prev)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                        (activeId === 'build' ? showAI : showEngineering)
                          ? 'bg-[#2997FF]/25 text-[#5AC8FA]'
                          : 'bg-white/[0.04] text-white/40 hover:text-white/70'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {activeId === 'build' ? 'ИИ контроль' : hero.layerButtons.engineering}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        activeId === 'build'
                          ? setShowSkud((prev) => !prev)
                          : setShowTelemetry((prev) => !prev)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                        (activeId === 'build' ? showSkud : showTelemetry)
                          ? 'bg-[#30D158]/20 text-[#30D158]'
                          : 'bg-white/[0.04] text-white/40 hover:text-white/70'
                      }`}
                    >
                      <Activity className="h-3.5 w-3.5" />
                      {activeId === 'build' ? 'СКУД' : hero.layerButtons.telemetry}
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
