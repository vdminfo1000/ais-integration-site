import DxfParser from 'dxf-parser'
import Drawing from 'dxf-writer'
import type { CadDoc, CadEntity, CadLayer, Pt } from './types'

export const newId = () => Math.random().toString(36).slice(2, 10)

/* ---------- цвета AutoCAD (ACI) ---------- */

const ACI: Record<number, string> = {
  1: '#FF0000', 2: '#FFFF00', 3: '#00FF00', 4: '#00FFFF', 5: '#4A7DFF',
  6: '#FF00FF', 7: '#E8E8E8', 8: '#9A9A9A', 9: '#C8C8C8',
  10: '#FF0000', 11: '#FFAAAA', 20: '#FF7F00', 30: '#FFAF5F',
  40: '#FFFF00', 50: '#A6FF00', 60: '#5FFF00', 70: '#00FF00',
  80: '#00FF7F', 90: '#00FF00', 100: '#00FFAA', 130: '#00A6FF',
  140: '#00AAFF', 150: '#0066FF', 170: '#5F5FFF', 180: '#7F00FF',
  200: '#FF00FF', 210: '#FF00AA', 230: '#FF0055', 250: '#AAAAAA',
}

export function aciColor(idx?: number, fallback = '#DDE5F0'): string {
  if (!idx || idx <= 0 || idx > 256) return fallback
  if (ACI[idx]) return ACI[idx]
  // грубая аппроксимация для 10–249
  const h = ((idx - 10) % 240) * 1.5
  return `hsl(${h.toFixed(0)}, 80%, 62%)`
}

export function trueColorHex(c?: number, fallback = '#DDE5F0'): string {
  if (c === undefined || c === null) return fallback
  return '#' + (c & 0xffffff).toString(16).padStart(6, '0')
}

/* ---------- DWG → DXF через LibreDWG (WASM, лениво) ---------- */

type LibreDwgLike = { dwg_write_dxf: (b: ArrayBuffer | string) => Uint8Array | null }
let dwgMod: Promise<LibreDwgLike> | null = null

async function libredwg(): Promise<LibreDwgLike> {
  if (!dwgMod) {
    dwgMod = import('@mlightcad/libredwg-web').then((m) =>
      m.LibreDwg.create('/wasm'),
    ) as Promise<LibreDwgLike>
  }
  return dwgMod
}

export async function dwgToDxf(buf: ArrayBuffer): Promise<string> {
  const lw = await libredwg()
  const out = lw.dwg_write_dxf(buf)
  if (!out) throw new Error('LibreDWG не смог прочитать DWG-файл')
  return new TextDecoder('utf-8').decode(out)
}

/* ---------- DXF → редактируемая модель ---------- */

type AnyEnt = Record<string, unknown> & { type: string; layer?: string; colorIndex?: number; color?: number }
type AnyDxf = {
  entities?: AnyEnt[]
  blocks?: Record<string, { entities?: AnyEnt[] }>
  tables?: { layer?: { layers?: Record<string, { name: string; colorIndex?: number; color?: number; visible?: boolean }> } }
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d)
const pt = (v: unknown): Pt => {
  const p = v as { x?: number; y?: number }
  return { x: num(p?.x), y: num(p?.y) }
}

interface Xf {
  sx: number
  sy: number
  rot: number // градусы
  tx: number
  ty: number
}

const IDENTITY: Xf = { sx: 1, sy: 1, rot: 0, tx: 0, ty: 0 }

function xfPt(xf: Xf, x: number, y: number): Pt {
  const a = (xf.rot * Math.PI) / 180
  const px = x * xf.sx
  const py = y * xf.sy
  return { x: xf.tx + px * Math.cos(a) - py * Math.sin(a), y: xf.ty + px * Math.sin(a) + py * Math.cos(a) }
}

function xfScale(xf: Xf): number {
  return Math.max(Math.abs(xf.sx), Math.abs(xf.sy)) || 1
}

