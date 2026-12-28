import type { CadEntity, Pt } from './types'
import { newId } from './dxf'

const RAD = Math.PI / 180
const DEG = 180 / Math.PI

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/* концы размерной линии dim: d1,d2 = концы на линии отступа, n — единичная нормаль */
export function dimGeom(e: { x1: number; y1: number; x2: number; y2: number; off: number }): { d1: Pt; d2: Pt; n: Pt } {
  const dx = e.x2 - e.x1
  const dy = e.y2 - e.y1
  const l = Math.hypot(dx, dy) || 1
  const n = { x: -dy / l, y: dx / l }
  return {
    n,
    d1: { x: e.x1 + n.x * e.off, y: e.y1 + n.y * e.off },
    d2: { x: e.x2 + n.x * e.off, y: e.y2 + n.y * e.off },
  }
}

/* ---------- точки сущности для привязок ---------- */

export function entityVertices(e: CadEntity): Pt[] {
  switch (e.kind) {
    case 'line':
      return [
        { x: e.x1, y: e.y1 },
        { x: e.x2, y: e.y2 },
      ]
    case 'poly':
      return e.pts
    case 'circle':
    case 'arc':
    case 'ellipse':
      return [{ x: e.cx, y: e.cy }]
    case 'text':
    case 'point':
      return [{ x: e.x, y: e.y }]
    case 'dim': {
      const g = dimGeom(e)
      return [
        { x: e.x1, y: e.y1 },
        { x: e.x2, y: e.y2 },
        g.d1,
        g.d2,
      ]
    }
    case 'leader':
      return e.pts
    case 'dev':
      return [
        { x: e.ax, y: e.ay },
        { x: e.bx, y: e.by },
      ]
  }
}

/* середины сегментов + квадрантные точки окружностей */
export function entityMidpoints(e: CadEntity): Pt[] {
  const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  switch (e.kind) {
    case 'line':
      return [mid({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 })]
    case 'poly': {
      const out: Pt[] = []
      const n = e.pts.length
      const last = e.closed ? n : n - 1
      for (let i = 0; i < last; i++) out.push(mid(e.pts[i], e.pts[(i + 1) % n]))
      return out
    }
    case 'circle':
      return [0, 90, 180, 270].map((a) => ({
        x: e.cx + e.r * Math.cos(a * RAD),
        y: e.cy + e.r * Math.sin(a * RAD),
      }))
    case 'arc': {
      const pts = [e.a1, e.a2]
      let span = (e.a2 - e.a1) % 360
      if (span <= 0) span += 360
      pts.push(e.a1 + span / 2)
      return pts.map((a) => ({
        x: e.cx + e.r * Math.cos(a * RAD),
        y: e.cy + e.r * Math.sin(a * RAD),
      }))
    }
    case 'dim': {
      const g = dimGeom(e)
      return [
        mid({ x: e.x1, y: e.y1 }, g.d1),
        mid({ x: e.x2, y: e.y2 }, g.d2),
        mid(g.d1, g.d2),
      ]
    }
    case 'leader': {
      const out: Pt[] = []
      for (let i = 0; i < e.pts.length - 1; i++) out.push(mid(e.pts[i], e.pts[i + 1]))
      return out
    }
    case 'dev':
      return [mid({ x: e.ax, y: e.ay }, { x: e.bx, y: e.by })]
    default:
      return []
  }
}

/* сегменты сущности (для привязки «ближайшая» и заливки) */
export function entitySegments(e: CadEntity): [Pt, Pt][] {
  switch (e.kind) {
    case 'line':
      return [[{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }]]
    case 'dim': {
      const g = dimGeom(e)
      return [
        [{ x: e.x1, y: e.y1 }, g.d1],
        [{ x: e.x2, y: e.y2 }, g.d2],
        [g.d1, g.d2],
      ]
    }
    case 'leader': {
      const out: [Pt, Pt][] = []
      for (let i = 0; i < e.pts.length - 1; i++) out.push([e.pts[i], e.pts[i + 1]])
      return out
    }
    case 'dev':
      return [[{ x: e.ax, y: e.ay }, { x: e.bx, y: e.by }]]
    case 'poly': {
      const out: [Pt, Pt][] = []
      const n = e.pts.length
      const last = e.closed ? n : n - 1
      for (let i = 0; i < last; i++) out.push([e.pts[i], e.pts[(i + 1) % n]])
      return out
    }
    default:
      return []
  }
}

export function projectToSegment(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  if (l2 === 0) return a
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2
  t = Math.max(0, Math.min(1, t))
  return { x: a.x + t * dx, y: a.y + t * dy }
}

