import { useEffect, useRef, useState } from 'react'
import {
  Box,
  Building2,
  Camera,
  FileText,
  MapPin,
  Plus,
  RefreshCw,
  Satellite,
  Save,
  Trash2,
  Trees,
  TriangleAlert,
} from 'lucide-react'
import {
  cloudCadastre,
  cloudObjDelete,
  cloudObjList,
  cloudObjSave,
  type ObjRecord,
} from './api'
import { Site3D, type LandEl } from './Site3D'
import { genplanIfc } from './ifc'
import { parseSpecText } from './textToSpec'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const fmtN = (n: number) =>
  n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
const fmtDate = (iso: string) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU') : '—'

/* ---------- кадастр и спутник ---------- */

type Pt = [number, number]

type Parcel = {
  cn: string
  area: number | null
  type: string
  address: string
  /* контур участка в метрах: 0..w × 0..h, y=0 на севере */
  poly: Pt[]
  /* mercator-рамка участка для спутниковых тайлов */
  merc: { minX: number; maxX: number; minY: number; maxY: number }
}

const R_E = 6378137

const inPoly = (x: number, y: number, poly: Pt[]) => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/* здание удовлетворяет отступу s от границы участка:
   прямоугольник, расширенный на s, целиком внутри контура
   (4 угла + 4 середины сторон) */
const fitsSetback = (b: { x: number; y: number; w: number; h: number }, s: number, poly: Pt[]) =>
  [
    [b.x - s, b.y - s],
    [b.x + b.w + s, b.y - s],
    [b.x + b.w + s, b.y + b.h + s],
    [b.x - s, b.y + b.h + s],
    [b.x + b.w / 2, b.y - s],
    [b.x + b.w + s, b.y + b.h / 2],
    [b.x + b.w / 2, b.y + b.h + s],
    [b.x - s, b.y + b.h / 2],
  ].every(([x, y]) => inPoly(x, y, poly))

const clipToPoly = (bld: Bld[], poly: Pt[], setback = 0): Bld[] =>
  bld.filter((b) => fitsSetback(b, setback, poly))

const polyArea = (poly: Pt[]) => {
  let s = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]
  return Math.abs(s) / 2
}

const polyAreaSigned = (poly: Pt[]) => {
  let s = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]
  return s / 2
}

/* обрезка выпуклого прямоугольника произвольным полигоном (Сазерленд–Ходжман):
   результат — зона произвольной формы, целиком внутри участка */
const clipRectPoly = (r: { x: number; y: number; w: number; h: number }, poly: Pt[]): Pt[] => {
  let out: Pt[] = [
    [r.x, r.y],
    [r.x + r.w, r.y],
    [r.x + r.w, r.y + r.h],
    [r.x, r.y + r.h],
  ]
  const sign = Math.sign(polyAreaSigned(poly)) || 1
  const cross = (a: Pt, b: Pt, p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
  const inside = (a: Pt, b: Pt, p: Pt) => cross(a, b, p) * sign >= -1e-9
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const A = poly[j]
    const B = poly[i]
    const res: Pt[] = []
    for (let k = 0, l = out.length - 1; k < out.length; l = k++) {
      const S = out[l]
      const E = out[k]
      const Ein = inside(A, B, E)
      const Sin = inside(A, B, S)
      if (Ein !== Sin) {
        /* точка пересечения отрезка SE с ребром AB */
        const dx = E[0] - S[0]
        const dy = E[1] - S[1]
        const denom = cross(A, B, E) - cross(A, B, S)
        const t = denom === 0 ? 0 : -cross(A, B, S) / denom
        res.push([S[0] + dx * t, S[1] + dy * t])
      }
      if (Ein) res.push(E)
    }
    out = res
    if (!out.length) break
  }
  return out
}

