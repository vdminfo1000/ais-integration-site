import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CadDoc, CadEntity, Pt, Stamp } from './types'
import { aciColor, docBounds } from './dxf'
import {
  arcFrom3,
  dimGeom,
  dist,
  entityInRect,
  findSnap,
  mirrorEntity,
  offsetEntity,
  polyArea,
  polyPerimeter,
  rotateEntity,
  scaleEntity,
  translateEntity,
  type SnapKind,
} from './edit'
import { fmt } from './dxf'

export type Tool =
  | 'select' | 'pan' | 'zoomwin'
  | 'line' | 'poly' | 'rect' | 'circle' | 'arc' | 'text' | 'stamp'
  | 'dim' | 'leader' | 'point'
  | 'move' | 'copy' | 'rotate' | 'mirror' | 'scale' | 'offset'
  | 'dist' | 'area'

export type EditOp =
  | { kind: 'move' | 'copy'; dx: number; dy: number }
  | { kind: 'rotate' | 'copyrotate'; c: Pt; deg: number }
  | { kind: 'mirror' | 'copymirror'; a: Pt; b: Pt }
  | { kind: 'scale' | 'copyscale'; c: Pt; k: number }

interface View {
  k: number
  tx: number
  ty: number
}

const RAD = Math.PI / 180
const DEG = 180 / Math.PI

function arcPath(cx: number, cy: number, r: number, a1: number, a2: number): string {
  let span = (a2 - a1) % 360
  if (span <= 0) span += 360
  const x1 = cx + r * Math.cos(a1 * RAD)
  const y1 = cy + r * Math.sin(a1 * RAD)
  const x2 = cx + r * Math.cos((a1 + span) * RAD)
  const y2 = cy + r * Math.sin((a1 + span) * RAD)
  return `M ${x1} ${y1} A ${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${x2} ${y2}`
}

function entityColor(e: CadEntity, layerColor: number | undefined): string {
  return e.color ? aciColor(e.color) : aciColor(layerColor)
}