export function projectToCircle(p: Pt, cx: number, cy: number, r: number): Pt {
  const dx = p.x - cx
  const dy = p.y - cy
  const l = Math.hypot(dx, dy) || 1
  return { x: cx + (dx / l) * r, y: cy + (dy / l) * r }
}

/* проекция точки на дугу (если угол вне дуги — null) */
function projectToArc(p: Pt, e: { cx: number; cy: number; r: number; a1: number; a2: number }): Pt | null {
  const a = Math.atan2(p.y - e.cy, p.x - e.cx) * DEG
  let span = (e.a2 - e.a1) % 360
  if (span <= 0) span += 360
  let rel = (a - e.a1) % 360
  if (rel < 0) rel += 360
  if (rel > span) return null
  return projectToCircle(p, e.cx, e.cy, e.r)
}

export type SnapKind = 'endpoint' | 'midpoint' | 'center' | 'nearest' | 'intersection'

export interface SnapResult {
  pt: Pt
  kind: SnapKind
}

export function findSnap(p: Pt, entities: CadEntity[], tol: number): SnapResult | null {
  let best: SnapResult | null = null
  let bestD = tol
  const tryPt = (pt: Pt, kind: SnapKind) => {
    const d = dist(p, pt)
    if (d < bestD) {
      bestD = d
      best = { pt, kind }
    }
  }
  for (const e of entities) {
    for (const v of entityVertices(e)) tryPt(v, e.kind === 'circle' || e.kind === 'arc' || e.kind === 'ellipse' ? 'center' : 'endpoint')
    for (const m of entityMidpoints(e)) tryPt(m, 'midpoint')
  }
  if (best) return best
  /* ближайшая точка на сегментах/окружностях/дугах */
  bestD = tol
  for (const e of entities) {
    for (const [a, b] of entitySegments(e)) tryPt(projectToSegment(p, a, b), 'nearest')
    if (e.kind === 'circle') tryPt(projectToCircle(p, e.cx, e.cy, e.r), 'nearest')
    if (e.kind === 'arc') {
      const q = projectToArc(p, e)
      if (q) tryPt(q, 'nearest')
    }
  }
  return best
}

/* ---------- bounding box ---------- */

export function entityBBox(e: CadEntity): { min: Pt; max: Pt } {
  const pts: Pt[] = []
  switch (e.kind) {
    case 'line':
      pts.push({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 })
      break
    case 'poly':
      pts.push(...e.pts)
      break
    case 'circle':
      return { min: { x: e.cx - e.r, y: e.cy - e.r }, max: { x: e.cx + e.r, y: e.cy + e.r } }
    case 'arc': {
      /* концы + квадрантные точки внутри дуги */
      let span = (e.a2 - e.a1) % 360
      if (span <= 0) span += 360
      const angles = [e.a1, e.a1 + span]
      for (let q = Math.ceil(e.a1 / 90) * 90; q < e.a1 + span; q += 90) angles.push(q)
      for (const a of angles) pts.push({ x: e.cx + e.r * Math.cos(a * RAD), y: e.cy + e.r * Math.sin(a * RAD) })
      break
    }
    case 'ellipse': {
      const rr = Math.hypot(e.mx, e.my)
      return { min: { x: e.cx - rr, y: e.cy - rr }, max: { x: e.cx + rr, y: e.cy + rr } }
    }
    case 'text': {
      const w = Math.max(e.text.length, 1) * e.h * 0.62
      pts.push({ x: e.x, y: e.y }, { x: e.x + w, y: e.y + e.h * 1.4 })
      break
    }
    case 'point':
      return { min: { x: e.x, y: e.y }, max: { x: e.x, y: e.y } }
    case 'dim': {
      const g = dimGeom(e)
      pts.push({ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }, g.d1, g.d2)
      break
    }
    case 'leader': {
      const last = e.pts[e.pts.length - 1] ?? { x: 0, y: 0 }
      const w = Math.max(e.text.length, 1) * e.h * 0.62
      pts.push(...e.pts, { x: last.x + w, y: last.y + e.h * 1.4 })
      break
    }
    case 'dev':
      pts.push({ x: e.ax, y: e.ay }, { x: e.bx, y: e.by })
      break
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of pts) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return { min: { x: minX, y: minY }, max: { x: maxX, y: maxY } }
}