function normEntity(e: AnyEnt, layerOverride: string | undefined, xf: Xf): CadEntity | null {
  const layer = layerOverride ?? e.layer ?? '0'
  const color = e.colorIndex && e.colorIndex > 0 && e.colorIndex <= 255 ? e.colorIndex : undefined
  const t = e.type

  if (t === 'LINE') {
    const v = e.vertices as { x?: number; y?: number }[] | undefined
    if (!v || v.length < 2) return null
    const a = xfPt(xf, num(v[0].x), num(v[0].y))
    const b = xfPt(xf, num(v[1].x), num(v[1].y))
    return { id: newId(), kind: 'line', layer, color, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
  }
  if (t === 'LWPOLYLINE' || t === 'POLYLINE') {
    const v = (e.vertices as { x?: number; y?: number }[] | undefined) ?? []
    if (v.length < 2) return null
    const pts = v.map((p) => xfPt(xf, num(p.x), num(p.y)))
    const closed = Boolean((e as { shape?: boolean }).shape ?? (e as { closed?: boolean }).closed)
    return { id: newId(), kind: 'poly', layer, color, pts, closed }
  }
  if (t === 'CIRCLE') {
    const c = pt(e.center)
    const cc = xfPt(xf, c.x, c.y)
    return { id: newId(), kind: 'circle', layer, color, cx: cc.x, cy: cc.y, r: num(e.radius) * xfScale(xf) }
  }
  if (t === 'ARC') {
    const c = pt(e.center)
    const cc = xfPt(xf, c.x, c.y)
    // углы в радианах у dxf-parser → в градусы + поворот вставки
    return {
      id: newId(), kind: 'arc', layer, color, cx: cc.x, cy: cc.y,
      r: num(e.radius) * xfScale(xf),
      a1: num(e.startAngle) * 180 / Math.PI + xf.rot,
      a2: num(e.endAngle) * 180 / Math.PI + xf.rot,
    }
  }
  if (t === 'ELLIPSE') {
    const c = pt(e.center)
    const m = pt(e.majorAxisEndPoint)
    const cc = xfPt(xf, c.x, c.y)
    const mm = xfPt(xf, c.x + m.x, c.y + m.y)
    return {
      id: newId(), kind: 'ellipse', layer, color, cx: cc.x, cy: cc.y,
      mx: mm.x - cc.x, my: mm.y - cc.y, ratio: num(e.axisRatio, 0.5),
    }
  }
  if (t === 'TEXT' || t === 'MTEXT') {
    const p = pt(e.startPoint ?? e.position)
    const pp = xfPt(xf, p.x, p.y)
    const raw = String(e.text ?? '')
    const text = raw
      .replace(/\\[Pp]/g, '\n')
      .replace(/\\[AaCcFfHhTtQq][^;]*;|%%[dD]/g, (m) => (m === '%%d' || m === '%%D' ? '°' : ''))
      .replace(/\{|\}/g, '')
    return {
      id: newId(), kind: 'text', layer, color, x: pp.x, y: pp.y,
      h: num(e.textHeight ?? e.height, 2.5) * xfScale(xf),
      rot: num(e.rotation) + xf.rot, text: text.slice(0, 300),
    }
  }
  if (t === 'POINT') {
    const p = e.position as { x?: number; y?: number; z?: number } | undefined
    const pp = xfPt(xf, num(p?.x), num(p?.y))
    const z = num(p?.z)
    return { id: newId(), kind: 'point', layer, color, x: pp.x, y: pp.y, ...(z ? { z } : {}) }
  }
  if (t === 'DIMENSION') {
    /* размер: две точки измерения (13,23 / 14,24) + точка на размерной линии (10,20) */
    const p1 = e.defPoint2 ? pt(e.defPoint2) : null
    const p2 = e.defPoint3 ? pt(e.defPoint3) : null
    const dp = e.defPoint ? pt(e.defPoint) : e.anchorPoint ? pt(e.anchorPoint) : null
    if (!p1 || !p2 || !dp) return null
    const a = xfPt(xf, p1.x, p1.y)
    const b = xfPt(xf, p2.x, p2.y)
    const d = xfPt(xf, dp.x, dp.y)
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l = Math.hypot(dx, dy) || 1
    const off = (-dy / l) * (d.x - a.x) + (dx / l) * (d.y - a.y)
    return {
      id: newId(), kind: 'dim', layer, color,
      x1: a.x, y1: a.y, x2: b.x, y2: b.y, off,
      h: num(e.textHeight, 2.5) * xfScale(xf),
      ...(e.text && String(e.text) !== '<>' ? { label: String(e.text) } : {}),
    }
  }
  if (t === 'LEADER' || t === 'MULTILEADER') {
    const v = (e.vertices as { x?: number; y?: number }[] | undefined) ?? []
    if (v.length < 2) return null
    const pts = v.map((p) => xfPt(xf, num(p.x), num(p.y)))
    return { id: newId(), kind: 'leader', layer, color, pts, text: '', h: num(e.textHeight, 2.5) * xfScale(xf) }
  }
  if (t === 'SOLID' || t === 'TRACE' || t === '3DFACE') {
    const v = (e.vertices as { x?: number; y?: number }[] | undefined) ?? []
    if (v.length < 2) return null
    const pts = v.slice(0, 4).map((p) => xfPt(xf, num(p.x), num(p.y)))
    return { id: newId(), kind: 'poly', layer, color, pts, closed: true }
  }
  if (t === 'SPLINE') {
    const v = (e.controlPoints as { x?: number; y?: number }[] | undefined) ?? []
    if (v.length < 2) return null
    const pts = v.map((p) => xfPt(xf, num(p.x), num(p.y)))
    return { id: newId(), kind: 'poly', layer, color, pts, closed: false }
  }
  return null
}

export function parseDxf(text: string): CadDoc {
  const parser = new DxfParser()
  const dxf = parser.parseSync(text) as unknown as AnyDxf | null
  if (!dxf) throw new Error('Не удалось разобрать DXF-файл')

  const layerRecs = dxf.tables?.layer?.layers ?? {}
  const layers: CadLayer[] = Object.values(layerRecs).map((l) => ({
    name: l.name,
    color: l.colorIndex ?? 7,
    visible: l.visible !== false,
  }))
  if (!layers.some((l) => l.name === '0')) {
    layers.unshift({ name: '0', color: 7, visible: true })
  }

  const out: CadEntity[] = []
  const walk = (ents: AnyEnt[] | undefined, layerOv: string | undefined, xf: Xf, depth: number) => {
    for (const e of ents ?? []) {
      if (e.type === 'INSERT' && depth < 4) {
        const block = dxf.blocks?.[(e as { name?: string }).name ?? '']
        if (block?.entities) {
          const pos = pt(e.position)
          const sub: Xf = {
            sx: num(e.xScale, 1),
            sy: num(e.yScale, 1),
            rot: num(e.rotation),
            tx: pos.x,
            ty: pos.y,
          }
          // композиция трансформов: точку блока сначала вставляем, потом родительский xf
          const comp: Xf = {
            sx: xf.sx * sub.sx,
            sy: xf.sy * sub.sy,
            rot: xf.rot + sub.rot,
            tx: xf.tx + sub.tx * Math.cos((xf.rot * Math.PI) / 180) * xf.sx - sub.ty * Math.sin((xf.rot * Math.PI) / 180) * xf.sy,
            ty: xf.ty + sub.tx * Math.sin((xf.rot * Math.PI) / 180) * xf.sx + sub.ty * Math.cos((xf.rot * Math.PI) / 180) * xf.sy,
          }
          walk(block.entities, layerOv, comp, depth + 1)
          continue
        }
      }
      const n = normEntity(e, layerOv, xf)
      if (n) out.push(n)
    }
  }
  walk(dxf.entities, undefined, IDENTITY, 0)

  // слои из сущностей, отсутствующие в таблице
  for (const en of out) {
    if (!layers.some((l) => l.name === en.layer)) {
      layers.push({ name: en.layer, color: 7, visible: true })
    }
  }
  return { layers, entities: out }
}

/* ---------- модель → DXF ---------- */

/* число без хвостовых нулей для подписей */
export const fmt = (v: number, digits = 3) =>
  parseFloat(v.toFixed(digits)).toString()

/* замкнутая стрелка-треугольник: tip — остриё, dir — направление внутрь */
function arrow(d: Drawing, tip: { x: number; y: number }, dir: { x: number; y: number }, size: number) {
  const px = -dir.y
  const py = dir.x
  const w = size * 0.32
  d.drawPolyline(
    [
      [tip.x, tip.y],
      [tip.x + dir.x * size + px * w, tip.y + dir.y * size + py * w],
      [tip.x + dir.x * size - px * w, tip.y + dir.y * size - py * w],
    ],
    true,
  )
}

export function buildDxf(doc: CadDoc): string {
  const d = new Drawing()
  d.setUnits('Millimeters')
  for (const l of doc.layers) {
    d.addLayer(l.name, l.color || 7, 'CONTINUOUS')
  }
  for (const e of doc.entities) {
    d.setActiveLayer(e.layer)
    switch (e.kind) {
      case 'line':
        d.drawLine(e.x1, e.y1, e.x2, e.y2)
        break
      case 'poly':
        d.drawPolyline(e.pts.map((p) => [p.x, p.y]), e.closed)
        break
      case 'circle':
        d.drawCircle(e.cx, e.cy, e.r)
        break
      case 'arc':
        d.drawArc(e.cx, e.cy, e.r, e.a1, e.a2)
        break
      case 'ellipse':
        // приближаем эллипс полилинией (dxf-writer не поддерживает ELLIPSE)
        {
          const M = { x: e.mx, y: e.my }
          const len = Math.hypot(M.x, M.y) || 1
          const N = { x: (-M.y / len) * e.ratio * len, y: (M.x / len) * e.ratio * len }
          const n = 48
          const p2: [number, number][] = []
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2
            p2.push([e.cx + M.x * Math.cos(a) + N.x * Math.sin(a), e.cy + M.y * Math.cos(a) + N.y * Math.sin(a)])
          }
          d.drawPolyline(p2, true)
        }
        break
      case 'text':
        d.drawText(e.x, e.y, e.h, e.rot, e.text.replace(/\n/g, ' '))
        break
      case 'point': {
        d.drawPoint(e.x, e.y)
        const lbl = [e.name, e.z !== undefined ? `h=${fmt(e.z)}` : ''].filter(Boolean).join(' ')
        if (lbl) d.drawText(e.x + 1, e.y + 1, 1.8, 0, lbl)
        break
      }
      case 'dim': {
        const dx = e.x2 - e.x1
        const dy = e.y2 - e.y1
        const l = Math.hypot(dx, dy) || 1
        const nx = -dy / l
        const ny = dx / l
        const d1 = { x: e.x1 + nx * e.off, y: e.y1 + ny * e.off }
        const d2 = { x: e.x2 + nx * e.off, y: e.y2 + ny * e.off }
        const ov = e.h * 0.4
        d.drawLine(e.x1 + nx * ov, e.y1 + ny * ov, d1.x + nx * ov, d1.y + ny * ov)
        d.drawLine(e.x2 + nx * ov, e.y2 + ny * ov, d2.x + nx * ov, d2.y + ny * ov)
        d.drawLine(d1.x, d1.y, d2.x, d2.y)
        arrow(d, d1, { x: dx / l, y: dy / l }, e.h * 0.9)
        arrow(d, d2, { x: -dx / l, y: -dy / l }, e.h * 0.9)
        const ang = Math.atan2(dy, dx) * 180 / Math.PI
        const txt = e.label ?? fmt(l)
        const mx = (d1.x + d2.x) / 2 - (txt.length * e.h * 0.6) / 2 * Math.cos(ang * Math.PI / 180) - nx * Math.sign(e.off) * e.h * 0.3
        const my = (d1.y + d2.y) / 2 - (txt.length * e.h * 0.6) / 2 * Math.sin(ang * Math.PI / 180) - ny * Math.sign(e.off) * e.h * 0.3
        d.drawText(mx, my, e.h, ang, txt)
        break
      }
      case 'leader': {
        d.drawPolyline(e.pts.map((p) => [p.x, p.y]), false)
        if (e.pts.length >= 2) {
          const a = e.pts[0]
          const b = e.pts[1]
          const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
          arrow(d, a, { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, e.h * 0.9)
        }
        const last = e.pts[e.pts.length - 1]
        if (e.text) d.drawText(last.x, last.y + e.h * 0.4, e.h, 0, e.text.replace(/\n/g, ' '))
        break
      }
      case 'dev': {
        d.drawLine(e.ax, e.ay, e.bx, e.by)
        const l = Math.hypot(e.bx - e.ax, e.by - e.ay) || 1
        arrow(d, { x: e.bx, y: e.by }, { x: -(e.bx - e.ax) / l, y: -(e.by - e.ay) / l }, e.h * 0.9)
        if (e.label) {
          const nx = -(e.by - e.ay) / l
          const ny = (e.bx - e.ax) / l
          d.drawText((e.ax + e.bx) / 2 + nx * e.h * 0.4, (e.ay + e.by) / 2 + ny * e.h * 0.4, e.h, 0, e.label)
        }
        break
      }
    }
  }
  return d.toDxfString()
}

/* ---------- границы чертежа ---------- */

export function docBounds(doc: CadDoc): { min: Pt; max: Pt } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const add = (x: number, y: number) => {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  for (const e of doc.entities) {
    switch (e.kind) {
      case 'line': add(e.x1, e.y1); add(e.x2, e.y2); break
      case 'poly': for (const p of e.pts) add(p.x, p.y); break
      case 'circle': case 'arc': add(e.cx - e.r, e.cy - e.r); add(e.cx + e.r, e.cy + e.r); break
      case 'ellipse': {
        const rr = Math.hypot(e.mx, e.my) || 1
        add(e.cx - rr, e.cy - rr); add(e.cx + rr, e.cy + rr); break
      }
      case 'text': add(e.x, e.y); add(e.x + e.text.length * e.h * 0.6, e.y + e.h); break
      case 'point': add(e.x, e.y); break
      case 'dim': {
        const dx = e.x2 - e.x1
        const dy = e.y2 - e.y1
        const l = Math.hypot(dx, dy) || 1
        const nx = -dy / l
        const ny = dx / l
        add(e.x1, e.y1); add(e.x2, e.y2)
        add(e.x1 + nx * e.off, e.y1 + ny * e.off)
        add(e.x2 + nx * e.off, e.y2 + ny * e.off)
        break
      }
      case 'leader': {
        for (const p of e.pts) add(p.x, p.y)
        const last = e.pts[e.pts.length - 1]
        if (last) add(last.x + e.text.length * e.h * 0.6, last.y + e.h)
        break
      }
      case 'dev': add(e.ax, e.ay); add(e.bx, e.by); break
    }
  }
  if (!isFinite(minX)) { minX = 0; minY = 0; maxX = 100; maxY = 100 }
  if (maxX - minX < 1e-6) maxX = minX + 1
  if (maxY - minY < 1e-6) maxY = minY + 1
  return { min: { x: minX, y: minY }, max: { x: maxX, y: maxY } }
}