function EntityShape({
  e,
  color,
  hit,
}: {
  e: CadEntity
  color: string
  hit?: boolean
}) {
  const common = hit
    ? { stroke: 'transparent', strokeWidth: 12, fill: 'none', pointerEvents: 'stroke' as const }
    : { stroke: color, strokeWidth: 1, fill: 'none', vectorEffect: 'non-scaling-stroke' as const }
  switch (e.kind) {
    case 'line':
      return <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} {...common} />
    case 'poly':
      return e.closed ? (
        <polygon points={e.pts.map((p) => `${p.x},${p.y}`).join(' ')} {...common} />
      ) : (
        <polyline points={e.pts.map((p) => `${p.x},${p.y}`).join(' ')} {...common} />
      )
    case 'circle':
      return <circle cx={e.cx} cy={e.cy} r={e.r} {...common} />
    case 'arc':
      return <path d={arcPath(e.cx, e.cy, e.r, e.a1, e.a2)} {...common} />
    case 'ellipse': {
      const ang = (-Math.atan2(e.my, e.mx) * 180) / Math.PI
      const rr = Math.hypot(e.mx, e.my)
      return (
        <ellipse
          cx={e.cx}
          cy={e.cy}
          rx={rr}
          ry={rr * e.ratio}
          transform={`rotate(${ang} ${e.cx} ${e.cy})`}
          {...common}
        />
      )
    }
    case 'text': {
      if (hit) {
        const w = Math.max(e.text.length, 1) * e.h * 0.62
        return (
          <rect x={e.x} y={e.y - e.h} width={w} height={e.h * 1.4} fill="transparent" pointerEvents="all" />
        )
      }
      const lines = e.text.split('\n')
      return (
        <text
          x={0}
          y={0}
          transform={`translate(${e.x} ${e.y}) scale(1 -1) rotate(${-e.rot})`}
          fontSize={e.h}
          fill={color}
          stroke="none"
          style={{ fontFamily: 'Arial, sans-serif' }}
        >
          {lines.map((ln, i) => (
            <tspan key={i} x={0} dy={i === 0 ? 0 : e.h * 1.25}>
              {ln}
            </tspan>
          ))}
        </text>
      )
    }
    case 'point': {
      const s = hit ? 8 : 2
      return (
        <g>
          <path
            d={`M ${e.x - s} ${e.y} L ${e.x + s} ${e.y} M ${e.x} ${e.y - s} L ${e.x} ${e.y + s}`}
            {...common}
          />
          {!hit && (e.name || e.z !== undefined) && (
            <text
              x={e.x + s * 0.8}
              y={-e.y - s * 0.8}
              transform="scale(1 -1)"
              fontSize={Math.max(1.2, s * 0.9)}
              fill={color}
              stroke="none"
              style={{ fontFamily: 'Arial, sans-serif' }}
            >
              {[e.name, e.z !== undefined ? fmt(e.z) : ''].filter(Boolean).join(' ')}
            </text>
          )}
        </g>
      )
    }
    case 'dim': {
      const g = dimGeom(e)
      const dx = e.x2 - e.x1
      const dy = e.y2 - e.y1
      const l = Math.hypot(dx, dy) || 1
      const ux = dx / l
      const uy = dy / l
      const ov = e.h * 0.35
      const aw = e.h * 0.9
      const awh = aw * 0.32
      const px = -uy
      const py = ux
      const arrowAt = (tip: Pt, dirx: number, diry: number) =>
        `${tip.x},${tip.y} ${tip.x + dirx * aw + px * awh},${tip.y + diry * aw + py * awh} ${tip.x + dirx * aw - px * awh},${tip.y + diry * aw - py * awh}`
      if (hit) {
        return (
          <g>
            <line x1={e.x1} y1={e.y1} x2={g.d1.x} y2={g.d1.y} {...common} />
            <line x1={e.x2} y1={e.y2} x2={g.d2.x} y2={g.d2.y} {...common} />
            <line x1={g.d1.x} y1={g.d1.y} x2={g.d2.x} y2={g.d2.y} {...common} />
          </g>
        )
      }
      let ang = (Math.atan2(dy, dx) * 180) / Math.PI
      if (ang > 90 || ang <= -90) ang += 180
      const txt = e.label ?? fmt(l)
      const tx = (g.d1.x + g.d2.x) / 2 + g.n.x * Math.sign(e.off || 1) * e.h * 0.4
      const ty = (g.d1.y + g.d2.y) / 2 + g.n.y * Math.sign(e.off || 1) * e.h * 0.4
      return (
        <g>
          <line x1={e.x1 + g.n.x * ov} y1={e.y1 + g.n.y * ov} x2={g.d1.x + g.n.x * ov} y2={g.d1.y + g.n.y * ov} {...common} />
          <line x1={e.x2 + g.n.x * ov} y1={e.y2 + g.n.y * ov} x2={g.d2.x + g.n.x * ov} y2={g.d2.y + g.n.y * ov} {...common} />
          <line x1={g.d1.x} y1={g.d1.y} x2={g.d2.x} y2={g.d2.y} {...common} />
          <polygon points={arrowAt(g.d1, ux, uy)} fill={color} stroke="none" />
          <polygon points={arrowAt(g.d2, -ux, -uy)} fill={color} stroke="none" />
          <text
            x={tx}
            y={-ty}
            transform={`scale(1 -1) rotate(${-ang} ${tx} ${ty})`}
            fontSize={e.h}
            fill={color}
            stroke="none"
            textAnchor="middle"
            style={{ fontFamily: 'Arial, sans-serif' }}
          >
            {txt}
          </text>
        </g>
      )
    }
    case 'leader': {
      const ptsStr = e.pts.map((p) => `${p.x},${p.y}`).join(' ')
      if (hit) return <polyline points={ptsStr} {...common} />
      const a = e.pts[0]
      const b = e.pts[1] ?? a
      const ll = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const ux = (b.x - a.x) / ll
      const uy = (b.y - a.y) / ll
      const aw = e.h * 0.9
      const awh = aw * 0.32
      const px = -uy
      const py = ux
      const last = e.pts[e.pts.length - 1]
      return (
        <g>
          <polyline points={ptsStr} {...common} />
          <polygon
            points={`${a.x},${a.y} ${a.x + ux * aw + px * awh},${a.y + uy * aw + py * awh} ${a.x + ux * aw - px * awh},${a.y + uy * aw - py * awh}`}
            fill={color}
            stroke="none"
          />
          {e.text ? (
            <text
              x={last.x}
              y={-last.y - e.h * 0.35}
              transform="scale(1 -1)"
              fontSize={e.h}
              fill={color}
              stroke="none"
              textAnchor="end"
              style={{ fontFamily: 'Arial, sans-serif' }}
            >
              {e.text}
            </text>
          ) : null}
        </g>
      )
    }
    case 'dev': {
      if (hit) {
        return <line x1={e.ax} y1={e.ay} x2={e.bx} y2={e.by} {...common} />
      }
      const c = e.over ? '#FF453A' : '#30D158'
      const dx = e.bx - e.ax
      const dy = e.by - e.ay
      const l = Math.hypot(dx, dy) || 1
      const ux = dx / l
      const uy = dy / l
      const aw = e.h * 0.9
      const awh = aw * 0.32
      const px = -uy
      const py = ux
      const mx = (e.ax + e.bx) / 2 + px * e.h * 0.5
      const my = (e.ay + e.by) / 2 + py * e.h * 0.5
      const s = e.h * 0.4
      return (
        <g>
          <path d={`M ${e.ax - s} ${e.ay} L ${e.ax + s} ${e.ay} M ${e.ax} ${e.ay - s} L ${e.ax} ${e.ay + s}`} stroke={c} strokeWidth={1} fill="none" vectorEffect="non-scaling-stroke" />
          <line x1={e.ax} y1={e.ay} x2={e.bx} y2={e.by} stroke={c} strokeWidth={1.2} fill="none" vectorEffect="non-scaling-stroke" />
          <polygon
            points={`${e.bx},${e.by} ${e.bx - ux * aw + px * awh},${e.by - uy * aw + py * awh} ${e.bx - ux * aw - px * awh},${e.by - uy * aw - py * awh}`}
            fill={c}
            stroke="none"
          />
          {e.label ? (
            <text x={mx} y={-my} transform="scale(1 -1)" fontSize={e.h} fill={c} stroke="none" textAnchor="middle" style={{ fontFamily: 'Arial, sans-serif' }}>
              {e.label}
            </text>
          ) : null}
        </g>
      )
    }
  }
}

/* Штамп основной надписи (упрощённый ГОСТ Р 21.1101) */
export const STAMP_W = 185
export const STAMP_H = 55