export function entityInRect(e: CadEntity, min: Pt, max: Pt, crossing: boolean): boolean {
  const b = entityBBox(e)
  if (crossing) {
    return b.min.x <= max.x && b.max.x >= min.x && b.min.y <= max.y && b.max.y >= min.y
  }
  return b.min.x >= min.x && b.max.x <= max.x && b.min.y >= min.y && b.max.y <= max.y
}

/* ---------- трансформации ---------- */

const rot = (p: Pt, c: Pt, cos: number, sin: number): Pt => ({
  x: c.x + (p.x - c.x) * cos - (p.y - c.y) * sin,
  y: c.y + (p.x - c.x) * sin + (p.y - c.y) * cos,
})

const scl = (p: Pt, c: Pt, k: number): Pt => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k })

const refl = (p: Pt, a: Pt, b: Pt): Pt => {
  /* отражение относительно прямой ab */
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  if (l2 === 0) return p
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2
  const fx = a.x + t * dx
  const fy = a.y + t * dy
  return { x: 2 * fx - p.x, y: 2 * fy - p.y }
}

export function translateEntity(e: CadEntity, dx: number, dy: number): CadEntity {
  const t = (p: Pt) => ({ x: p.x + dx, y: p.y + dy })
  switch (e.kind) {
    case 'line':
      return { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy }
    case 'poly':
      return { ...e, pts: e.pts.map(t) }
    case 'circle':
    case 'arc':
    case 'ellipse':
      return { ...e, cx: e.cx + dx, cy: e.cy + dy }
    case 'text':
    case 'point':
      return { ...e, x: e.x + dx, y: e.y + dy }
    case 'dim':
      return { ...e, x1: e.x1 + dx, y1: e.y1 + dy, x2: e.x2 + dx, y2: e.y2 + dy }
    case 'leader':
      return { ...e, pts: e.pts.map(t) }
    case 'dev':
      return { ...e, ax: e.ax + dx, ay: e.ay + dy, bx: e.bx + dx, by: e.by + dy }
  }
}

