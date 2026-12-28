import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CadDoc, CadEntity, Pt, Stamp } from './types'
import { aciColor, docBounds, trueColorHex } from './dxf'

export type Tool = 'select' | 'pan' | 'line' | 'poly' | 'rect' | 'circle' | 'text' | 'stamp'

interface View {
  k: number
  tx: number
  ty: number
}

const RAD = Math.PI / 180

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
        <polygon points={e.pts.map((p) => `${p.x},${p.y}`).join(' ')} {...common} fill={hit ? 'none' : 'none'} />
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
          <rect
            x={e.x}
            y={e.y - e.h}
            width={w}
            height={e.h * 1.4}
            fill="transparent"
            pointerEvents="all"
          />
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
        <path
          d={`M ${e.x - s} ${e.y} L ${e.x + s} ${e.y} M ${e.x} ${e.y - s} L ${e.x} ${e.y + s}`}
          {...common}
          vectorEffect={hit ? undefined : 'non-scaling-stroke'}
        />
      )
    }
  }
}

/* Штамп основной надписи (упрощённый ГОСТ Р 21.1101): рамка + графы */
export const STAMP_W = 185
export const STAMP_H = 55

function StampShape({
  s,
  hUnit,
  selected,
}: {
  s: Stamp
  hUnit: number
  selected: boolean
}) {
  const f = s.fields
  const w = STAMP_W
  const h = STAMP_H
  const rows = [15, 15, 15, 10] // верхние строки изменений + основной блок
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
  const t = (
    x: number,
    y: number,
    txt: string | undefined,
    size: number,
    anchor: 'start' | 'middle' = 'start',
    weight = 400,
  ) =>
    txt ? (
      <text
        x={x}
        y={y}
        transform={`translate(0 0) scale(1 -1)`}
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
      <rect
        x={s.x}
        y={s.y}
        width={w}
        height={h}
        fill="rgba(20,32,50,0.85)"
        stroke={selected ? '#FFB020' : '#F2F6FC'}
        strokeWidth={1.4}
        vectorEffect="non-scaling-stroke"
      />
      {/* верхняя часть — графы изменений */}
      {cells.map(([cx, cy, cw, ch], i) => (
        <rect
          key={i}
          x={s.x + cx}
          y={s.y + cy}
          width={cw}
          height={ch}
          fill="none"
          stroke="#F2F6FC"
          strokeWidth={0.6}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {labels.map((lb, i) => {
        const [cx, cy, cw] = cells[i]
        return t(
          s.x + cx + cw / 2,
          s.y + cy + 9.5,
          lb,
          hUnit * 0.75,
          'middle',
        )
      })}
      {/* строка значений изменений */}
      <rect x={s.x} y={s.y + 15} width={w} height={10} fill="none" stroke="#F2F6FC" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
      {/* основная надпись: имя объекта + подписи + стадия/лист */}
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
      {rows.length === 0 ? null : null}
    </g>
  )
}

export function CadView({
  doc,
  stamps,
  selectedId,
  selectedStamp,
  tool,
  activeLayer,
  draftText,
  onSelect,
  onSelectStamp,
  onAddEntity,
  onStampPlace,
  onStampDrag,
  fitSignal,
  onDraftChange,
}: {
  doc: CadDoc
  stamps: Stamp[]
  selectedId: string | null
  selectedStamp: string | null
  tool: Tool
  activeLayer: string
  draftText?: string
  onSelect: (id: string | null) => void
  onSelectStamp: (id: string | null) => void
  onAddEntity: (e: Omit<CadEntity, 'id'>) => void
  onStampPlace: (p: Pt) => void
  onStampDrag: (id: string, p: Pt) => void
  fitSignal: number
  onDraftChange: (pts: Pt[] | null) => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 900, h: 600 })
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 })
  const [draft, setDraft] = useState<Pt[]>([])
  const [cursor, setCursor] = useState<Pt | null>(null)
  const panRef = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null)
  const stampDrag = useRef<{ id: string; dx: number; dy: number } | null>(null)

  const bounds = useMemo(() => docBounds(doc), [doc])
  const layerColor = useCallback(
    (name: string) => doc.layers.find((l) => l.name === name)?.color,
    [doc],
  )
  const hidden = useMemo(() => new Set(doc.layers.filter((l) => !l.visible).map((l) => l.name)), [doc])

  const fit = useCallback(() => {
    const w = boxRef.current?.clientWidth ?? 900
    const h = boxRef.current?.clientHeight ?? 600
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

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight }),
    )
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const toWorld = useCallback(
    (ev: { clientX: number; clientY: number }): Pt => {
      const r = boxRef.current!.getBoundingClientRect()
      const sx = ev.clientX - r.left
      const sy = ev.clientY - r.top
      return { x: (sx - view.tx) / view.k, y: (view.ty - sy) / view.k }
    },
    [view],
  )

  const finishDraft = useCallback(() => {
    if (tool === 'poly' && draft.length >= 2) {
      onAddEntity({ kind: 'poly', layer: activeLayer, pts: draft, closed: false })
    }
    setDraft([])
    onDraftChange(null)
  }, [tool, draft, activeLayer, onAddEntity, onDraftChange])

  const onPointerDown = (ev: React.PointerEvent) => {
    if (ev.button === 1 || tool === 'pan' || (tool === 'select' && ev.target === ev.currentTarget)) {
      panRef.current = { sx: ev.clientX, sy: ev.clientY, vx: view.tx, vy: view.ty }
      ;(ev.target as Element).setPointerCapture(ev.pointerId)
      return
    }
    const w = toWorld(ev)
    if (tool === 'select') return // выбор — по элементам
    if (tool === 'stamp') {
      onStampPlace(w)
      return
    }
    if (tool === 'text') {
      const text = draftText?.trim() || window.prompt('Текст на схеме:', '')?.trim()
      if (text) {
        onAddEntity({ kind: 'text', layer: activeLayer, x: w.x, y: w.y, h: 2.5, rot: 0, text })
      }
      return
    }
    setDraft((d) => {
      const nd = [...d, w]
      if (tool === 'line' && nd.length === 2) {
        onAddEntity({ kind: 'line', layer: activeLayer, x1: nd[0].x, y1: nd[0].y, x2: nd[1].x, y2: nd[1].y })
        onDraftChange(null)
        return []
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
        onDraftChange(null)
        return []
      }
      if (tool === 'circle' && nd.length === 2) {
        const r = Math.hypot(nd[1].x - nd[0].x, nd[1].y - nd[0].y)
        if (r > 0) onAddEntity({ kind: 'circle', layer: activeLayer, cx: nd[0].x, cy: nd[0].y, r })
        onDraftChange(null)
        return []
      }
      onDraftChange(nd)
      return nd
    })
  }

  const onPointerMove = (ev: React.PointerEvent) => {
    if (panRef.current) {
      const p = panRef.current
      setView((v) => ({ ...v, tx: p.vx + ev.clientX - p.sx, ty: p.vy + ev.clientY - p.sy }))
      return
    }
    const w = toWorld(ev)
    setCursor(w)
    if (stampDrag.current) {
      onStampDrag(stampDrag.current.id, { x: w.x - stampDrag.current.dx, y: w.y - stampDrag.current.dy })
    }
  }

  const onPointerUp = () => {
    panRef.current = null
    stampDrag.current = null
  }

  const onWheel = (ev: React.WheelEvent) => {
    const r = boxRef.current!.getBoundingClientRect()
    const sx = ev.clientX - r.left
    const sy = ev.clientY - r.top
    const f = ev.deltaY < 0 ? 1.15 : 1 / 1.15
    setView((v) => {
      const k = Math.min(5000, Math.max(0.0001, v.k * f))
      const wx = (sx - v.tx) / v.k
      const wy = (v.ty - sy) / v.k
      return { k, tx: sx - wx * k, ty: sy + wy * k }
    })
  }

  const onDblClick = () => finishDraft()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') finishDraft()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finishDraft])

  const drawPreview = () => {
    if (draft.length === 0 || !cursor) return null
    const pts = [...draft, cursor]
    const col = '#FFB020'
    if (tool === 'line') {
      return <line x1={draft[0].x} y1={draft[0].y} x2={cursor.x} y2={cursor.y} stroke={col} strokeWidth={1.2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" fill="none" />
    }
    if (tool === 'rect' && draft.length === 1) {
      const x = Math.min(draft[0].x, cursor.x)
      const y = Math.min(draft[0].y, cursor.y)
      return <rect x={x} y={y} width={Math.abs(cursor.x - draft[0].x)} height={Math.abs(cursor.y - draft[0].y)} stroke={col} strokeWidth={1.2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" fill="none" />
    }
    if (tool === 'circle' && draft.length === 1) {
      const r = Math.hypot(cursor.x - draft[0].x, cursor.y - draft[0].y)
      return <circle cx={draft[0].x} cy={draft[0].y} r={r} stroke={col} strokeWidth={1.2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" fill="none" />
    }
    if (tool === 'poly') {
      return <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} stroke={col} strokeWidth={1.2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" fill="none" />
    }
    return null
  }

  const bg = '#10151F'
  const selEnt = selectedId ? doc.entities.find((e) => e.id === selectedId) : null

  return (
    <div
      ref={boxRef}
      className="relative h-full w-full touch-none overflow-hidden select-none"
      style={{ background: bg, cursor: tool === 'pan' ? 'grab' : 'crosshair' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      onDoubleClick={onDblClick}
    >
      <svg width={size.w} height={size.h} className="block">
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.k}) scale(1 -1)`}>
          {/* сущности */}
          {doc.entities.map((e) =>
            hidden.has(e.layer) ? null : (
              <g key={e.id}>
                <EntityShape e={e} color={entityColor(e, layerColor(e.layer))} />
                {tool === 'select' && (
                  <g onPointerDown={(ev) => { ev.stopPropagation(); onSelect(e.id); onSelectStamp(null) }}>
                    <EntityShape e={e} color="transparent" hit />
                  </g>
                )}
              </g>
            ),
          )}
          {/* выделенная сущность */}
          {selEnt && (
            <g opacity={0.9} stroke="#FFB020" pointerEvents="none">
              <EntityShape e={{ ...selEnt, color: 30 } as CadEntity} color="#FFB020" />
            </g>
          )}
          {/* превью рисования */}
          {drawPreview()}
          {/* штампы */}
          {stamps.map((s) => (
            <g
              key={s.id}
              onPointerDown={(ev) => {
                if (tool !== 'select') return
                ev.stopPropagation()
                const w = toWorld(ev)
                stampDrag.current = { id: s.id, dx: w.x - s.x, dy: w.y - s.y }
                onSelectStamp(s.id)
                onSelect(null)
              }}
            >
              <StampShape s={s} hUnit={Math.max(1.2, 3.5 / Math.sqrt(view.k))} selected={s.id === selectedStamp} />
            </g>
          ))}
        </g>
      </svg>
      {/* координаты курсора */}
      <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/50 px-2 py-1 font-mono text-[10px] text-white/70">
        {cursor ? `${cursor.x.toFixed(1)} ; ${cursor.y.toFixed(1)}` : ''}
      </div>
      <div className="pointer-events-none absolute right-2 bottom-2 rounded-md bg-black/50 px-2 py-1 font-mono text-[10px] text-white/50">
        {tool === 'poly' ? 'Enter / двойной клик — завершить' : ''}
      </div>
    </div>
  )
}