function StampShape({ s, hUnit, selected }: { s: Stamp; hUnit: number; selected: boolean }) {
  const f = s.fields
  const w = STAMP_W
  const h = STAMP_H
  const cells: [number, number, number, number][] = [
    [0, 0, 17, 15],
    [17, 0, 17, 15],
    [34, 0, 17, 15],
    [51, 0, 25, 15],
    [76, 0, 25, 15],
    [101, 0, 30, 15],
  ]
  const cols = [0, 65, 85, 100, 120, 140, 155, 185]
  const labels = ['Изм.', 'Лист', '№ докум.', 'Подпись', 'Дата']
  const h1 = hUnit * 1.0
  const h2 = hUnit * 0.85
  const t = (x: number, y: number, txt: string | undefined, size: number, anchor: 'start' | 'middle' = 'start', weight = 400) =>
    txt ? (
      <text
        x={x}
        y={y}
        transform="scale(1 -1)"
        fontSize={size}
        fill="#F2F6FC"
        stroke="none"
        textAnchor={anchor}
        fontWeight={weight}
        style={{ fontFamily: 'Arial, sans-serif' }}
      >
        {txt}
      </text>
    ) : null
  return (
    <g>
      <rect x={s.x} y={s.y} width={w} height={h} fill="rgba(20,32,50,0.85)" stroke={selected ? '#FFB020' : '#F2F6FC'} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
      {cells.map(([cx, cy, cw, ch], i) => (
        <rect key={i} x={s.x + cx} y={s.y + cy} width={cw} height={ch} fill="none" stroke="#F2F6FC" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
      ))}
      {labels.map((lb, i) => {
        const [cx, cy, cw] = cells[i]
        return t(s.x + cx + cw / 2, s.y + cy + 9.5, lb, hUnit * 0.75, 'middle')
      })}
      <rect x={s.x} y={s.y + 15} width={w} height={10} fill="none" stroke="#F2F6FC" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
      <rect x={s.x} y={s.y + 25} width={w} height={30} fill="none" stroke="#F2F6FC" strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
      {cols.slice(0, -1).map((cx) => (
        <line key={cx} x1={s.x + cx} y1={s.y + 25} x2={s.x + cx} y2={s.y + h} stroke="#F2F6FC" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
      ))}
      <line x1={s.x} y1={s.y + 40} x2={s.x + 65} y2={s.y + 40} stroke="#F2F6FC" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
      {t(s.x + 3, s.y + 38, f.author ?? 'Разраб.', h2)}
      {t(s.x + 3, s.y + 53, f.checked ?? 'Пров.', h2)}
      {t(s.x + 67, s.y + 38, f.date ?? '', h2)}
      {t(s.x + 87, s.y + 53, f.doc ?? 'ИС', h1 * 1.4, 'start', 700)}
      {t(s.x + 122, s.y + 38, f.object ?? '', h2)}
      {t(s.x + 122, s.y + 53, f.sheet ? `Лист ${f.sheet}` : 'Лист', h2)}
    </g>
  )
}

/* маркер привязки */
function SnapMark({ pt, kind, k }: { pt: Pt; kind: SnapKind; k: number }) {
  const s = 6 / k
  const col = '#4CD964'
  const sw = 1.4
  if (kind === 'midpoint') {
    return (
      <polygon
        points={`${pt.x},${pt.y - s} ${pt.x + s},${pt.y + s * 0.7} ${pt.x - s},${pt.y + s * 0.7}`}
        fill="none" stroke={col} strokeWidth={sw} vectorEffect="non-scaling-stroke"
      />
    )
  }
  if (kind === 'center') {
    return <circle cx={pt.x} cy={pt.y} r={s} fill="none" stroke={col} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
  }
  if (kind === 'nearest') {
    return (
      <path
        d={`M ${pt.x - s} ${pt.y - s} L ${pt.x + s} ${pt.y + s} M ${pt.x + s} ${pt.y - s} L ${pt.x - s} ${pt.y + s}`}
        stroke={col} strokeWidth={sw} fill="none" vectorEffect="non-scaling-stroke"
      />
    )
  }
  return <rect x={pt.x - s} y={pt.y - s} width={s * 2} height={s * 2} fill="none" stroke={col} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
}

const HINTS: Partial<Record<Tool, string[]>> = {
  select: ['ЛКМ — выбор · рамка — область (справа-влево: пересечение) · Shift — добавить'],
  pan: ['Перетаскивание — панорама'],
  zoomwin: ['Рамкой укажите область увеличения'],
  line: ['Укажите первую точку', 'Укажите вторую точку'],
  poly: ['Точки ломаной · Enter / двойной клик — завершить'],
  rect: ['Первый угол', 'Противоположный угол'],
  circle: ['Центр окружности', 'Точка на окружности'],
  arc: ['Первая точка дуги', 'Вторая точка на дуге', 'Третья точка дуги'],
  text: ['Точка вставки текста'],
  stamp: ['Положение штампа'],
  dim: ['Первая точка измерения', 'Вторая точка измерения', 'Положение размерной линии'],
  leader: ['Точки выноски (остриё → излом → полка) · Enter — завершить'],
  point: ['Укажите точку COGO'],
  move: ['Базовая точка переноса', 'Точка назначения'],
  copy: ['Базовая точка копии', 'Точка размещения копии'],
  rotate: ['Базовая точка', 'Опорный угол', 'Новый угол'],
  mirror: ['Первая точка оси', 'Вторая точка оси'],
  scale: ['Базовая точка', 'Опорная длина', 'Новая длина'],
  offset: ['Выберите объект для смещения', 'Укажите сторону смещения'],
  dist: ['Первая точка', 'Вторая точка'],
  area: ['Точки контура · Enter — завершить измерение'],
}