/* детерминированный генератор случайных чисел */
function mulberry32(a: number) {
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Params = {
  w: number
  h: number
  setback: number
  dist: number
  fmin: number
  fmax: number
  slabW: number
  slabH: number
  towerW: number
  kzMax: number
  fnMax: number
  yard: 'shared' | 'split'
}

type BldT = 'slab' | 'tower' | 'office' | 'school' | 'kinder' | 'podium'

type Bld = {
  x: number
  y: number
  w: number
  h: number
  f: number
  t: BldT
  /* башни на стилобате (для t='podium') */
  kids?: Bld[]
  /* зоны отдыха на кровле стилобата */
  zones?: { x: number; y: number; w: number; h: number }[]
  /* нормативная прилегающая территория (школа/детсад) —
     полигоны внутри участка, могут быть с разных сторон здания */
  terr?: Pt[][]
}

type Tep = {
  siteArea: number
  builtArea: number
  kz: number
  count: number
  gba: number
  fmax: number
  favg: number
  viol: string[]
}

type Variant = { label: string; bld: Bld[]; tep: Tep; court?: { x: number; y: number; w: number; h: number } }

const inner = (p: Params) => ({
  x: p.setback,
  y: p.setback,
  w: p.w - p.setback * 2,
  h: p.h - p.setback * 2,
})

const calcTep = (p: Params, bld: Bld[], siteAreaOverride?: number): Tep => {
  const siteArea = siteAreaOverride ?? p.w * p.h
  const builtArea = bld.reduce((s, b) => s + b.w * b.h, 0)
  /* стилобат: НП = подиум×этажи + башни на нём */
  const gba = bld.reduce(
    (s, b) =>
      s +
      b.w * b.h * b.f +
      (b.kids ?? []).reduce((a, k) => a + k.w * k.h * k.f, 0),
    0,
  )
  const fmax = bld.reduce(
    (m, b) => Math.max(m, b.f + (b.kids ?? []).reduce((a, k) => Math.max(a, k.f), 0)),
    0,
  )
  const kz = siteArea > 0 ? (builtArea / siteArea) * 100 : 0
  const viol: string[] = []
  if (kz > p.kzMax) viol.push(`КЗ ${kz.toFixed(1)}% > норматива ${p.kzMax}%`)
  if (fmax > p.fnMax) viol.push(`Этажность ${fmax} > ПЗЗ ${p.fnMax}`)
  return {
    siteArea,
    builtArea,
    kz,
    count: bld.length,
    gba,
    fmax,
    favg: bld.length ? bld.reduce((s, b) => s + b.f, 0) / bld.length : 0,
    viol,
  }
}

/* периметральная (квартальная) застройка */
function genPerimeter(p: Params, rng: () => number): Bld[] {
  const r = inner(p)
  const fl = () => p.fmin + Math.floor(rng() * (p.fmax - p.fmin + 1))
  const out: Bld[] = []
  for (const y of [r.y, r.y + r.h - p.slabH]) {
    let x = r.x + p.slabH + p.dist
    while (x + p.slabW <= r.x + r.w - p.slabH) {
      out.push({ x, y, w: p.slabW, h: p.slabH, f: fl(), t: 'slab' })
      x += p.slabW + p.dist
    }
  }
  for (const x of [r.x, r.x + r.w - p.slabH]) {
    let y = r.y
    while (y + p.slabW <= r.y + r.h) {
      out.push({ x, y, w: p.slabH, h: p.slabW, f: fl(), t: 'slab' })
      y += p.slabW + p.dist
    }
  }
  return out
}

/* рядовая (секционная) застройка */
function genRows(p: Params, rng: () => number): Bld[] {
  const r = inner(p)
  const fl = () => p.fmin + Math.floor(rng() * (p.fmax - p.fmin + 1))
  const out: Bld[] = []
  const rowStep = p.slabH + Math.max(p.dist, p.slabH * 1.6)
  const colStep = p.slabW + Math.max(p.dist, p.slabW * 0.3)
  let y = r.y
  while (y + p.slabH <= r.y + r.h) {
    let x = r.x
    while (x + p.slabW <= r.x + r.w) {
      out.push({ x, y, w: p.slabW, h: p.slabH, f: fl(), t: 'slab' })
      x += colStep
    }
    y += rowStep
  }
  return out
}

/* смешанная: периметр + точечные башни внутри квартала */
function genMixed(p: Params, rng: () => number): Bld[] {
  const out = genPerimeter(p, rng)
  const inset = p.slabH + Math.max(p.dist, p.slabH * 1.2)
  const r = inner(p)
  const innerR = { x: r.x + inset, y: r.y + inset, w: r.w - inset * 2, h: r.h - inset * 2 }
  if (innerR.w < p.towerW || innerR.h < p.towerW) return out
  const fl = () => p.fmin + Math.floor(rng() * (p.fmax - p.fmin + 1))
  const step = p.towerW + p.dist
  for (let y = innerR.y + p.dist / 2; y + p.towerW <= innerR.y + innerR.h; y += step)
    for (let x = innerR.x + p.dist / 2; x + p.towerW <= innerR.x + innerR.w; x += step)
      out.push({ x, y, w: p.towerW, h: p.towerW, f: fl(), t: 'tower' })
  return out
}

const STRATEGIES: { label: string; gen: (p: Params, rng: () => number) => Bld[] }[] = [
  { label: 'Периметральная', gen: genPerimeter },
  { label: 'Рядовая', gen: genRows },
  { label: 'Смешанная', gen: genMixed },
]

/* ---------- благоустройство ---------- */

type LandVariant = {
  label: string
  els: LandEl[]
  stats: { trees: number; greenPct: number; lots: number; parking: number }
}

const freeRect = (x: number, y: number, w: number, h: number, bld: Bld[], m = 2.5) =>
  !bld.some(
    (b) => x < b.x + b.w + m && x + w > b.x - m && y < b.y + b.h + m && y + h > b.y - m,
  )

const inAvoid = (
  x: number,
  y: number,
  avoid: { x: number; y: number; w: number; h: number }[],
  m = 1,
) => avoid.some((a) => x > a.x - m && x < a.x + a.w + m && y > a.y - m && y < a.y + a.h + m)

function courtyard(p: Params) {
  const r = inner(p)
  const inset = p.slabH + p.dist
  return { x: r.x + inset, y: r.y + inset, w: r.w - inset * 2, h: r.h - inset * 2 }
}

function crossPaths(c: { x: number; y: number; w: number; h: number }): LandEl[] {
  return [
    { t: 'path', x: c.x + c.w / 2 - 1.5, y: c.y, w: 3, h: c.h },
    { t: 'path', x: c.x, y: c.y + c.h / 2 - 1.5, w: c.w, h: 3 },
  ]
}

function scatterTrees(
  els: LandEl[],
  p: Params,
  bld: Bld[],
  rng: () => number,
  step: number,
  avoid: { x: number; y: number; w: number; h: number }[],
) {
  const r = inner(p)
  for (let y = r.y + 5; y < r.y + r.h - 4; y += step)
    for (let x = r.x + 5; x < r.x + r.w - 4; x += step) {
      const jx = x + (rng() - 0.5) * step * 0.55
      const jy = y + (rng() - 0.5) * step * 0.55
      if (freeRect(jx, jy, 1, 1, bld, 3) && !inAvoid(jx, jy, avoid, 1.5))
        els.push({ t: 'tree', x: jx, y: jy, r: 1.6 + rng() * 1.5 })
    }
}

/* «Зелёный квартал»: газон двора + водоём + густые посадки */
function landGreen(p: Params, bld: Bld[], rng: () => number): LandEl[] {
  const els: LandEl[] = []
  const c = courtyard(p)
  const avoid: { x: number; y: number; w: number; h: number }[] = []
  if (c.w > 10 && c.h > 10) {
    const lawn = { x: c.x + 5, y: c.y + 5, w: c.w - 10, h: c.h - 10 }
    els.push({ t: 'lawn', ...lawn })
    const water = {
      x: c.x + c.w * 0.15,
      y: c.y + c.h * 0.15,
      w: Math.min(24, c.w * 0.35),
      h: Math.min(14, c.h * 0.35),
    }
    if (freeRect(water.x, water.y, water.w, water.h, bld)) {
      els.push({ t: 'water', ...water })
      avoid.push(water)
    }
    const paths = crossPaths(lawn)
    els.push(...paths)
    avoid.push(...paths)
  }
  scatterTrees(els, p, bld, rng, 13, avoid)
  return els
}

/* «Семейный»: детская и спортивная площадки + дорожки + умеренное озеленение */
function landFamily(p: Params, bld: Bld[], rng: () => number): LandEl[] {
  const els: LandEl[] = []
  const c = courtyard(p)
  const avoid: { x: number; y: number; w: number; h: number }[] = []
  if (c.w > 34 && c.h > 26) {
    const pads: LandEl[] = [
      { t: 'play', x: c.x + 6, y: c.y + 6, w: 20, h: 13 },
      { t: 'sport', x: c.x + c.w - 32, y: c.y + c.h - 22, w: 26, h: 15 },
    ]
    for (const pad of pads)
      if (pad.t !== 'tree' && freeRect(pad.x, pad.y, pad.w, pad.h, bld)) {
        els.push(pad)
        avoid.push(pad)
      }
    const lawn = { x: c.x + 8, y: c.y + 8, w: c.w - 16, h: c.h - 16 }
    if (freeRect(lawn.x, lawn.y, lawn.w, lawn.h, bld)) els.push({ t: 'lawn', ...lawn })
    const paths = crossPaths(c)
    els.push(...paths)
    avoid.push(...paths)
  }
  scatterTrees(els, p, bld, rng, 18, avoid)
  return els
}

/* «Утилитарный»: проезды + машино-места вдоль кромок, редкое озеленение */
function landUtility(p: Params, bld: Bld[], rng: () => number): LandEl[] {
  const els: LandEl[] = []
  const r = inner(p)
  const avoid: { x: number; y: number; w: number; h: number }[] = []
  const laneH = 5.5
  const cellW = 2.7
  const cellD = 5.5
  const rowsY = [r.y]
  if (r.h > 70) rowsY.push(r.y + r.h - laneH - cellD - 1)
  for (const ry of rowsY) {
    const lane = { x: r.x, y: ry, w: r.w, h: laneH }
    els.push({ t: 'drive', ...lane })
    avoid.push(lane)
    const rowY = ry + laneH + 1
    for (let x = r.x; x + cellW <= r.x + r.w; x += cellW + 0.4)
      if (freeRect(x, rowY, cellW, cellD, bld, 0.8)) {
        const cell = { x, y: rowY, w: cellW, h: cellD }
        els.push({ t: 'parking', ...cell })
        avoid.push(cell)
      }
  }
  scatterTrees(els, p, bld, rng, 21, avoid)
  return els
}

const LAND_STRATEGIES = [
  { label: 'Зелёный квартал', gen: landGreen },
  { label: 'Семейный', gen: landFamily },
  { label: 'Утилитарный', gen: landUtility },
]

/* ---------- размещение заданных зданий внутри контура участка ---------- */

export type Spec = {
  /* house — жилой дом, office — офисное здание, school — школа, kinder — детский сад */
  type: 'house' | 'office' | 'school' | 'kinder'
  /* для house/office: section — секция, tower — одиночная башня,
     podium — несколько башен на едином стилобате */
  form: 'section' | 'tower' | 'podium'
  /* габариты секции/башни в плане, м */
  w: number
  h: number
  /* этажность здания (для podium — этажность башен) */
  fmin: number
  fmax: number
  /* этажность стилобата (нижнего уровня) */
  podiumF: number
  /* число башен на стилобате */
  towers: number
  /* расстояние между башнями на стилобате, м */
  towerGap: number
  /* зоны отдыха на стилобате: none / shared — общая / single — одиночные */
  zoneMode: 'none' | 'shared' | 'single'
  /* число одиночных зон и их размер (сторона, м) */
  zoneCount: number
  zoneSize: number
  /* количество объектов */
  qty: number
  /* вместимость, детей (school/kinder) */
  capacity: number
}

/* нормативные габариты школы/детсада по вместимости и этажности, м */
function instGeom(s: Spec): { w: number; h: number; f: number; terrA: number } {
  const cap = Math.max(20, s.capacity)
  const f = Math.max(1, Math.min(4, Math.round(s.fmin || 2)))
  if (s.type === 'school') {
    /* ~11 м² надземной площади на ученика; территория ~20 м²/уч */
    const a = (cap * 11) / f
    const w = Math.sqrt(a * 1.8)
    return { w, h: a / w, f, terrA: cap * 20 }
  }
  /* детский сад: ~12 м² НП на ребёнка; территория ~35 м²/ребёнка */
  const a = (cap * 12) / f
  const w = Math.sqrt(a * 1.6)
  return { w, h: a / w, f, terrA: cap * 35 }
}

/* подготовленный к размещению объект */
type Item = {
  /* габариты в плане до поворота */
  w: number
  h: number
  /* штамп здания в позиции (x,y,w,h уже повёрнуты) */
  make: (x: number, y: number, w: number, h: number, rng: () => number) => Bld
  /* нормативная площадь прилегающей территории, м² */
  terr?: { area: number }
}

function specItems(specs: Spec[], rng: () => number): Item[] {
  const items: Item[] = []
  for (const s of specs) {
    for (let i = 0; i < Math.max(0, Math.round(s.qty)); i++) {
      const fl = () => s.fmin + Math.floor(rng() * Math.max(1, s.fmax - s.fmin + 1))
      if (s.type === 'school' || s.type === 'kinder') {
        const g = instGeom(s)
        items.push({
          w: g.w,
          h: g.h,
          terr: { area: g.terrA },
          make: (x, y, w, h) => ({ x, y, w, h, f: g.f, t: s.type }),
        })
      } else if (s.form === 'podium') {
        /* башни на едином стилобате: форма и площадь подиума — по сетке башен,
           зоны отдыха на кровле по выбранному режиму */
        const n = Math.max(1, Math.round(s.towers))
        const gap = Math.max(2, s.towerGap || 6)
        items.push({
          w: s.w,
          h: s.h,
          make: (x, y, w, h, r) => {
            /* общая зона отдыха — резерв полосы ~35% длинной стороны */
            const shared = s.zoneMode === 'shared' && w >= h ? { side: 'x' as const } : s.zoneMode === 'shared' ? { side: 'y' as const } : null
            const zw = shared?.side === 'x' ? Math.max(14, w * 0.35) : 0
            const zh = shared?.side === 'y' ? Math.max(14, h * 0.35) : 0
            const aw = w - zw - (zw ? gap : 0)
            const ah = h - zh - (zh ? gap : 0)
            /* сетка башен на подиуме: вариативное число колонок */
            const cols = Math.max(1, Math.min(n, 1 + Math.floor(r() * n)))
            const rows = Math.ceil(n / cols)
            const tw = Math.max(6, Math.min(aw * 0.9, (aw - gap * (cols - 1)) / cols))
            const th = Math.max(6, Math.min(ah * 0.9, (ah - gap * (rows - 1)) / rows))
            const ox = (aw - (cols * tw + gap * (cols - 1))) / 2
            const oy = (ah - (rows * th + gap * (rows - 1))) / 2
            const kids: Bld[] = []
            for (let k = 0; k < n; k++) {
              const c = k % cols
              const rr = Math.floor(k / cols)
              kids.push({
                x: x + ox + c * (tw + gap),
                y: y + oy + rr * (th + gap),
                w: tw,
                h: th,
                f: s.fmin + Math.floor(r() * Math.max(1, s.fmax - s.fmin + 1)),
                t: s.type === 'office' ? 'office' : 'tower',
              })
            }
            /* башни строго внутри кровли стилобата */
            const kidsIn = kids.filter(
              (k) =>
                k.x >= x + 1.5 &&
                k.y >= y + 1.5 &&
                k.x + k.w <= x + aw - 1.5 &&
                k.y + k.h <= y + ah - 1.5,
            )
            kids.length = 0
            kids.push(...kidsIn)
            const zones: { x: number; y: number; w: number; h: number }[] = []
            if (shared?.side === 'x') zones.push({ x: x + aw + gap, y: y + 3, w: zw - 6, h: h - 6 })
            else if (shared?.side === 'y') zones.push({ x: x + 3, y: y + ah + gap, w: w - 6, h: zh - 6 })
            else if (s.zoneMode === 'single') {
              /* одиночные зоны отдыха в свободных местах кровли */
              const zs = Math.max(4, s.zoneSize || 10)
              const clear = 2
              for (let zi = 0; zi < Math.max(1, Math.round(s.zoneCount)); zi++) {
                for (let a = 0; a < 160; a++) {
                  const zx = x + 3 + r() * Math.max(0, w - 6 - zs)
                  const zy = y + 3 + r() * Math.max(0, h - 6 - zs)
                  const ok =
                    kids.every(
                      (k) =>
                        zx + zs + clear <= k.x ||
                        k.x + k.w + clear <= zx ||
                        zy + zs + clear <= k.y ||
                        k.y + k.h + clear <= zy,
                    ) &&
                    zones.every(
                      (z0) =>
                        zx + zs + clear <= z0.x ||
                        z0.x + z0.w + clear <= zx ||
                        zy + zs + clear <= z0.y ||
                        z0.y + z0.h + clear <= zy,
                    )
                  if (ok) {
                    zones.push({ x: zx, y: zy, w: zs, h: zs })
                    break
                  }
                }
              }
            }
            return { x, y, w, h, f: Math.max(1, s.podiumF), t: 'podium', kids, zones }
          },
        })
      } else {
        const t: BldT = s.type === 'office' ? 'office' : s.form === 'tower' ? 'tower' : 'slab'
        items.push({
          w: s.w,
          h: s.h,
          make: (x, y, w, h) => ({ x, y, w, h, f: fl(), t }),
        })
      }
    }
  }
  return items.sort((a, b) => b.w * b.h - a.w * a.h)
}

/* жадный размещатель: сортировка по площади, случайные позиции, повороты,
   проверка внутри полигона + отступы от границ + разрывы + общий двор */
function placeBuildings(
  specs: Spec[],
  poly: Pt[],
  dist: number,
  margin: number,
  seed: number,
  court?: { x: number; y: number; w: number; h: number },
): Bld[] {
  const rng = mulberry32(seed)
  const minX = Math.min(...poly.map((q) => q[0]))
  const maxX = Math.max(...poly.map((q) => q[0]))
  const minY = Math.min(...poly.map((q) => q[1]))
  const maxY = Math.max(...poly.map((q) => q[1]))
  const items = specItems(specs, rng)
  const placed: Bld[] = []
  const occup = (b: Bld) => {
    let x0 = b.x
    let y0 = b.y
    let x2 = b.x + b.w
    let y2 = b.y + b.h
    if (b.terr)
      for (const pl of b.terr)
        for (const q of pl) {
          x0 = Math.min(x0, q[0])
          y0 = Math.min(y0, q[1])
          x2 = Math.max(x2, q[0])
          y2 = Math.max(y2, q[1])
        }
    return { x: x0, y: y0, x2, y2 }
  }
  const free = (u: { x: number; y: number; x2: number; y2: number }) => {
    if (court && !(u.x2 <= court.x || court.x + court.w <= u.x || u.y2 <= court.y || court.y + court.h <= u.y))
      return false
    for (const b of placed) {
      const o = occup(b)
      if (!(u.x2 + dist <= o.x || o.x2 + dist <= u.x || u.y2 + dist <= o.y || o.y2 + dist <= u.y))
        return false
    }
    return true
  }
  /* территория вокруг здания: кандидаты на 4 стороны, обрезка по контуру участка —
     принимаются все валидные части суммарно ≥70% нормативной площади */
  const pickTerr = (x: number, y: number, w: number, h: number, area: number): Pt[][] | null => {
    const dw = area / w
    const dh = area / h
    const cands = [
      { x, y: y + h, w, h: dw },
      { x, y: y - dw, w, h: dw },
      { x: x - dh, y, w: dh, h },
      { x: x + w, y, w: dh, h },
    ]
    const parts: Pt[][] = []
    let tot = 0
    for (const c of cands) {
      const cl = clipRectPoly(c, poly)
      if (cl.length < 3) continue
      const a = polyArea(cl)
      if (a < area * 0.15) continue
      let x0 = x
      let y0 = y
      let x2 = x + w
      let y2 = y + h
      for (const q of cl) {
        x0 = Math.min(x0, q[0])
        y0 = Math.min(y0, q[1])
        x2 = Math.max(x2, q[0])
        y2 = Math.max(y2, q[1])
      }
      if (!free({ x: x0, y: y0, x2, y2 })) continue
      parts.push(cl)
      tot += a
    }
    return tot >= area * 0.7 ? parts : null
  }
  const fits = (
    x: number,
    y: number,
    w: number,
    h: number,
    it: Item,
  ): Pt[][] | null | false => {
    /* отступ от границы участка — расширенный на margin прямоугольник внутри контура */
    if (!fitsSetback({ x, y, w, h }, margin, poly)) return false
    if (it.terr) {
      /* территория не пересекает границы — обрезанные по контуру зоны вокруг здания */
      const terr = pickTerr(x, y, w, h, it.terr.area)
      if (!terr) return false
      return terr
    }
    return free({ x, y, x2: x + w, y2: y + h }) ? [] : false
  }
  for (const it of items) {
    for (let a = 0; a < 900; a++) {
      const rot = rng() < 0.5
      const w = rot ? it.h : it.w
      const h = rot ? it.w : it.h
      if (maxX - minX < w || maxY - minY < h) break
      const x = minX + rng() * (maxX - minX - w)
      const y = minY + rng() * (maxY - minY - h)
      const fr = fits(x, y, w, h, it)
      if (fr !== false) {
        const b = it.make(x, y, w, h, rng)
        if (fr && fr.length) b.terr = fr
        placed.push(b)
        break
      }
    }
  }
  return placed
}

function landStats(p: Params, els: LandEl[]) {
  let trees = 0
  let green = 0
  let lots = 0
  let parking = 0
  for (const e of els) {
    if (e.t === 'tree') {
      trees++
      green += Math.PI * e.r * e.r * 0.7
    } else if (e.t === 'lawn') {
      green += e.w * e.h
    } else if (e.t === 'play' || e.t === 'sport' || e.t === 'water') {
      lots++
    } else if (e.t === 'parking') {
      parking += e.w > 4 ? Math.floor(e.w / 3) : 1
    }
  }
  return { trees, greenPct: Math.min(100, (green / (p.w * p.h)) * 100), lots, parking }
}

const BLD_COLOR: Record<BldT, string> = {
  slab: '#0071E3',
  tower: '#5E5CE6',
  office: '#0E8BA8',
  school: '#D98E32',
  kinder: '#C65B8A',
  podium: '#4C5057',
}

function PlanSvg({
  p,
  bld,
  height,
  poly,
  satImg,
  satBox,
  court,
}: {
  p: Params
  bld: Bld[]
  height: number
  poly?: Pt[]
  satImg?: string
  satBox?: { x: number; y: number; w: number; h: number } | null
  court?: { x: number; y: number; w: number; h: number }
}) {
  const path = poly?.length
    ? `M ${poly.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' L ')} Z`
    : null
  /* рамка отображения — по контуру участка, а не по полям W/H;
     со спутником — по рамке снимка (контекст вокруг участка) */
  const bx = poly?.length ? Math.min(...poly.map((q) => q[0])) : 0
  const by = poly?.length ? Math.min(...poly.map((q) => q[1])) : 0
  const bw = poly?.length ? Math.max(...poly.map((q) => q[0])) - bx : p.w
  const bh = poly?.length ? Math.max(...poly.map((q) => q[1])) - by : p.h
  const vx = satImg && satBox ? satBox.x : bx
  const vy = satImg && satBox ? satBox.y : by
  const vw = satImg && satBox ? satBox.w : bw
  const vh = satImg && satBox ? satBox.h : bh
  return (
    <svg
      viewBox={`${vx} ${vy} ${vw} ${vh}`}
      style={{ width: '100%', height }}
      className="rounded-lg bg-[#F5F7FA]"
      preserveAspectRatio="xMidYMid meet"
    >
      {satImg && (
        <image
          href={satImg}
          x={satBox ? satBox.x : bx}
          y={satBox ? satBox.y : by}
          width={satBox ? satBox.w : bw}
          height={satBox ? satBox.h : bh}
          preserveAspectRatio="none"
        />
      )}
      {path ? (
        <path
          d={path}
          fill={satImg ? '#E5EDDA' : '#F5F7FA'}
          stroke="#E84E1B"
          strokeWidth={1}
        />
      ) : (
        <rect x={0.5} y={0.5} width={p.w - 1} height={p.h - 1} fill="none" stroke="#1D1D1F" strokeWidth={0.8} />
      )}
      {p.setback > 0 && !path && (
        <rect
          x={p.setback}
          y={p.setback}
          width={p.w - p.setback * 2}
          height={p.h - p.setback * 2}
          fill="none"
          stroke="#86868B"
          strokeWidth={0.4}
          strokeDasharray="2 2"
        />
      )}
      {/* общий двор/парк */}
      {court && (
        <rect
          x={court.x}
          y={court.y}
          width={court.w}
          height={court.h}
          fill="#A9D18E"
          opacity={0.45}
          stroke="#6BA348"
          strokeWidth={0.7}
          strokeDasharray="3 2"
        />
      )}
      {/* нормативные территории школы/детсада — произвольной формы, внутри контура */}
      {bld
        .filter((b) => b.terr)
        .flatMap((b, i) =>
          b.terr!.map((pl, j) => (
            <polygon
              key={`t${i}-${j}`}
              points={pl.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ')}
              fill="#BCD7A5"
              opacity={0.6}
              stroke="#7FAF5E"
              strokeWidth={0.5}
              strokeDasharray="2 2"
            />
          )),
        )}
      {bld.map((b, i) => (
        <g key={i}>
          <rect
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            rx={1}
            fill={BLD_COLOR[b.t]}
            opacity={satImg ? 0.9 : 0.45 + 0.5 * ((b.f - 1) / Math.max(1, 40 - 1))}
            stroke="#fff"
            strokeWidth={0.6}
          />
          {/* зоны отдыха на стилобате */}
          {(b.zones ?? []).map((z0, j) => (
            <rect
              key={`z${j}`}
              x={z0.x}
              y={z0.y}
              width={z0.w}
              height={z0.h}
              fill="#7CB369"
              opacity={0.85}
              stroke="#fff"
              strokeWidth={0.4}
            />
          ))}
          {/* башни на стилобате */}
          {(b.kids ?? []).map((k, j) => (
            <rect
              key={j}
              x={k.x}
              y={k.y}
              width={k.w}
              height={k.h}
              rx={0.6}
              fill={BLD_COLOR[k.t]}
              stroke="#fff"
              strokeWidth={0.5}
            />
          ))}
          <text
            x={b.x + b.w / 2}
            y={b.y + b.h / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#fff"
            fontSize={Math.min(b.w, b.h) * (b.kids?.length ? 0.3 : 0.55)}
            fontWeight={600}
          >
            {b.t === 'podium' ? `${b.f}+${(b.kids ?? []).length}б` : b.f}
          </text>
        </g>
      ))}
    </svg>
  )
}

function TepTable({ tep, p }: { tep: Tep; p: Params }) {
  const rows: [string, string][] = [
    ['Площадь участка', `${fmtN(tep.siteArea)} м²`],
    ['Площадь застройки', `${fmtN(tep.builtArea)} м²`],
    ['Коэффициент застройки', `${fmtN(tep.kz)} %`],
    ['Количество зданий', String(tep.count)],
    ['Суммарная надземная площадь', `${fmtN(tep.gba)} м²`],
    ['Этажность (макс / средняя)', `${tep.fmax} / ${fmtN(tep.favg)}`],
    ['Норматив КЗ', `≤ ${p.kzMax}%`],
    ['Норматив этажности', `≤ ${p.fnMax} эт.`],
  ]
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-black/5 last:border-0">
            <td className="py-1.5 pr-3 text-black/55">{k}</td>
            <td className="py-1.5 text-right font-medium whitespace-nowrap">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function GenPlan({ companyId, projectId }: { companyId: string; projectId: string }) {
  const [p, setP] = useState<Params>({
    w: 220,
    h: 150,
    setback: 5,
    dist: 25,
    fmin: 9,
    fmax: 17,
    slabW: 60,
    slabH: 14,
    towerW: 26,
    kzMax: 40,
    fnMax: 25,
    yard: 'shared',
  })
  const [seed, setSeed] = useState(1)
  const [variants, setVariants] = useState<Variant[]>([])
  const [sel, setSel] = useState(0)
  const [saved, setSaved] = useState<ObjRecord[]>([])
  const [opened, setOpened] = useState<{
    label: string
    p: Params
    bld: Bld[]
    tep: Tep
    land?: LandEl[]
    landLabel?: string
    court?: { x: number; y: number; w: number; h: number }
  } | null>(null)
  const [view, setView] = useState<'2d' | '3d'>('2d')
  const [lands, setLands] = useState<LandVariant[]>([])
  const [landSel, setLandSel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const shotRef = useRef<(() => string) | null>(null)
  const [cn, setCn] = useState('')
  const [parcel, setParcel] = useState<Parcel | null>(null)
  const [parcelLoading, setParcelLoading] = useState(false)
  const [satImg, setSatImg] = useState('')
  const [satBox, setSatBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [satOn, setSatOn] = useState(false)
  const [satLoading, setSatLoading] = useState(false)
  const [step, setStep] = useState<1 | 2>(1)
  const newSpec = (): Spec => ({
    type: 'house',
    form: 'section',
    w: 50,
    h: 14,
    fmin: 9,
    fmax: 17,
    podiumF: 2,
    towers: 3,
    towerGap: 8,
    zoneMode: 'shared',
    zoneCount: 2,
    zoneSize: 12,
    qty: 1,
    capacity: 0,
  })
  const [specs, setSpecs] = useState<Spec[]>([
    { ...newSpec(), w: 60, qty: 2 },
    { ...newSpec(), form: 'podium', w: 70, h: 40, fmin: 17, fmax: 25 },
  ])
  const [specText, setSpecText] = useState('')
  const [specNote, setSpecNote] = useState('')

  /* «генерация по описанию»: русский текст → таблица Spec + параметры */
  const applySpecText = () => {
    const r = parseSpecText(specText)
    if (!r.specs.length && !Object.keys(r.params).length) {
      setSpecNote('Не удалось распознать — попробуйте формулировку вида «две башни 17-25 эт, секция 60х14»')
      return
    }
    if (r.specs.length) setSpecs(r.specs.map((s) => ({ ...newSpec(), ...s })))
    if (Object.keys(r.params).length) setP((s) => ({ ...s, ...r.params }))
    setSpecNote(
      `Распознано объектов: ${r.specs.length}` +
        (r.unparsed.length ? ` · не понято: «${r.unparsed.join('; ')}»` : ''),
    )
  }

  /* загрузка участка по кадастровому номеру (ПКК Росреестра через прокси) */
  const loadParcel = async () => {
    if (!cn.trim()) return
    setParcelLoading(true)
    setError(null)
    try {
      const res = await cloudCadastre(cn.trim())
      const feats = res.features ?? []
      /* предпочитаем объект с полигональной геометрией (участок, а не точка) */
      const feat =
        feats.find((f) => ['Polygon', 'MultiPolygon'].includes(f.geometry?.type ?? '')) ??
        feats[0]
      const geom = feat?.geometry
      let ring: number[][] = []
      if (geom?.type === 'Polygon') {
        ring = (geom.coordinates as number[][][])[0] ?? []
      } else if (geom?.type === 'MultiPolygon') {
        const polys = geom.coordinates as number[][][][]
        ring = polys.reduce(
          (best, pl) => ((pl[0]?.length ?? 0) > best.length ? pl[0] : best),
          [] as number[][],
        )
      }
      if (ring.length < 3) throw new Error('empty')
      /* координаты НСПД — EPSG:3857 (меркаторные метры) */
      const mxs = ring.map((c) => c[0])
      const mys = ring.map((c) => c[1])
      const minX = Math.min(...mxs)
      const maxX = Math.max(...mxs)
      const minY = Math.min(...mys)
      const maxY = Math.max(...mys)
      const my0 = (minY + maxY) / 2
      const mx0 = (minX + maxX) / 2
      /* широта центра из меркаторной ординаты — для приведения к реальным метрам */
      const lat0 = (2 * Math.atan(Math.exp(my0 / R_E)) - Math.PI / 2) * (180 / Math.PI)
      const cos0 = Math.cos((lat0 * Math.PI) / 180)
      const pts: Pt[] = ring.map(([mx, my]) => [
        (mx - mx0) * cos0,
        -(my - my0) * cos0,
      ])
      const lxs = pts.map((q) => q[0])
      const lys = pts.map((q) => q[1])
      const pMinX = Math.min(...lxs)
      const pMaxX = Math.max(...lxs)
      const pMinY = Math.min(...lys)
      const pMaxY = Math.max(...lys)
      const poly: Pt[] = pts.map((q) => [q[0] - pMinX, q[1] - pMinY])
      const o = (feat?.properties?.options ?? {}) as Record<string, unknown>
      const area =
        (o.land_record_area as number) ??
        (o.declared_area as number) ??
        (o.area as number) ??
        null
      const vri =
        String(o.permitted_use_established_by_document ?? '') ||
        String(o.land_record_type ?? '')
      setParcel({
        cn: String(o.cad_num ?? cn.trim()),
        area,
        type: [String(o.land_record_type ?? ''), vri, String(o.land_record_category_type ?? '')]
          .filter(Boolean)
          .join(' · '),
        address: String(o.readable_address ?? ''),
        poly,
        merc: { minX, maxX, minY, maxY },
      })
      setP((s) => ({
        ...s,
        w: Math.max(10, Math.round(pMaxX - pMinX)),
        h: Math.max(10, Math.round(pMaxY - pMinY)),
      }))
      setVariants([])
      setLands([])
      setSatImg('')
      setSatBox(null)
      setSatOn(false)
      setStep(2)
    } catch (e) {
      setError(
        e instanceof Error && e.message !== 'empty'
          ? e.message
          : 'Участок не найден — проверьте кадастровый номер',
      )
    } finally {
      setParcelLoading(false)
    }
  }

  /* спутниковая подложка: тайлы Esri World Imagery → OSM fallback */
  const loadSat = async () => {
    if (!parcel) return
    setSatLoading(true)
    try {
      const { minX, maxX, minY, maxY } = parcel.merc
      /* регион снимка — рамка участка, расширенная в ~3,4 раза */
      const gx = (maxX - minX) * 1.2
      const gy = (maxY - minY) * 1.2
      const rminX = minX - gx
      const rmaxX = maxX + gx
      const rminY = minY - gy
      const rmaxY = maxY + gy
      const span = Math.max(rmaxX - rminX, rmaxY - rminY)
      let z = 18
      const tileM = (zz: number) => (2 * Math.PI * R_E) / Math.pow(2, zz)
      while (z > 11 && span / tileM(z) > 4.6) z--
      const t0 = (2 * Math.PI * R_E) / Math.pow(2, z)
      const tx0 = Math.floor((rminX + Math.PI * R_E) / t0)
      const tx1 = Math.floor((rmaxX + Math.PI * R_E) / t0)
      const ty0 = Math.floor((Math.PI * R_E - rmaxY) / t0)
      const ty1 = Math.floor((Math.PI * R_E - rminY) / t0)
      const cols = tx1 - tx0 + 1
      const rows = ty1 - ty0 + 1
      const canvas = document.createElement('canvas')
      canvas.width = cols * 256
      canvas.height = rows * 256
      const ctx = canvas.getContext('2d')!
      const hosts = [
        (tx: number, ty: number) =>
          `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`,
        (tx: number, ty: number) => `https://tile.openstreetmap.org/${z}/${tx}/${ty}.png`,
      ]
      let tainted = false
      await Promise.all(
        Array.from({ length: cols * rows }, (_, i) => {
          const tx = tx0 + (i % cols)
          const ty = ty0 + Math.floor(i / cols)
          return new Promise<void>((resolve) => {
            const img = new Image()
            img.crossOrigin = 'anonymous'
            img.onload = () => {
              ctx.drawImage(img, (tx - tx0) * 256, (ty - ty0) * 256)
              resolve()
            }
            img.onerror = () => {
              /* fallback на OSM */
              const img2 = new Image()
              img2.crossOrigin = 'anonymous'
              img2.onload = () => {
                ctx.drawImage(img2, (tx - tx0) * 256, (ty - ty0) * 256)
                resolve()
              }
              img2.onerror = () => resolve()
              img2.src = hosts[1](tx, ty)
            }
            img.src = hosts[0](tx, ty)
          })
        }),
      )
      /* холст без обрезки — снимок покрывает регион вокруг участка */
      const cMinX = tx0 * t0 - Math.PI * R_E
      const cMaxX = (tx0 + cols) * t0 - Math.PI * R_E
      const cMaxY = Math.PI * R_E - ty0 * t0
      const cMinY = Math.PI * R_E - (ty0 + rows) * t0
      /* рамка снимка в локальных метрах участка (y=0 — северная кромка) */
      const lat0 = (2 * Math.atan(Math.exp(((minY + maxY) / 2) / R_E)) - Math.PI / 2) * (180 / Math.PI)
      const cos0 = Math.cos((lat0 * Math.PI) / 180)
      const mx0 = (minX + maxX) / 2
      const my0 = (minY + maxY) / 2
      const pMinX = Math.min(...parcel.poly.map((q) => q[0]))
      const pMinY = Math.min(...parcel.poly.map((q) => q[1]))
      setSatBox({
        x: (cMinX - mx0) * cos0 - pMinX,
        y: -(cMaxY - my0) * cos0 - pMinY,
        w: (cMaxX - cMinX) * cos0,
        h: (cMaxY - cMinY) * cos0,
      })
      const url = canvas.toDataURL('image/jpeg', 0.9)
      if (!tainted) setSatImg(url)
      setSatOn(true)
    } catch {
      setError('Не удалось загрузить спутниковый снимок')
    } finally {
      setSatLoading(false)
    }
  }

  const downloadShot = () => {
    const data = shotRef.current?.()
    if (!data) return
    const a = document.createElement('a')
    a.href = data
    a.download = 'genplan-3d.png'
    a.click()
  }

  /* выгрузка BIM-модели (IFC2X3) для смежников */
  const downloadIfc = () => {
    if (!cur) return
    const txt = genplanIfc(
      cur.bld,
      parcel?.poly,
      cur.court,
      curLand.filter((e): e is Extract<LandEl, { w: number }> => 'w' in e),
    )
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `genplan-${cur.label.replace(/\s+/g, '-').toLowerCase()}.ifc`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const loadSaved = () =>
    cloudObjList(companyId, projectId, 'genplan')
      .then((r) => setSaved(r.items))
      .catch(() => setError('Не удалось загрузить сценарии'))

  useEffect(() => {
    loadSaved()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, projectId])

  const num = (k: keyof Params, v: string) =>
    setP((s) => ({ ...s, [k]: Math.max(0, parseFloat(v.replace(',', '.')) || 0) }))

  const generate = () => {
    setOpened(null)
    setLands([])
    const siteArea = parcel ? (parcel.area ?? polyArea(parcel.poly)) : undefined
    const poly: Pt[] = parcel
      ? parcel.poly
      : [
          [0, 0],
          [p.w, 0],
          [p.w, p.h],
          [0, p.h],
        ]
    /* общий двор/парк — свободная зона в центре участка */
    const court = ((): Variant['court'] => {
      if (p.yard !== 'shared') return undefined
      const minX = Math.min(...poly.map((q) => q[0]))
      const maxX = Math.max(...poly.map((q) => q[0]))
      const minY = Math.min(...poly.map((q) => q[1]))
      const maxY = Math.max(...poly.map((q) => q[1]))
      let cw = (maxX - minX) * 0.42
      let ch = (maxY - minY) * 0.42
      for (let i = 0; i < 14; i++) {
        const c = { x: (minX + maxX - cw) / 2, y: (minY + maxY - ch) / 2, w: cw, h: ch }
        if (fitsSetback(c, 0, poly)) return c
        cw *= 0.92
        ch *= 0.92
      }
      return undefined
    })()
    let vs: Variant[]
    if (specs.length > 0) {
      /* размещение заданных пользователем зданий внутри контура */
      const requested = specs.reduce((a, s) => a + s.qty, 0)
      vs = [0, 1, 2].map((i) => {
        const bld = placeBuildings(specs, poly, p.dist, p.setback, seed * 7919 + i * 131, court)
        const tep = calcTep(p, bld, siteArea)
        /* вариант, не разместивший все объекты, помечается нарушением параметров */
        if (bld.length < requested)
          tep.viol.push(`Размещено ${bld.length} из ${requested} объектов — уменьшите количество или габариты`)
        return { label: `Вариант ${i + 1}`, bld, tep, court }
      })
    } else {
      /* автоподбор по стратегиям застройки */
      vs = STRATEGIES.map((s) => {
        const rng = mulberry32(seed * 7919 + s.label.length * 131)
        let bld = s.gen(p, rng)
        if (parcel) bld = clipToPoly(bld, parcel.poly, p.setback)
        return { label: s.label, bld, tep: calcTep(p, bld, siteArea) }
      })
    }
    setVariants(vs)
    setSel(0)
  }

  const genLand = () => {
    const v = variants[sel]
    if (!v) return
    /* рамки территорий школ/садов считаются занятыми — благоустройство их не перекрывает */
    const occ = v.bld.flatMap((b) => [
      b,
      ...(b.terr ?? []).map((pl) => {
        const x0 = Math.min(...pl.map((q) => q[0]))
        const y0 = Math.min(...pl.map((q) => q[1]))
        const x2 = Math.max(...pl.map((q) => q[0]))
        const y2 = Math.max(...pl.map((q) => q[1]))
        return { x: x0, y: y0, w: x2 - x0, h: y2 - y0, f: 1, t: b.t } as Bld
      }),
    ])
    const lv = LAND_STRATEGIES.map((s) => {
      const rng = mulberry32(seed * 31337 + s.label.length * 97 + sel * 7)
      const els = s.gen(p, occ, rng)
      return { label: s.label, els, stats: landStats(p, els) }
    })
    setLands(lv)
    setLandSel(0)
    setView('3d')
  }

  const saveVariant = async (v: Variant) => {
    setBusy(true)
    setError(null)
    try {
      const lv = lands[landSel]
      await cloudObjSave(companyId, projectId, 'genplan', {
        name: `Сценарий — ${v.label}`,
        journal: v.label,
        date: new Date().toISOString().slice(0, 10),
        doc_section: `${v.bld.length} зд.`,
        qty: fmtN(v.tep.kz),
        unit: '%',
        text: JSON.stringify({
          p,
          bld: v.bld,
          label: v.label,
          land: lv?.els ?? [],
          landLabel: lv?.label ?? '',
          parcel,
          court: v.court,
        }),
        note:
          `Sзаст ${fmtN(v.tep.builtArea)} м² · НП ${fmtN(v.tep.gba)} м² · эт. до ${v.tep.fmax}` +
          (lv ? ` · благоустр.: ${lv.label}` : ''),
        supplier: '',
        state: '',
      })
      await loadSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить')
    } finally {
      setBusy(false)
    }
  }

  const openSaved = (r: ObjRecord) => {
    try {
      const data = JSON.parse(r.text) as {
        p: Params
        bld: Bld[]
        label: string
        land?: LandEl[]
        landLabel?: string
        parcel?: Parcel
        court?: { x: number; y: number; w: number; h: number }
      }
      const siteArea = data.parcel ? (data.parcel.area ?? polyArea(data.parcel.poly)) : undefined
      /* совместимость: территории в старом формате (один полигон) оборачиваем в массив */
      const bld = data.bld.map((b) => {
        const t = b.terr as unknown
        if (Array.isArray(t) && t.length && typeof t[0]?.[0] === 'number')
          return { ...b, terr: [t as unknown as Pt[]] }
        return b
      })
      setOpened({
        label: r.name,
        p: data.p,
        bld,
        tep: calcTep(data.p, data.bld, siteArea),
        land: data.land,
        landLabel: data.landLabel,
        court: data.court,
      })
      setParcel(data.parcel ?? null)
      setCn(data.parcel?.cn ?? '')
      setLands(
        data.land?.length
          ? [{ label: data.landLabel ?? 'Сохранённое', els: data.land, stats: landStats(data.p, data.land) }]
          : [],
      )
      setLandSel(0)
      if (data.land?.length) setView('3d')
      setStep(2)
    } catch {
      setError('Не удалось прочитать сценарий')
    }
  }

  const delSaved = async (r: ObjRecord) => {
    if (!window.confirm(`Удалить «${r.name}»?`)) return
    try {
      await cloudObjDelete(r.id)
      setSaved((l) => l.filter((x) => x.id !== r.id))
    } catch {
      setError('Не удалось удалить')
    }
  }

  const cur =
    opened ??
    (variants[sel]
      ? { label: variants[sel].label, p, bld: variants[sel].bld, tep: variants[sel].tep, court: variants[sel].court }
      : null)
  const curLand = opened ? (opened.land ?? []) : (lands[landSel]?.els ?? [])

  const fields: { k: keyof Params; label: string }[] = [
    { k: 'w', label: 'Ширина участка, м' },
    { k: 'h', label: 'Длина участка, м' },
    { k: 'setback', label: 'Отступ от границ, м' },
    { k: 'dist', label: 'Разрыв между зданиями, м' },
    { k: 'fmin', label: 'Этажность от' },
    { k: 'fmax', label: 'Этажность до' },
    { k: 'slabW', label: 'Секция: длина, м' },
    { k: 'slabH', label: 'Секция: ширина, м' },
    { k: 'towerW', label: 'Башня: сторона, м' },
    { k: 'kzMax', label: 'Норматив КЗ, %' },
    { k: 'fnMax', label: 'Норматив этажности' },
  ]

  return (
    <div className="space-y-5">
      {/* Шаг 1 — участок по кадастровому номеру */}
      <div className="rounded-2xl border border-black/5 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0071E3] text-xs font-bold text-white">
            1
          </span>
          <span className="text-sm font-semibold">Участок по кадастровому номеру</span>
        </div>
        {step === 1 && !parcel ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={cn}
              onChange={(e) => setCn(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadParcel()}
              placeholder="Кадастровый номер: 77:01:0001001:9"
              className={`${inputCls} w-72`}
            />
            <button
              type="button"
              onClick={loadParcel}
              disabled={parcelLoading || !cn.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white hover:bg-[#0066CC] disabled:opacity-50"
            >
              <MapPin className="h-4 w-4" />
              {parcelLoading ? 'Загрузка…' : 'Загрузить участок'}
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="text-sm text-black/50 underline-offset-2 hover:underline"
            >
              Пропустить — прямоугольный участок
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-[#0071E3]/5 px-3 py-2 text-xs text-[#0071E3]">
            {parcel ? (
              <>
                <span className="font-semibold">{parcel.cn}</span>
                {parcel.area != null && <span>Площадь: {fmtN(parcel.area)} м²</span>}
                {parcel.type && <span>{parcel.type}</span>}
                {parcel.address && <span className="text-black/50">{parcel.address}</span>}
                <span className="text-emerald-600">контур: {parcel.poly.length} точек</span>
              </>
            ) : (
              <span className="text-black/60">
                Прямоугольный участок {p.w}×{p.h} м (без кадастра)
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setParcel(null)
                setSatImg('')
                setSatBox(null)
                setSatOn(false)
                setVariants([])
                setStep(1)
              }}
              className="ml-auto text-black/40 hover:text-red-600"
            >
              изменить
            </button>
          </div>
        )}
      </div>

      {/* Шаг 2 — параметры зданий для генерации */}
      {step === 2 && (
        <div className="rounded-2xl border border-black/5 bg-white p-4">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0071E3] text-xs font-bold text-white">
              2
            </span>
            <span className="text-sm font-semibold">Параметры зданий и генерации</span>
            <span className="flex-1" />
            {parcel && (
              <button
                type="button"
                onClick={() => (satImg ? setSatOn((v) => !v) : loadSat())}
                disabled={satLoading}
                title="Спутниковая подложка (Esri World Imagery)"
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm ${
                  satOn
                    ? 'bg-[#0071E3] text-white'
                    : 'border border-black/10 text-black/70 hover:bg-black/5'
                } disabled:opacity-50`}
              >
                <Satellite className="h-4 w-4" />
                {satLoading ? 'Тайлы…' : 'Спутник'}
              </button>
            )}
          </div>

          {/* генерация по текстовому описанию */}
          <div className="mb-3 rounded-xl border border-dashed border-[#0071E3]/30 bg-[#0071E3]/[0.03] p-3">
            <div className="mb-1.5 text-xs font-semibold text-black/60">
              Генерация по описанию — опишите застройку текстом
            </div>
            <textarea
              rows={2}
              value={specText}
              onChange={(e) => setSpecText(e.target.value)}
              placeholder="Например: две башни 17-25 эт, секция 60х14 этажей 9-12, школа на 550, детсад на 200, общий двор, отступ 6"
              className={inputCls + ' resize-y text-[13px]'}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={applySpecText}
                disabled={!specText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0066CC] disabled:opacity-40"
              >
                Разобрать в параметры
              </button>
              {specNote && <span className="text-[11px] text-black/50">{specNote}</span>}
            </div>
          </div>

          {/* тип двора */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-black/60">Двор / парк:</span>
            {(
              [
                ['shared', 'Общий двор — здания вокруг'],
                ['split', 'Раздельный — независимое размещение'],
              ] as const
            ).map(([v, lb]) => (
              <button
                key={v}
                type="button"
                onClick={() => setP((s) => ({ ...s, yard: v }))}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  p.yard === v
                    ? 'bg-[#0071E3] text-white'
                    : 'bg-black/5 text-black/60 hover:bg-black/10'
                }`}
              >
                {lb}
              </button>
            ))}
          </div>

          {/* объекты для размещения */}
          <div className="mb-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-black/60">
                Объекты для размещения (пустой список — автоподбор по стратегиям)
              </span>
              <button
                type="button"
                onClick={() => setSpecs((s) => [...s, newSpec()])}
                className="inline-flex items-center gap-1 rounded-lg bg-black/5 px-2 py-1 text-xs font-medium text-black/60 hover:bg-black/10"
              >
                <Plus className="h-3 w-3" /> Объект
              </button>
            </div>
            <div className="space-y-2">
              {specs.map((s, i) => {
                const set = (k: keyof Spec, v: number | string) =>
                  setSpecs((l) => l.map((x, j) => (j === i ? ({ ...x, [k]: v } as Spec) : x)))
                const num = (
                  k: 'w' | 'h' | 'fmin' | 'fmax' | 'podiumF' | 'towers' | 'towerGap' | 'zoneCount' | 'zoneSize' | 'qty' | 'capacity',
                  lb: string,
                ) => (
                  <label key={k} className="block">
                    <span className="mb-0.5 block text-[11px] text-black/45">{lb}</span>
                    <input
                      type="number"
                      min={0}
                      className={inputCls}
                      value={s[k]}
                      onChange={(e) => set(k, parseFloat(e.target.value) || 0)}
                    />
                  </label>
                )
                const inst = s.type === 'school' || s.type === 'kinder'
                return (
                  <div key={i} className="rounded-xl border border-black/10 p-2">
                    <div className="flex flex-wrap items-end gap-1.5">
                      <label className="block">
                        <span className="mb-0.5 block text-[11px] text-black/45">Объект</span>
                        <select
                          className={inputCls}
                          value={s.type}
                          onChange={(e) => {
                            const t = e.target.value as Spec['type']
                            setSpecs((l) =>
                              l.map((x, j) =>
                                j === i
                                  ? { ...x, type: t, fmin: t === 'school' || t === 'kinder' ? 2 : x.fmin }
                                  : x,
                              ),
                            )
                          }}
                        >
                          <option value="house">Жилой дом</option>
                          <option value="office">Офисное здание</option>
                          <option value="school">Школа</option>
                          <option value="kinder">Детский сад</option>
                        </select>
                      </label>
                      {!inst && (
                        <label className="block">
                          <span className="mb-0.5 block text-[11px] text-black/45">Форма</span>
                          <select
                            className={inputCls}
                            value={s.form}
                            onChange={(e) => set('form', e.target.value)}
                          >
                            <option value="section">Секция</option>
                            <option value="tower">Одиночная башня</option>
                            <option value="podium">Башни на едином уровне</option>
                          </select>
                        </label>
                      )}
                      {!inst && s.form !== 'podium' && num('w', 'Длина, м')}
                      {!inst && s.form !== 'podium' && num('h', 'Ширина, м')}
                      {!inst && s.form === 'podium' && num('w', 'Стилобат: длина, м')}
                      {!inst && s.form === 'podium' && num('h', 'Стилобат: ширина, м')}
                      {!inst && s.form === 'podium' && num('towers', 'Башен')}
                      {!inst && s.form === 'podium' && num('towerGap', 'Между башнями, м')}
                      {!inst && s.form === 'podium' && num('podiumF', 'Эт. нижнего уровня')}
                      {!inst && s.form === 'podium' && (
                        <label className="block">
                          <span className="mb-0.5 block text-[11px] text-black/45">Зона отдыха</span>
                          <select
                            className={inputCls}
                            value={s.zoneMode}
                            onChange={(e) => set('zoneMode', e.target.value)}
                          >
                            <option value="none">Нет</option>
                            <option value="shared">Общая зона</option>
                            <option value="single">Одиночные зоны</option>
                          </select>
                        </label>
                      )}
                      {!inst && s.form === 'podium' && s.zoneMode === 'single' && num('zoneCount', 'Зон')}
                      {!inst && s.form === 'podium' && s.zoneMode === 'single' && num('zoneSize', 'Размер зоны, м')}
                      {!inst && num('fmin', s.form === 'podium' ? 'Эт. башен от' : 'Эт. от')}
                      {!inst && num('fmax', s.form === 'podium' ? 'Эт. башен до' : 'Эт. до')}
                      {inst && num('capacity', 'Вместимость, детей')}
                      {inst && num('fmin', 'Этажей')}
                      {num('qty', 'Кол-во')}
                      <button
                        type="button"
                        onClick={() => setSpecs((l) => l.filter((_, j) => j !== i))}
                        className="mb-0.5 ml-auto rounded-lg p-2 text-black/35 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {inst && (
                      <div className="mt-1.5 text-[11px] text-black/45">
                        Габариты и прилегающая территория — по нормативам от вместимости
                        (школа ~11 м² НП/уч. + 20 м² терр.; детсад ~12 м² НП + 35 м² терр.)
                      </div>
                    )}
                    {s.form === 'podium' && !inst && (
                      <div className="mt-1.5 text-[11px] text-black/45">
                        Форма и площадь нижнего уровня варьируются по вариантам — башни размещаются
                        сеткой на стилобате
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {fields.map((f) => (
              <label key={f.k} className="block">
                <span className="mb-1 block text-xs text-black/55">{f.label}</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  className={inputCls}
                  value={p[f.k]}
                  onChange={(e) => num(f.k, e.target.value)}
                />
              </label>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={generate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white hover:bg-[#0066CC]"
            >
              <Plus className="h-4 w-4" /> Сгенерировать варианты
            </button>
            <button
              type="button"
              onClick={() => {
                setSeed((s) => s + 1)
                if (variants.length) generate()
              }}
              title="Новое зерно генерации"
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 px-3 py-2 text-sm text-black/70 hover:bg-black/5"
            >
              <RefreshCw className="h-4 w-4" /> Ещё вариант
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{error}</div>
      )}

      {/* варианты */}
      {variants.length > 0 && !opened && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {variants.map((v, i) => (
            <button
              key={v.label}
              type="button"
              onClick={() => setSel(i)}
              className={`rounded-2xl border p-3 text-left transition-colors ${
                sel === i ? 'border-[#0071E3] ring-2 ring-[#0071E3]/20' : 'border-black/10 hover:border-black/20'
              }`}
            >
              <PlanSvg
                p={p}
                bld={v.bld}
                height={150}
                poly={parcel?.poly}
                satImg={satOn ? satImg : undefined}
                satBox={satBox}
                court={v.court}
              />
              <div className="mt-2 flex items-center justify-between">
                <div className="text-sm font-semibold">{v.label}</div>
                {v.tep.viol.length > 0 && (
                  <span title={v.tep.viol.join('\n')}>
                    <TriangleAlert className="h-4 w-4 text-amber-500" />
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs text-black/55">
                {v.tep.count}
                {specs.length > 0 &&
                  `/${specs.reduce((a, s) => a + Math.max(0, Math.round(s.qty)), 0)}`}{' '}
                зд. · КЗ {fmtN(v.tep.kz)}% · НП {fmtN(v.tep.gba)} м²
              </div>
            </button>
          ))}
        </div>
      )}

      {/* благоустройство */}
      {variants.length > 0 && !opened && (
        <div className="rounded-2xl border border-black/5 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Trees className="h-4 w-4 text-emerald-600" /> Варианты благоустройства
            </div>
            <button
              type="button"
              onClick={genLand}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" /> Сгенерировать благоустройство
            </button>
          </div>
          {lands.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {lands.map((l, i) => (
                <button
                  key={l.label}
                  type="button"
                  onClick={() => {
                    setLandSel(i)
                    setView('3d')
                  }}
                  className={`rounded-xl border p-2.5 text-left transition-colors ${
                    landSel === i
                      ? 'border-emerald-600 ring-2 ring-emerald-600/20'
                      : 'border-black/10 hover:border-black/20'
                  }`}
                >
                  <div className="text-xs font-semibold">{l.label}</div>
                  <div className="mt-1 text-[11px] text-black/55">
                    {l.stats.trees} дер. · озел. {fmtN(l.stats.greenPct)}%
                    {l.stats.lots > 0 && ` · площадок ${l.stats.lots}`}
                    {l.stats.parking > 0 && ` · м/м ${l.stats.parking}`}
                  </div>
                </button>
              ))}
            </div>
          )}
          {lands.length > 0 && (
            <div className="mt-2 text-[11px] text-black/45">
              Выбранный вариант отображается в 3D-виде и сохраняется вместе со сценарием застройки
            </div>
          )}
        </div>
      )}

      {/* выбранный вариант */}
      {cur && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <div className="rounded-2xl border border-black/5 bg-white p-3 lg:col-span-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">{cur.label}</div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setView('2d')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                    view === '2d' ? 'bg-[#0071E3] text-white' : 'bg-black/5 text-black/60'
                  }`}
                >
                  План 2D
                </button>
                <button
                  type="button"
                  onClick={() => setView('3d')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                    view === '3d' ? 'bg-[#0071E3] text-white' : 'bg-black/5 text-black/60'
                  }`}
                >
                  <Box className="h-3 w-3" /> 3D
                </button>
                {view === '3d' && (
                  <button
                    type="button"
                    onClick={downloadShot}
                    title="Скачать рендер PNG"
                    className="inline-flex items-center gap-1 rounded-lg bg-black/5 px-2.5 py-1 text-xs font-medium text-black/60 hover:bg-black/10"
                  >
                    <Camera className="h-3 w-3" /> Рендер
                  </button>
                )}
                <button
                  type="button"
                  onClick={downloadIfc}
                  title="Выгрузить BIM-модель IFC2X3 для смежников"
                  className="inline-flex items-center gap-1 rounded-lg bg-black/5 px-2.5 py-1 text-xs font-medium text-black/60 hover:bg-black/10"
                >
                  <Building2 className="h-3 w-3" /> IFC
                </button>
                {opened && (
                  <button
                    type="button"
                    onClick={() => setOpened(null)}
                    className="ml-1 text-xs text-[#0071E3] hover:underline"
                  >
                    ← к вариантам
                  </button>
                )}
              </div>
            </div>
            {view === '2d' ? (
              <PlanSvg
                p={cur.p}
                bld={cur.bld}
                height={380}
                poly={parcel?.poly}
                satImg={satOn ? satImg : undefined}
                satBox={satBox}
                court={cur.court}
              />
            ) : (
              <Site3D
                p={cur.p}
                bld={cur.bld}
                land={curLand}
                height={420}
                shotRef={shotRef}
                poly={parcel?.poly}
                satImg={satOn ? satImg : undefined}
                satBox={satBox}
              />
            )}
            <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-black/50">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#0071E3]" /> секция
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#5E5CE6]" /> башня
              </span>
              <span>число — этажность</span>
            </div>
          </div>
          <div className="rounded-2xl border border-black/5 bg-white p-4 lg:col-span-2">
            <div className="mb-2 text-sm font-semibold">Технико-экономические показатели</div>
            <TepTable tep={cur.tep} p={cur.p} />
            {cur.tep.viol.length > 0 && (
              <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                  <TriangleAlert className="h-3.5 w-3.5" /> Нарушения нормативов
                </div>
                {cur.tep.viol.map((v, i) => (
                  <div key={i} className="text-xs text-amber-700">
                    {v}
                  </div>
                ))}
              </div>
            )}
            {!opened && (
              <button
                type="button"
                disabled={busy}
                onClick={() => saveVariant(variants[sel])}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white hover:bg-[#0066CC] disabled:opacity-50"
              >
                <Save className="h-4 w-4" /> Сохранить в реестр
              </button>
            )}
          </div>
        </div>
      )}

      {/* сохранённые сценарии */}
      <div className="rounded-2xl border border-black/5 bg-white p-4">
        <div className="mb-3 text-sm font-semibold">Сохранённые сценарии генплана</div>
        {saved.length === 0 ? (
          <div className="flex items-center gap-2 py-3 text-sm text-black/40">
            <FileText className="h-4 w-4" /> Пусто — сгенерируйте варианты и сохраните выбранный сценарий
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-black/10 text-left text-xs text-black/45">
                  <th className="py-2 pr-3 font-medium">Сценарий</th>
                  <th className="py-2 pr-3 font-medium">Тип застройки</th>
                  <th className="py-2 pr-3 font-medium">Зданий</th>
                  <th className="py-2 pr-3 font-medium">КЗ</th>
                  <th className="py-2 pr-3 font-medium">Дата</th>
                  <th className="py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {saved.map((r) => (
                  <tr key={r.id} className="border-b border-black/5 last:border-0">
                    <td className="py-2 pr-3">
                      <button
                        type="button"
                        onClick={() => openSaved(r)}
                        className="font-medium text-[#0071E3] hover:underline"
                      >
                        {r.name}
                      </button>
                      {r.note && <div className="text-xs text-black/45">{r.note}</div>}
                    </td>
                    <td className="py-2 pr-3 text-black/70">{r.journal}</td>
                    <td className="py-2 pr-3 text-black/70">{r.doc_section}</td>
                    <td className="py-2 pr-3 text-black/70">
                      {r.qty}
                      {r.unit}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap text-black/70">{fmtDate(r.date)}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => delSaved(r)}
                        className="rounded-lg p-1.5 text-black/40 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
