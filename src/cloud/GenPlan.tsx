import { useEffect, useState } from 'react'
import { FileText, Plus, RefreshCw, Save, Trash2, TriangleAlert } from 'lucide-react'
import { cloudObjDelete, cloudObjList, cloudObjSave, type ObjRecord } from './api'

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
  const [opened, setOpened] = useState<{ label: string; p: Params; bld: Bld[]; tep: Tep } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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
    const vs = STRATEGIES.map((s) => {
      const rng = mulberry32(seed * 7919 + s.label.length * 131)
      const bld = s.gen(p, rng)
      return { label: s.label, bld, tep: calcTep(p, bld) }
    })
    setVariants(vs)
    setSel(0)
  }

  const saveVariant = async (v: Variant) => {
    setBusy(true)
    setError(null)
    try {
      await cloudObjSave(companyId, projectId, 'genplan', {
        name: `Сценарий — ${v.label}`,
        journal: v.label,
        date: new Date().toISOString().slice(0, 10),
        doc_section: `${v.bld.length} зд.`,
        qty: fmtN(v.tep.kz),
        unit: '%',
        text: JSON.stringify({ p, bld: v.bld, label: v.label }),
        note: `Sзаст ${fmtN(v.tep.builtArea)} м² · НП ${fmtN(v.tep.gba)} м² · эт. до ${v.tep.fmax}`,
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
      const data = JSON.parse(r.text) as { p: Params; bld: Bld[]; label: string }
      setOpened({ label: r.name, p: data.p, bld: data.bld, tep: calcTep(data.p, data.bld) })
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

  const cur = opened ?? (variants[sel] ? { label: variants[sel].label, p, bld: variants[sel].bld, tep: variants[sel].tep } : null)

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

      {/* выбранный вариант */}
      {cur && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <div className="rounded-2xl border border-black/5 bg-white p-3 lg:col-span-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-sm font-semibold">{cur.label}</div>
              {opened && (
                <button
                  type="button"
                  onClick={() => setOpened(null)}
                  className="text-xs text-[#0071E3] hover:underline"
                >
                  ← к вариантам
                </button>
              )}
            </div>
            <PlanSvg p={cur.p} bld={cur.bld} height={380} />
            <div className="mt-2 flex gap-4 text-[11px] text-black/50">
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