export function CadView({
  doc,
  stamps,
  selectedIds,
  selectedStamp,
  tool,
  activeLayer,
  snap,
  ortho,
  grid,
  offsetDist,
  draftText,
  onSelect,
  onSelectStamp,
  onAddEntity,
  onEdit,
  onOffset,
  onStampPlace,
  onStampDragStart,
  onStampDrag,
  fitSignal,
  zoomTarget,
}: {
  doc: CadDoc
  stamps: Stamp[]
  selectedIds: string[]
  selectedStamp: string | null
  tool: Tool
  activeLayer: string
  snap: boolean
  ortho: boolean
  grid: boolean
  offsetDist: number
  draftText?: string
  onSelect: (ids: string[]) => void
  onSelectStamp: (id: string | null) => void
  onAddEntity: (e: Omit<CadEntity, 'id'>) => void
  onEdit: (op: EditOp) => void
  onOffset: (entityId: string, d: number, side: Pt) => void
  onStampPlace: (p: Pt) => void
  onStampDragStart: (id: string) => void
  onStampDrag: (id: string, p: Pt) => void
  fitSignal: number
  zoomTarget: { min: Pt; max: Pt; n: number } | null
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 900, h: 600 })
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 })
  const [draft, setDraft] = useState<Pt[]>([])
  const [cursor, setCursor] = useState<Pt | null>(null)
  const [snapPt, setSnapPt] = useState<{ pt: Pt; kind: SnapKind } | null>(null)
  const [measure, setMeasure] = useState<{ kind: 'dist' | 'area'; pts: Pt[]; text: string; at: Pt } | null>(null)
  const [rubber, setRubber] = useState<{ a: Pt; b: Pt } | null>(null)
  const [offsetEnt, setOffsetEnt] = useState<string | null>(null)
  const panRef = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null)
  const selRectRef = useRef<{ a: Pt; b: Pt; additive: boolean } | null>(null)
  const stampDrag = useRef<{ id: string; dx: number; dy: number } | null>(null)

  const bounds = useMemo(() => docBounds(doc), [doc])
  const layerColor = useCallback(
    (name: string) => doc.layers.find((l) => l.name === name)?.color,
    [doc],
  )
  const hidden = useMemo(() => new Set(doc.layers.filter((l) => !l.visible).map((l) => l.name)), [doc])
  const visibleEntities = useMemo(() => doc.entities.filter((e) => !hidden.has(e.layer)), [doc, hidden])
  const selSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const selEntities = useMemo(() => doc.entities.filter((e) => selSet.has(e.id)), [doc, selSet])

  const fit = useCallback(() => {
    const w = Math.max(boxRef.current?.clientWidth ?? 0, 320)
    const h = Math.max(boxRef.current?.clientHeight ?? 0, 240)
    const dw = bounds.max.x - bounds.min.x
    const dh = bounds.max.y - bounds.min.y
    const k = Math.min(w / dw, h / dh) * 0.85
    setView({
      k,
      tx: w / 2 - (k * (bounds.min.x + bounds.max.x)) / 2,
      ty: h / 2 + (k * (bounds.min.y + bounds.max.y)) / 2,
    })
  }, [bounds])

  useEffect(() => {
    fit()
  }, [fitSignal]) // eslint-disable-line react-hooks/exhaustive-deps

  /* подъезд к объекту по bbox */
  useEffect(() => {
    if (!zoomTarget) return
    const w = Math.max(boxRef.current?.clientWidth ?? 0, 320)
    const h = Math.max(boxRef.current?.clientHeight ?? 0, 240)
    const dw = Math.max(zoomTarget.max.x - zoomTarget.min.x, 1e-6)
    const dh = Math.max(zoomTarget.max.y - zoomTarget.min.y, 1e-6)
    const pad = Math.max(dw, dh) * 0.35
    const k = Math.min(w / (dw + pad * 2), h / (dh + pad * 2), 5000)
    setView({
      k,
      tx: w / 2 - (k * (zoomTarget.min.x + zoomTarget.max.x)) / 2,
      ty: h / 2 + (k * (zoomTarget.min.y + zoomTarget.max.y)) / 2,
    })
  }, [zoomTarget])

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  /* сброс черновика при смене инструмента */
  useEffect(() => {
    setDraft([])
    setOffsetEnt(null)
    setRubber(null)
  }, [tool])

  const toWorld = useCallback(
    (ev: { clientX: number; clientY: number }): Pt => {
      const r = boxRef.current!.getBoundingClientRect()
      const sx = ev.clientX - r.left
      const sy = ev.clientY - r.top
      return { x: (sx - view.tx) / view.k, y: (view.ty - sy) / view.k }
    },
    [view],
  )

  /* точка с привязкой и орто-режимом */
  const resolve = useCallback(
    (w: Pt): Pt => {
      let p = w
      if (snap) {
        const s = findSnap(w, visibleEntities, 12 / view.k)
        if (s) {
          p = s.pt
          setSnapPt({ pt: s.pt, kind: s.kind })
        } else {
          setSnapPt(null)
        }
      } else {
        setSnapPt(null)
      }
      if (ortho && draft.length > 0) {
        const base = draft[draft.length - 1]
        if (Math.abs(p.x - base.x) >= Math.abs(p.y - base.y)) p = { x: p.x, y: base.y }
        else p = { x: base.x, y: p.y }
      }
      return p
    },
    [snap, ortho, draft, visibleEntities, view.k],
  )

  const finishDraft = useCallback(() => {
    if (tool === 'poly' && draft.length >= 2) {
      onAddEntity({ kind: 'poly', layer: activeLayer, pts: draft, closed: false })
    }
    if (tool === 'leader' && draft.length >= 2) {
      const text = draftText?.trim() || window.prompt('Текст выноски:', '')?.trim() || ''
      let span = 0
      for (let i = 1; i < draft.length; i++) span += dist(draft[i - 1], draft[i])
      onAddEntity({ kind: 'leader', layer: activeLayer, pts: draft, text, h: Math.min(50, Math.max(0.5, span * 0.12)) })
    }
    if (tool === 'area' && draft.length >= 3) {
      const a = polyArea(draft, true)
      const p = polyPerimeter(draft, true)
      const c = draft.reduce((acc, q) => ({ x: acc.x + q.x / draft.length, y: acc.y + q.y / draft.length }), { x: 0, y: 0 })
      setMeasure({ kind: 'area', pts: draft, text: `S = ${a.toFixed(2)} · P = ${p.toFixed(2)}`, at: c })
    }
    setDraft([])
  }, [tool, draft, activeLayer, draftText, onAddEntity])

  const applyEdit = (nd: Pt[]) => {
    /* исполнение модифицирующих инструментов по завершении кликов */
    const copy = tool === 'copy'
    if ((tool === 'move' || copy) && nd.length === 2) {
      onEdit({ kind: copy ? 'copy' : 'move', dx: nd[1].x - nd[0].x, dy: nd[1].y - nd[0].y })
      return true
    }
    if (tool === 'rotate' && nd.length === 3) {
      const a1 = Math.atan2(nd[1].y - nd[0].y, nd[1].x - nd[0].x)
      const a2 = Math.atan2(nd[2].y - nd[0].y, nd[2].x - nd[0].x)
      onEdit({ kind: 'rotate', c: nd[0], deg: (a2 - a1) * DEG })
      return true
    }
    if (tool === 'mirror' && nd.length === 2) {
      onEdit({ kind: 'mirror', a: nd[0], b: nd[1] })
      return true
    }
    if (tool === 'scale' && nd.length === 3) {
      const d1 = dist(nd[0], nd[1])
      const d2 = dist(nd[0], nd[2])
      if (d1 > 0) onEdit({ kind: 'scale', c: nd[0], k: d2 / d1 })
      return true
    }
    return false
  }

  const onPointerDown = (ev: React.PointerEvent) => {
    if (ev.button === 1 || tool === 'pan') {
      panRef.current = { sx: ev.clientX, sy: ev.clientY, vx: view.tx, vy: view.ty }
      ;(ev.target as Element).setPointerCapture?.(ev.pointerId)
      return
    }
    const w = resolve(toWorld(ev))

    if (tool === 'select') {
      selRectRef.current = { a: w, b: w, additive: ev.shiftKey }
      setRubber({ a: w, b: w })
      return
    }
    if (tool === 'zoomwin') {
      selRectRef.current = { a: w, b: w, additive: false }
      setRubber({ a: w, b: w })
      return
    }
    if (tool === 'stamp') {
      onStampPlace(w)
      return
    }
    if (tool === 'text') {
      const text = draftText?.trim() || window.prompt('Текст на схеме:', '')?.trim()
      if (text) onAddEntity({ kind: 'text', layer: activeLayer, x: w.x, y: w.y, h: 2.5, rot: 0, text })
      return
    }
    if (tool === 'offset') {
      if (offsetEnt) {
        onOffset(offsetEnt, offsetDist, w)
        setOffsetEnt(null)
      }
      return
    }
    const nd = [...draft, w]
    if (tool === 'dist') {
      if (nd.length === 2) {
        const dd = dist(nd[0], nd[1])
        const ang = Math.atan2(nd[1].y - nd[0].y, nd[1].x - nd[0].x) * DEG
        setMeasure({ kind: 'dist', pts: nd, text: `L = ${dd.toFixed(2)} · ∠${ang.toFixed(1)}°`, at: { x: (nd[0].x + nd[1].x) / 2, y: (nd[0].y + nd[1].y) / 2 } })
        setDraft([])
      } else setDraft(nd)
      return
    }
    if (tool === 'area') {
      setDraft(nd)
      return
    }
    if (tool === 'line' && nd.length === 2) {
      onAddEntity({ kind: 'line', layer: activeLayer, x1: nd[0].x, y1: nd[0].y, x2: nd[1].x, y2: nd[1].y })
      setDraft([])
      return
    }
    if (tool === 'rect' && nd.length === 2) {
      onAddEntity({
        kind: 'poly', layer: activeLayer, closed: true,
        pts: [
          { x: nd[0].x, y: nd[0].y },
          { x: nd[1].x, y: nd[0].y },
          { x: nd[1].x, y: nd[1].y },
          { x: nd[0].x, y: nd[1].y },
        ],
      })
      setDraft([])
      return
    }
    if (tool === 'circle' && nd.length === 2) {
      const r = Math.hypot(nd[1].x - nd[0].x, nd[1].y - nd[0].y)
      if (r > 0) onAddEntity({ kind: 'circle', layer: activeLayer, cx: nd[0].x, cy: nd[0].y, r })
      setDraft([])
      return
    }
    if (tool === 'arc' && nd.length === 3) {
      const arc = arcFrom3(nd[0], nd[1], nd[2])
      if (arc) onAddEntity({ kind: 'arc', layer: activeLayer, ...arc })
      else onAddEntity({ kind: 'line', layer: activeLayer, x1: nd[0].x, y1: nd[0].y, x2: nd[2].x, y2: nd[2].y })
      setDraft([])
      return
    }
    if (tool === 'point') {
      onAddEntity({ kind: 'point', layer: activeLayer, x: w.x, y: w.y })
      return
    }
    if (tool === 'dim') {
      if (nd.length === 3) {
        const dx = nd[1].x - nd[0].x
        const dy = nd[1].y - nd[0].y
        const l = Math.hypot(dx, dy) || 1
        const off = (-dy / l) * (nd[2].x - nd[0].x) + (dx / l) * (nd[2].y - nd[0].y)
        onAddEntity({
          kind: 'dim', layer: activeLayer,
          x1: nd[0].x, y1: nd[0].y, x2: nd[1].x, y2: nd[1].y, off,
          h: Math.min(50, Math.max(0.5, l * 0.08)),
        })
        setDraft([])
      } else setDraft(nd)
      return
    }
    if (tool === 'leader') {
      setDraft(nd)
      return
    }
    if (['move', 'copy', 'rotate', 'mirror', 'scale'].includes(tool) && selEntities.length > 0 && applyEdit(nd)) {
      setDraft([])
      return
    }
    setDraft(nd)
  }

  const onPointerMove = (ev: React.PointerEvent) => {
    if (panRef.current) {
      const p = panRef.current
      setView((v) => ({ ...v, tx: p.vx + ev.clientX - p.sx, ty: p.vy + ev.clientY - p.sy }))
      return
    }
    const raw = toWorld(ev)
    if (selRectRef.current) {
      selRectRef.current.b = raw
      setRubber({ ...selRectRef.current })
      return
    }
    const w = resolve(raw)
    setCursor(w)
    if (stampDrag.current) {
      onStampDrag(stampDrag.current.id, { x: w.x - stampDrag.current.dx, y: w.y - stampDrag.current.dy })
    }
  }

  const onPointerUp = () => {
    panRef.current = null
    stampDrag.current = null
    const sel = selRectRef.current
    selRectRef.current = null
    if (sel) {
      setRubber(null)
      const min = { x: Math.min(sel.a.x, sel.b.x), y: Math.min(sel.a.y, sel.b.y) }
      const max = { x: Math.max(sel.a.x, sel.b.x), y: Math.max(sel.a.y, sel.b.y) }
      if (tool === 'zoomwin' && (max.x - min.x) * view.k > 4 && (max.y - min.y) * view.k > 4) {
        const w = Math.max(boxRef.current?.clientWidth ?? 0, 320)
        const h = Math.max(boxRef.current?.clientHeight ?? 0, 240)
        const k = Math.min(w / (max.x - min.x), h / (max.y - min.y)) * 0.92
        setView({ k, tx: w / 2 - (k * (min.x + max.x)) / 2, ty: h / 2 + (k * (min.y + max.y)) / 2 })
        return
      }
      if (tool === 'select') {
        if (dist(sel.a, sel.b) * view.k > 4) {
          const crossing = sel.b.x < sel.a.x /* тянем влево = пересечение */
          const ids = visibleEntities.filter((e) => entityInRect(e, min, max, crossing)).map((e) => e.id)
          onSelect(sel.additive ? [...selectedIds, ...ids.filter((i) => !selSet.has(i))] : ids)
        } else if (!sel.additive) {
          onSelect([])
          onSelectStamp(null)
        }
      }
    }
  }

  const zoomAt = (sx: number, sy: number, f: number) => {
    setView((v) => {
      const k = Math.min(5000, Math.max(0.0001, v.k * f))
      const wx = (sx - v.tx) / v.k
      const wy = (v.ty - sy) / v.k
      return { k, tx: sx - wx * k, ty: sy + wy * k }
    })
  }

  const onWheel = (ev: React.WheelEvent) => {
    const r = boxRef.current!.getBoundingClientRect()
    zoomAt(ev.clientX - r.left, ev.clientY - r.top, ev.deltaY < 0 ? 1.15 : 1 / 1.15)
  }

  const onDblClick = () => finishDraft()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') finishDraft()
      if (e.key === 'Escape') {
        setDraft([])
        setOffsetEnt(null)
        setMeasure(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finishDraft])

  /* ---------- призраки предпросмотра ---------- */

  const ghostEntities = (): CadEntity[] => {
    if (!cursor || draft.length === 0 || selEntities.length === 0) return []
    if (tool === 'move' || tool === 'copy') {
      if (draft.length !== 1) return []
      const dx = cursor.x - draft[0].x
      const dy = cursor.y - draft[0].y
      return selEntities.map((e) => translateEntity(e, dx, dy))
    }
    if (tool === 'rotate' && draft.length === 2) {
      const a1 = Math.atan2(draft[1].y - draft[0].y, draft[1].x - draft[0].x)
      const a2 = Math.atan2(cursor.y - draft[0].y, cursor.x - draft[0].x)
      return selEntities.map((e) => rotateEntity(e, draft[0], (a2 - a1) * DEG))
    }
    if (tool === 'mirror' && draft.length === 1) {
      return selEntities.map((e) => mirrorEntity(e, draft[0], cursor))
    }
    if (tool === 'scale' && draft.length === 2) {
      const d1 = dist(draft[0], draft[1])
      const d2 = dist(draft[0], cursor)
      if (d1 === 0) return []
      return selEntities.map((e) => scaleEntity(e, draft[0], d2 / d1))
    }
    return []
  }

  const offsetGhost = (): CadEntity | null => {
    if (tool !== 'offset' || !offsetEnt || !cursor) return null
    const e = doc.entities.find((x) => x.id === offsetEnt)
    if (!e) return null
    return offsetEntity(e, offsetDist, cursor)
  }

  const drawPreview = () => {
    const col = '#FFB020'
    const dash = { stroke: col, strokeWidth: 1.2, strokeDasharray: '6 4', vectorEffect: 'non-scaling-stroke' as const, fill: 'none' }
    if (tool === 'arc' && draft.length === 2 && cursor) {
      const arc = arcFrom3(draft[0], draft[1], cursor)
      if (arc) return <path d={arcPath(arc.cx, arc.cy, arc.r, arc.a1, arc.a2)} {...dash} />
      return <line x1={draft[0].x} y1={draft[0].y} x2={cursor.x} y2={cursor.y} {...dash} />
    }
    if (tool === 'mirror' && draft.length === 1 && cursor) {
      return <line x1={draft[0].x} y1={draft[0].y} x2={cursor.x} y2={cursor.y} {...dash} stroke="#4CD964" />
    }
    if (!cursor || draft.length === 0) {
      /* только стартовая точка */
      if (draft.length === 1) {
        const p = draft[0]
        const s = 5 / view.k
        return <path d={`M ${p.x - s} ${p.y} L ${p.x + s} ${p.y} M ${p.x} ${p.y - s} L ${p.x} ${p.y + s}`} {...dash} />
      }
      return null
    }
    if (tool === 'line') {
      return <line x1={draft[0].x} y1={draft[0].y} x2={cursor.x} y2={cursor.y} {...dash} />
    }
    if (tool === 'rect' && draft.length === 1) {
      const x = Math.min(draft[0].x, cursor.x)
      const y = Math.min(draft[0].y, cursor.y)
      return <rect x={x} y={y} width={Math.abs(cursor.x - draft[0].x)} height={Math.abs(cursor.y - draft[0].y)} {...dash} />
    }
    if (tool === 'circle' && draft.length === 1) {
      const r = Math.hypot(cursor.x - draft[0].x, cursor.y - draft[0].y)
      return <circle cx={draft[0].x} cy={draft[0].y} r={r} {...dash} />
    }
    if (tool === 'poly' || tool === 'area' || tool === 'leader') {
      const pts = [...draft, cursor]
      return <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} {...dash} />
    }
    if (tool === 'dim' && draft.length === 2) {
      const pe: CadEntity = {
        id: 'preview', kind: 'dim', layer: activeLayer,
        x1: draft[0].x, y1: draft[0].y, x2: draft[1].x, y2: draft[1].y,
        off: dimGeom({ x1: draft[0].x, y1: draft[0].y, x2: draft[1].x, y2: draft[1].y, off: 0 }).n.x * (cursor.x - draft[0].x)
          + dimGeom({ x1: draft[0].x, y1: draft[0].y, x2: draft[1].x, y2: draft[1].y, off: 0 }).n.y * (cursor.y - draft[0].y),
        h: Math.min(50, Math.max(0.5, dist(draft[0], draft[1]) * 0.08)),
      }
      return (
        <g opacity={0.75}>
          <EntityShape e={pe} color={col} />
        </g>
      )
    }
    if ((tool === 'move' || tool === 'copy' || tool === 'dist') && draft.length === 1) {
      return <line x1={draft[0].x} y1={draft[0].y} x2={cursor.x} y2={cursor.y} {...dash} />
    }
    if ((tool === 'rotate' || tool === 'scale') && draft.length === 1 && cursor) {
      return <line x1={draft[0].x} y1={draft[0].y} x2={cursor.x} y2={cursor.y} {...dash} />
    }
    if ((tool === 'rotate' || tool === 'scale') && draft.length === 2 && cursor) {
      return (
        <>
          <line x1={draft[0].x} y1={draft[0].y} x2={draft[1].x} y2={draft[1].y} {...dash} stroke="#9AA7BD" />
          <line x1={draft[0].x} y1={draft[0].y} x2={cursor.x} y2={cursor.y} {...dash} />
        </>
      )
    }
    return null
  }

  /* ---------- сетка ---------- */

  const gridLines = () => {
    if (!grid) return null
    const minX = (0 - view.tx) / view.k
    const maxX = (size.w - view.tx) / view.k
    const minY = (view.ty - size.h) / view.k
    const maxY = view.ty / view.k
    /* шаг ~40px на экране */
    let step = Math.pow(10, Math.ceil(Math.log10(40 / view.k)))
    if (step * view.k > 90) step /= 2
    if (step * view.k < 24) step *= 2
    const lines: React.ReactNode[] = []
    let i = 0
    for (let x = Math.floor(minX / step) * step; x <= maxX && i < 400; x += step, i++) {
      lines.push(<line key={`v${x}`} x1={x} y1={minY} x2={x} y2={maxY} stroke="#232C3D" strokeWidth={0.6 / view.k} />)
    }
    i = 0
    for (let y = Math.floor(minY / step) * step; y <= maxY && i < 400; y += step, i++) {
      lines.push(<line key={`h${y}`} x1={minX} y1={y} x2={maxX} y2={y} stroke="#232C3D" strokeWidth={0.6 / view.k} />)
    }
    return lines
  }

  const hitActive = tool === 'select' || tool === 'offset'
  const hint = (HINTS[tool] ?? [])[Math.min(draft.length + (tool === 'offset' && offsetEnt ? 1 : 0), (HINTS[tool]?.length ?? 1) - 1)] ?? ''

  return (
    <div
      ref={boxRef}
      className="relative h-full w-full touch-none overflow-hidden select-none"
      style={{ background: '#10151F', cursor: tool === 'pan' ? 'grab' : 'crosshair' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      onDoubleClick={onDblClick}
    >
      <svg width={size.w} height={size.h} className="block">
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.k}) scale(1 -1)`}>
          {gridLines()}
          {doc.entities.map((e) =>
            hidden.has(e.layer) ? null : (
              <g key={e.id}>
                <EntityShape e={e} color={entityColor(e, layerColor(e.layer))} />
                {hitActive && (
                  <g
                    onPointerDown={(ev) => {
                      ev.stopPropagation()
                      if (tool === 'offset') {
                        setOffsetEnt(e.id)
                        return
                      }
                      onSelect(ev.shiftKey ? (selSet.has(e.id) ? selectedIds : [...selectedIds, e.id]) : [e.id])
                      onSelectStamp(null)
                    }}
                  >
                    <EntityShape e={e} color="transparent" hit />
                  </g>
                )}
              </g>
            ),
          )}
          {/* выделенные */}
          {selEntities.map((e) => (
            <g key={`sel-${e.id}`} opacity={0.85} pointerEvents="none">
              <EntityShape e={e} color="#FFB020" />
            </g>
          ))}
          {/* объект, выбранный для offset */}
          {offsetEnt && doc.entities.find((e) => e.id === offsetEnt) && (
            <g pointerEvents="none" opacity={0.9}>
              <EntityShape e={doc.entities.find((e) => e.id === offsetEnt)!} color="#4CD964" />
            </g>
          )}
          {drawPreview()}
          {/* призраки */}
          {ghostEntities().map((e) => (
            <g key={`gh-${e.id}`} opacity={0.5} pointerEvents="none">
              <EntityShape e={e} color="#FFB020" />
            </g>
          ))}
          {(() => {
            const og = offsetGhost()
            return og ? (
              <g opacity={0.6} pointerEvents="none">
                <EntityShape e={og} color="#4CD964" />
              </g>
            ) : null
          })()}
          {/* результат измерения */}
          {measure && (
            <g pointerEvents="none">
              {measure.kind === 'dist' ? (
                <line x1={measure.pts[0].x} y1={measure.pts[0].y} x2={measure.pts[1].x} y2={measure.pts[1].y} stroke="#4CD964" strokeWidth={1.4} strokeDasharray="8 4" vectorEffect="non-scaling-stroke" />
              ) : (
                <polygon points={measure.pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="rgba(76,217,100,0.15)" stroke="#4CD964" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
              )}
              <text x={measure.at.x} y={measure.at.y} transform="scale(1 -1)" fontSize={14 / view.k * 3} fill="#4CD964" textAnchor="middle" style={{ fontFamily: 'Arial, sans-serif' }}>
                {measure.text}
              </text>
            </g>
          )}
          {/* рамка выбора/зума */}
          {rubber && (
            <rect
              x={Math.min(rubber.a.x, rubber.b.x)}
              y={Math.min(rubber.a.y, rubber.b.y)}
              width={Math.abs(rubber.b.x - rubber.a.x)}
              height={Math.abs(rubber.b.y - rubber.a.y)}
              fill={tool === 'zoomwin' ? 'rgba(0,113,227,0.12)' : 'rgba(255,176,32,0.08)'}
              stroke={tool === 'zoomwin' ? '#0071E3' : '#FFB020'}
              strokeWidth={1}
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {snapPt && <SnapMark pt={snapPt.pt} kind={snapPt.kind} k={view.k} />}
          {stamps.map((s) => (
            <g
              key={s.id}
              onPointerDown={(ev) => {
                if (tool !== 'select') return
                ev.stopPropagation()
                const w = toWorld(ev)
                stampDrag.current = { id: s.id, dx: w.x - s.x, dy: w.y - s.y }
                onStampDragStart(s.id)
                onSelectStamp(s.id)
                onSelect([])
              }}
            >
              <StampShape s={s} hUnit={Math.max(1.2, 3.5 / Math.sqrt(view.k))} selected={s.id === selectedStamp} />
            </g>
          ))}
        </g>
      </svg>
      {/* статус-бар */}
      <div className="pointer-events-none absolute bottom-2 left-2 flex items-center gap-3 rounded-md bg-black/50 px-2 py-1 font-mono text-[10px] text-white/70">
        <span>{cursor && Number.isFinite(cursor.x) && Number.isFinite(cursor.y) ? `${cursor.x.toFixed(2)} ; ${cursor.y.toFixed(2)}` : ''}</span>
        <span className="text-white/40">{hint}</span>
        {measure && <span className="text-[#4CD964]">{measure.text}</span>}
      </div>
      {/* кнопки масштаба */}
      <div className="absolute right-2 bottom-2 flex flex-col gap-1">
        <button
          type="button"
          title="Увеличить"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => zoomAt(size.w / 2, size.h / 2, 1.4)}
          className="flex h-7 w-7 items-center justify-center rounded-md bg-black/50 text-sm font-bold text-white/80 transition-colors hover:bg-black/70 hover:text-white"
        >
          +
        </button>
        <button
          type="button"
          title="Уменьшить"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => zoomAt(size.w / 2, size.h / 2, 1 / 1.4)}
          className="flex h-7 w-7 items-center justify-center rounded-md bg-black/50 text-sm font-bold text-white/80 transition-colors hover:bg-black/70 hover:text-white"
        >
          −
        </button>
      </div>
      {selEntities.length === 0 && ['move', 'copy', 'rotate', 'mirror', 'scale'].includes(tool) && (
        <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-md bg-[#FFB020]/90 px-3 py-1 text-[11px] font-medium text-black">
          Сначала выберите объект инструментом «Выбор»
        </div>
      )}
    </div>
  )
}