export function rotateEntity(e: CadEntity, c: Pt, deg: number): CadEntity {
  const cos = Math.cos(deg * RAD)
  const sin = Math.sin(deg * RAD)
  const r = (p: Pt) => rot(p, c, cos, sin)
  switch (e.kind) {
    case 'line': {
      const a = r({ x: e.x1, y: e.y1 })
      const b = r({ x: e.x2, y: e.y2 })
      return { ...e, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
    }
    case 'poly':
      return { ...e, pts: e.pts.map((p) => r(p)) }
    case 'circle': {
      const cc = r({ x: e.cx, y: e.cy })
      return { ...e, cx: cc.x, cy: cc.y }
    }
    case 'arc': {
      const cc = r({ x: e.cx, y: e.cy })
      return { ...e, cx: cc.x, cy: cc.y, a1: e.a1 + deg, a2: e.a2 + deg }
    }
    case 'ellipse': {
      const cc = r({ x: e.cx, y: e.cy })
      const m = rot({ x: e.cx + e.mx, y: e.cy + e.my }, c, cos, sin)
      return { ...e, cx: cc.x, cy: cc.y, mx: m.x - cc.x, my: m.y - cc.y }
    }
    case 'text': {
      const p = r({ x: e.x, y: e.y })
      return { ...e, x: p.x, y: p.y, rot: (e.rot + deg) % 360 }
    }
    case 'point': {
      const p = r({ x: e.x, y: e.y })
      return { ...e, x: p.x, y: p.y }
    }
    case 'dim': {
      const a = r({ x: e.x1, y: e.y1 })
      const b = r({ x: e.x2, y: e.y2 })
      return { ...e, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
    }
    case 'leader':
      return { ...e, pts: e.pts.map(r) }
    case 'dev': {
      const a = r({ x: e.ax, y: e.ay })
      const b = r({ x: e.bx, y: e.by })
      return { ...e, ax: a.x, ay: a.y, bx: b.x, by: b.y }
    }
  }
}

export function scaleEntity(e: CadEntity, c: Pt, k: number): CadEntity {
  const s = (p: Pt) => scl(p, c, k)
  switch (e.kind) {
    case 'line': {
      const a = s({ x: e.x1, y: e.y1 })
      const b = s({ x: e.x2, y: e.y2 })
      return { ...e, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
    }
    case 'poly':
      return { ...e, pts: e.pts.map(s) }
    case 'circle':
    case 'arc': {
      const cc = s({ x: e.cx, y: e.cy })
      return { ...e, cx: cc.x, cy: cc.y, r: e.r * k }
    }
    case 'ellipse': {
      const cc = s({ x: e.cx, y: e.cy })
      return { ...e, cx: cc.x, cy: cc.y, mx: e.mx * k, my: e.my * k }
    }
    case 'text': {
      const p = s({ x: e.x, y: e.y })
      return { ...e, x: p.x, y: p.y, h: e.h * k }
    }
    case 'point': {
      const p = s({ x: e.x, y: e.y })
      return { ...e, x: p.x, y: p.y }
    }
    case 'dim': {
      const a = s({ x: e.x1, y: e.y1 })
      const b = s({ x: e.x2, y: e.y2 })
      return { ...e, x1: a.x, y1: a.y, x2: b.x, y2: b.y, off: e.off * k, h: e.h * k }
    }
    case 'leader':
      return { ...e, pts: e.pts.map(s), h: e.h * k }
    case 'dev': {
      const a = s({ x: e.ax, y: e.ay })
      const b = s({ x: e.bx, y: e.by })
      return { ...e, ax: a.x, ay: a.y, bx: b.x, by: b.y, h: e.h * k }
    }
  }
}

export function mirrorEntity(e: CadEntity, a: Pt, b: Pt): CadEntity {
  const m = (p: Pt) => refl(p, a, b)
  const axisAng = Math.atan2(b.y - a.y, b.x - a.x) * DEG
  const reflAng = (ang: number) => 2 * axisAng - ang
  switch (e.kind) {
    case 'line': {
      const p1 = m({ x: e.x1, y: e.y1 })
      const p2 = m({ x: e.x2, y: e.y2 })
      return { ...e, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y }
    }
    case 'poly':
      return { ...e, pts: e.pts.map(m) }
    case 'circle': {
      const c = m({ x: e.cx, y: e.cy })
      return { ...e, cx: c.x, cy: c.y }
    }
    case 'arc': {
      const c = m({ x: e.cx, y: e.cy })
      /* отражение переводит CCW в CW — меняем концы и углы */
      return { ...e, cx: c.x, cy: c.y, a1: reflAng(e.a2), a2: reflAng(e.a1) }
    }
    case 'ellipse': {
      const c = m({ x: e.cx, y: e.cy })
      const mp = m({ x: e.cx + e.mx, y: e.cy + e.my })
      return { ...e, cx: c.x, cy: c.y, mx: mp.x - c.x, my: mp.y - c.y }
    }
    case 'text': {
      const p = m({ x: e.x, y: e.y })
      return { ...e, x: p.x, y: p.y, rot: reflAng(e.rot) }
    }
    case 'point': {
      const p = m({ x: e.x, y: e.y })
      return { ...e, x: p.x, y: p.y }
    }
    case 'dim': {
      const p1 = m({ x: e.x1, y: e.y1 })
      const p2 = m({ x: e.x2, y: e.y2 })
      /* отражение переворачивает сторону размерной линии */
      return { ...e, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, off: -e.off }
    }
    case 'leader':
      return { ...e, pts: e.pts.map(m) }
    case 'dev': {
      const pa = m({ x: e.ax, y: e.ay })
      const pb = m({ x: e.bx, y: e.by })
      return { ...e, ax: pa.x, ay: pa.y, bx: pb.x, by: pb.y }
    }
  }
}

/* ---------- смещение (offset) ---------- */

function lineIntersect(p1: Pt, d1: Pt, p2: Pt, d2: Pt): Pt | null {
  const det = d1.x * d2.y - d1.y * d2.x
  if (Math.abs(det) < 1e-10) return null
  const t = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / det
  return { x: p1.x + t * d1.x, y: p1.y + t * d1.y }
}

export function offsetEntity(e: CadEntity, d: number, side: Pt): CadEntity | null {
  if (d === 0) return null
  switch (e.kind) {
    case 'line': {
      const dx = e.x2 - e.x1
      const dy = e.y2 - e.y1
      const l = Math.hypot(dx, dy)
      if (l === 0) return null
      /* левая нормаль */
      const nx = -dy / l
      const ny = dx / l
      const mid = { x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 }
      const s = Math.sign((side.x - mid.x) * nx + (side.y - mid.y) * ny) || 1
      return {
        ...e, id: newId(),
        x1: e.x1 + nx * d * s, y1: e.y1 + ny * d * s,
        x2: e.x2 + nx * d * s, y2: e.y2 + ny * d * s,
      }
    }
    case 'circle': {
      const inside = dist(side, { x: e.cx, y: e.cy }) < e.r
      const r = e.r + (inside ? -d : d)
      if (r <= 0) return null
      return { ...e, id: newId(), r }
    }
    case 'arc': {
      const inside = dist(side, { x: e.cx, y: e.cy }) < e.r
      const r = e.r + (inside ? -d : d)
      if (r <= 0) return null
      return { ...e, id: newId(), r }
    }
    case 'poly': {
      const build = (sign: number): Pt[] | null => {
        const pts = e.pts
        const n = pts.length
        const last = e.closed ? n : n - 1
        const segs: { p: Pt; dir: Pt }[] = []
        for (let i = 0; i < last; i++) {
          const a = pts[i]
          const b = pts[(i + 1) % n]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const l = Math.hypot(dx, dy)
          if (l === 0) continue
          const nx = (-dy / l) * d * sign
          const ny = (dx / l) * d * sign
          segs.push({
            p: { x: (a.x + b.x) / 2 + nx, y: (a.y + b.y) / 2 + ny },
            dir: { x: dx / l, y: dy / l },
          })
        }
        if (segs.length < 2 && !e.closed) {
          if (segs.length === 1) {
            const a = pts[0]
            const b = pts[1]
            const dx = b.x - a.x
            const dy = b.y - a.y
            const l = Math.hypot(dx, dy) || 1
            return [
              { x: a.x + (-dy / l) * d * sign, y: a.y + (dx / l) * d * sign },
              { x: b.x + (-dy / l) * d * sign, y: b.y + (dx / l) * d * sign },
            ]
          }
          return null
        }
        const out: Pt[] = []
        const count = e.closed ? segs.length : segs.length - 1
        for (let i = 0; i < count; i++) {
          const s1 = segs[i]
          const s2 = segs[(i + 1) % segs.length]
          const q = lineIntersect(s1.p, s1.dir, s2.p, s2.dir)
          out.push(q ?? s1.p)
        }
        if (!e.closed && segs.length > 1) {
          /* концы — по нормалям крайних сегментов */
          const a = pts[0]
          const b = pts[1]
          const l1 = Math.hypot(b.x - a.x, b.y - a.y) || 1
          out.unshift({ x: a.x + (-(b.y - a.y) / l1) * d * sign, y: a.y + ((b.x - a.x) / l1) * d * sign })
          const c = pts[n - 2]
          const dd = pts[n - 1]
          const l2 = Math.hypot(dd.x - c.x, dd.y - c.y) || 1
          out.push({ x: dd.x + (-(dd.y - c.y) / l2) * d * sign, y: dd.y + ((dd.x - c.x) / l2) * d * sign })
        }
        return out
      }
      const plus = build(1)
      const minus = build(-1)
      if (!plus && !minus) return null
      /* выбираем сторону по близости к точке клика */
      const probe = (pts: Pt[] | null) =>
        pts ? dist(side, pts[Math.floor(pts.length / 2)]) : Infinity
      const pts = probe(plus) <= probe(minus) ? plus : minus
      if (!pts || pts.length < 2) return null
      return { ...e, id: newId(), pts }
    }
    default:
      return null
  }
}

/* ---------- дуга по 3 точкам ---------- */

export function arcFrom3(p1: Pt, p2: Pt, p3: Pt): { cx: number; cy: number; r: number; a1: number; a2: number } | null {
  const ax = p1.x, ay = p1.y
  const bx = p2.x, by = p2.y
  const cx = p3.x, cy = p3.y
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
  if (Math.abs(d) < 1e-8) return null
  const a2v = ax * ax + ay * ay
  const b2v = bx * bx + by * by
  const c2v = cx * cx + cy * cy
  const ux = (a2v * (by - cy) + b2v * (cy - ay) + c2v * (ay - by)) / d
  const uy = (a2v * (cx - bx) + b2v * (ax - cx) + c2v * (bx - ax)) / d
  const r = Math.hypot(ax - ux, ay - uy)
  const ang = (p: Pt) => Math.atan2(p.y - uy, p.x - ux) * DEG
  const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  if (cross > 0) {
    return { cx: ux, cy: uy, r, a1: ang(p1), a2: ang(p3) }
  }
  return { cx: ux, cy: uy, r, a1: ang(p3), a2: ang(p1) }
}

/* ---------- измерения ---------- */

export function polyArea(pts: Pt[], closed: boolean): number {
  let s = 0
  const n = pts.length
  const last = closed ? n : n - 1
  for (let i = 0; i < last; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s) / 2
}

export function polyPerimeter(pts: Pt[], closed: boolean): number {
  let s = 0
  const n = pts.length
  const last = closed ? n : n - 1
  for (let i = 0; i < last; i++) s += dist(pts[i], pts[(i + 1) % n])
  return s
}
