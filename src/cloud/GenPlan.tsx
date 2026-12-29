import { useEffect, useRef, useState } from 'react'
import {
  Box,
  Camera,
  Download,
  FileText,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Trees,
  TriangleAlert,
} from 'lucide-react'
import { cloudObjDelete, cloudObjList, cloudObjSave, type ObjRecord } from './api'
import { Site3D, type LandEl } from './Site3D'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const fmtN = (n: number) =>
  n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
const fmtDate = (iso: string) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU') : '—'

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

type Params = {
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
}

type Bld = { x: number; y: number; w: number; h: number; f: number; t: 'slab' | 'tower' }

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

type Variant = { label: string; bld: Bld[]; tep: Tep }

const inner = (p: Params) => ({
  x: p.setback,
  y: p.setback,
  w: p.w - p.setback * 2,
  h: p.h - p.setback * 2,
})

const calcTep = (p: Params, bld: Bld[]): Tep => {
  const siteArea = p.w * p.h
  const builtArea = bld.reduce((s, b) => s + b.w * b.h, 0)
  const gba = bld.reduce((s, b) => s + b.w * b.h * b.f, 0)
  const fmax = bld.reduce((m, b) => Math.max(m, b.f), 0)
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

function PlanSvg({ p, bld, height }: { p: Params; bld: Bld[]; height: number }) {
  return (
    <svg
      viewBox={`0 0 ${p.w} ${p.h}`}
      style={{ width: '100%', height }}
      className="rounded-lg bg-[#F5F7FA]"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x={0.5} y={0.5} width={p.w - 1} height={p.h - 1} fill="none" stroke="#1D1D1F" strokeWidth={0.8} />
      {p.setback > 0 && (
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
      {bld.map((b, i) => (
        <g key={i}>
          <rect
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            rx={1}
            fill={b.t === 'tower' ? '#5E5CE6' : '#0071E3'}
            opacity={0.45 + 0.5 * ((b.f - 1) / Math.max(1, 40 - 1))}
            stroke="#fff"
            strokeWidth={0.6}
          />
          <text
            x={b.x + b.w / 2}
            y={b.y + b.h / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#fff"
            fontSize={Math.min(b.w, b.h) * 0.55}
            fontWeight={600}
          >
            {b.f}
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
  } | null>(null)
  const [view, setView] = useState<'2d' | '3d'>('2d')
  const [lands, setLands] = useState<LandVariant[]>([])
  const [landSel, setLandSel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const shotRef = useRef<(() => string) | null>(null)
  const [aiUrl, setAiUrl] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState(false)

  /* AI-рендер через бесплатный image-gen API pollinations.ai (FLUX, без ключа) */
  const aiRender = () => {
    const v = opened ? null : variants[sel]
    const label = v?.label ?? opened?.label ?? ''
    const bld = cur?.bld ?? []
    const fmax = cur?.tep.fmax ?? 0
    const layoutDesc: Record<string, string> = {
      'Периметральная': 'perimeter courtyard development of rectangular slab buildings',
      'Рядовая': 'parallel rows of rectangular residential slab buildings',
      'Смешанная': 'perimeter blocks with modern point towers inside the courtyard',
    }
    const landDesc: Record<string, string> = {
      'Зелёный квартал': 'green inner courtyard with lawns, a pond and dense trees',
      'Семейный': 'children playground, sports ground and walkways between buildings',
      'Утилитарный': 'parking lots and drive lanes along the edges, sparse trees',
    }
    const prompt = [
      'aerial photorealistic architectural visualization, professional 3d render',
      `residential complex of ${bld.length} modern apartment buildings up to ${fmax} floors`,
      layoutDesc[label] ?? '',
      landDesc[lands[landSel]?.label ?? ''] ?? '',
      'golden hour sunlight, soft shadows, detailed facades with windows, high detail, octane render',
    ]
      .filter(Boolean)
      .join(', ')
    const s = Math.floor(Math.random() * 1e6)
    setAiError(false)
    setAiLoading(true)
    setAiUrl(
      `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
        `?width=1280&height=720&model=flux&nologo=true&seed=${s}`,
    )
  }

  const downloadShot = () => {
    const data = shotRef.current?.()
    if (!data) return
    const a = document.createElement('a')
    a.href = data
    a.download = 'genplan-3d.png'
    a.click()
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
    const vs = STRATEGIES.map((s) => {
      const rng = mulberry32(seed * 7919 + s.label.length * 131)
      const bld = s.gen(p, rng)
      return { label: s.label, bld, tep: calcTep(p, bld) }
    })
    setVariants(vs)
    setSel(0)
  }

  const genLand = () => {
    const v = variants[sel]
    if (!v) return
    const lv = LAND_STRATEGIES.map((s) => {
      const rng = mulberry32(seed * 31337 + s.label.length * 97 + sel * 7)
      const els = s.gen(p, v.bld, rng)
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
      }
      setOpened({
        label: r.name,
        p: data.p,
        bld: data.bld,
        tep: calcTep(data.p, data.bld),
        land: data.land,
        landLabel: data.landLabel,
      })
      setLands(
        data.land?.length
          ? [{ label: data.landLabel ?? 'Сохранённое', els: data.land, stats: landStats(data.p, data.land) }]
          : [],
      )
      setLandSel(0)
      if (data.land?.length) setView('3d')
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
      ? { label: variants[sel].label, p, bld: variants[sel].bld, tep: variants[sel].tep }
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
      {/* параметры генерации */}
      <div className="rounded-2xl border border-black/5 bg-white p-4">
        <div className="mb-3 text-sm font-semibold">Параметры участка и генерации</div>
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
              <PlanSvg p={p} bld={v.bld} height={150} />
              <div className="mt-2 flex items-center justify-between">
                <div className="text-sm font-semibold">{v.label}</div>
                {v.tep.viol.length > 0 && (
                  <span title={v.tep.viol.join('\n')}>
                    <TriangleAlert className="h-4 w-4 text-amber-500" />
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs text-black/55">
                {v.tep.count} зд. · КЗ {fmtN(v.tep.kz)}% · НП {fmtN(v.tep.gba)} м²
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
                  onClick={aiRender}
                  disabled={aiLoading}
                  title="Нейросетевая визуализация (pollinations.ai, FLUX)"
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600/90 px-2.5 py-1 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" /> AI-рендер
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
              <PlanSvg p={cur.p} bld={cur.bld} height={380} />
            ) : (
              <Site3D p={cur.p} bld={cur.bld} land={curLand} height={420} shotRef={shotRef} />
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

      {/* AI-визуализация */}
      {aiUrl && (
        <div className="rounded-2xl border border-black/5 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-violet-600" /> AI-визуализация сценария
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={aiRender}
                disabled={aiLoading}
                className="inline-flex items-center gap-1 rounded-lg bg-black/5 px-2.5 py-1 text-xs font-medium text-black/60 hover:bg-black/10 disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3" /> Ещё вариант
              </button>
              <a
                href={aiUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0071E3] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0066CC]"
              >
                <Download className="h-3 w-3" /> Скачать
              </a>
            </div>
          </div>
          {aiLoading && (
            <div className="rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-700">
              Генерация изображения нейросетью — обычно 10–30 секунд…
            </div>
          )}
          {aiError && (
            <div className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">
              Не удалось получить изображение — сервис может быть перегружен, попробуйте ещё раз
            </div>
          )}
          <img
            src={aiUrl}
            alt="AI-рендер сценария застройки"
            onLoad={() => setAiLoading(false)}
            onError={() => {
              setAiLoading(false)
              setAiError(true)
            }}
            className={`w-full rounded-xl border border-black/10 ${aiLoading ? 'hidden' : ''}`}
          />
          <div className="mt-2 text-[11px] text-black/40">
            Нейросетевая визуализация по параметрам сценария — pollinations.ai (FLUX). Ракурс и
            детали интерпретируются ИИ и могут отличаться от точной геометрии плана.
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
