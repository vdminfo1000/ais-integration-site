import { useRef, useState } from 'react'
import { Boxes, Play, Save, X } from 'lucide-react'
import { cloudObjSave } from './api'

/* ------------------------------------------------------------------ */
/* Проверка коллизий IFC-моделей: web-ifc + three-mesh-bvh              */
/* Геометрия элементов обеих моделей приводится в мировые координаты,   */
/* бродфейз — по AABB (sweep по X), точный тест — MeshBVH               */
/* intersectsGeometry (пересечение треугольников).                      */
/* ------------------------------------------------------------------ */

interface ElGeom {
  expressID: number
  geom: {
    boundsTree: unknown
    boundingBox: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }
  }
  bmin: number
}

interface Clash {
  a: number
  b: number
  aName: string
  bName: string
  x: number
  y: number
  z: number
  vol: number
}

async function loadIfcModel(
  file: File,
  api: import('web-ifc').IfcAPI,
): Promise<{ id: number; elements: ElGeom[] }> {
  const { BufferAttribute, BufferGeometry, Matrix4 } = await import('three')
  const { MeshBVH } = await import('three-mesh-bvh')

  const data = new Uint8Array(await file.arrayBuffer())
  const mid = api.OpenModel(data)
  const coord = new Matrix4().fromArray(api.GetCoordinationMatrix(mid))
  const elements: ElGeom[] = []

  api.StreamAllMeshes(mid, (flatMesh) => {
    const pos: number[] = []
    const idx: number[] = []
    const n = flatMesh.geometries.size()
    for (let i = 0; i < n; i++) {
      const placed = flatMesh.geometries.get(i)
      const g = api.GetGeometry(mid, placed.geometryExpressID)
      const verts = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize())
      const indices = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize())
      const m = new Matrix4().fromArray(placed.flatTransformation).premultiply(coord)
      const base = pos.length / 3
      for (let v = 0; v + 2 < verts.length; v += 3) {
        const vx = verts[v]
        const vy = verts[v + 1]
        const vz = verts[v + 2]
        /* world = coord * flat * v (column-major) */
        const e = m.elements
        pos.push(
          e[0] * vx + e[4] * vy + e[8] * vz + e[12],
          e[1] * vx + e[5] * vy + e[9] * vz + e[13],
          e[2] * vx + e[6] * vy + e[10] * vz + e[14],
        )
      }
      for (let t = 0; t < indices.length; t++) idx.push(base + indices[t])
    }
    if (pos.length === 0) return
    const geom = new BufferGeometry()
    geom.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    geom.setIndex(idx)
    geom.computeBoundingBox()
    const bb = geom.boundingBox!
    ;(geom as unknown as { boundsTree: MeshBVH }).boundsTree = new MeshBVH(geom)
    elements.push({
      expressID: flatMesh.expressID,
      geom: geom as unknown as ElGeom['geom'],
      bmin: bb.min.x,
    })
  })
  return { id: mid, elements }
}

function elemName(api: import('web-ifc').IfcAPI, mid: number, expressID: number): string {
  try {
    const line = api.GetLine(mid, expressID, true) as Record<string, unknown>
    const name = line?.Name
    const v =
      name && typeof name === 'object' ? (name as { value?: string }).value : undefined
    if (v) return String(v)
    const tag = line?.ObjectType
    const tv = tag && typeof tag === 'object' ? (tag as { value?: string }).value : undefined
    return tv ? `${tv} #${expressID}` : `Элемент #${expressID}`
  } catch {
    return `Элемент #${expressID}`
  }
}

async function detectClashes(
  fileA: File,
  fileB: File,
  onProgress: (s: string) => void,
): Promise<Clash[]> {
  const { IfcAPI } = await import('web-ifc')
  const api = new IfcAPI()
  api.SetWasmPath('/')
  await api.Init()
  try {
    onProgress('Загрузка модели A…')
    const ma = await loadIfcModel(fileA, api)
    onProgress(`Модель A: ${ma.elements.length} элементов · загрузка модели B…`)
    const mb = await loadIfcModel(fileB, api)
    onProgress(`Модели загружены: ${ma.elements.length} × ${mb.elements.length} — проверка коллизий…`)

    const arrA = [...ma.elements].sort((x, y) => x.bmin - y.bmin)
    const arrB = [...mb.elements].sort((x, y) => x.bmin - y.bmin)
    const clashes: Clash[] = []
    const nameCache = new Map<number, string>()
    const nameOf = (mid: number, id: number) => {
      const key = mid * 100000000 + id
      let v = nameCache.get(key)
      if (!v) {
        v = elemName(api, mid, id)
        nameCache.set(key, v)
      }
      return v
    }

    const { Box3, Vector3 } = await import('three')
    const boxA = new Box3()
    const boxB = new Box3()
    const inter = new Box3()
    const center = new Vector3()
    const size = new Vector3()
    let checked = 0
    let bi = 0
    for (const ea of arrA) {
      const bbA = ea.geom.boundingBox
      while (bi < arrB.length && arrB[bi].geom.boundingBox.max.x < bbA.min.x) bi++
      for (let j = bi; j < arrB.length; j++) {
        const eb = arrB[j]
        const bbB = eb.geom.boundingBox
        if (bbB.min.x > bbA.max.x) break
        if (bbB.min.y > bbA.max.y || bbB.max.y < bbA.min.y) continue
        if (bbB.min.z > bbA.max.z || bbB.max.z < bbA.min.z) continue
        checked++
        if (checked % 400 === 0) {
          onProgress(`Проверено пар: ${checked} · найдено коллизий: ${clashes.length}`)
          await new Promise((r) => setTimeout(r, 0))
        }
        const hit = (
          ea.geom.boundsTree as {
            intersectsGeometry: (g: unknown, m?: unknown) => boolean
          }
        ).intersectsGeometry(eb.geom)
        if (!hit) continue
        boxA.copy(bbA as never)
        boxB.copy(bbB as never)
        inter.copy(boxA).intersect(boxB)
        inter.getCenter(center)
        inter.getSize(size)
        clashes.push({
          a: ea.expressID,
          b: eb.expressID,
          aName: nameOf(ma.id, ea.expressID),
          bName: nameOf(mb.id, eb.expressID),
          x: +center.x.toFixed(3),
          y: +center.y.toFixed(3),
          z: +center.z.toFixed(3),
          vol: +(size.x * size.y * size.z).toFixed(3),
        })
      }
    }
    return clashes
  } finally {
    try {
      api.CloseAllModels()
    } catch {
      /* noop */
    }
  }
}

/* ------------------------------------------------------------------ */

export function ClashCheck({
  companyId,
  projectId,
  onDone,
}: {
  companyId: string
  projectId: string
  onDone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [fileA, setFileA] = useState<File | null>(null)
  const [fileB, setFileB] = useState<File | null>(null)
  const [progress, setProgress] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [clashes, setClashes] = useState<Clash[] | null>(null)
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState(0)
  const refA = useRef<HTMLInputElement>(null)
  const refB = useRef<HTMLInputElement>(null)

  const reset = () => {
    setFileA(null)
    setFileB(null)
    setProgress('')
    setClashes(null)
    setErr('')
    setSaved(0)
    if (refA.current) refA.current.value = ''
    if (refB.current) refB.current.value = ''
  }

  const run = async () => {
    if (!fileA || !fileB) return
    setBusy(true)
    setErr('')
    setClashes(null)
    try {
      const res = await detectClashes(fileA, fileB, setProgress)
      setClashes(res)
      setProgress(`Готово: найдено ${res.length} коллизий`)
    } catch (e) {
      setErr(
        'Не удалось выполнить проверку: ' +
          (e instanceof Error ? e.message : String(e)),
      )
    } finally {
      setBusy(false)
    }
  }

  const saveAll = async () => {
    if (!clashes) return
    setSaving(true)
    setErr('')
    try {
      const today = new Date().toISOString().slice(0, 10)
      const models = `${(fileA?.name ?? 'A').replace(/\.ifc$/i, '')} × ${(fileB?.name ?? 'B').replace(/\.ifc$/i, '')}`
      let n = 0
      for (const c of clashes.slice(0, 500)) {
        await cloudObjSave(companyId, projectId, 'dev_coll', {
          name: `${c.aName} × ${c.bName}`,
          journal: 'Жёсткая коллизия',
          doc_section: models.slice(0, 190),
          text: `точка (${c.x}, ${c.y}, ${c.z}) · объём ~${c.vol} м³`,
          date: today,
          state: 'issued',
          supplier: '',
          unit: '',
          qty: '',
          note: '',
        })
        n++
        if (n % 25 === 0) setSaved(n)
      }
      setSaved(n)
      setClashes(null)
      onDone()
      if (clashes.length > 500) {
        setErr(`Сохранено первые 500 из ${clashes.length} коллизий`)
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          reset()
          setOpen(true)
        }}
        className="flex items-center gap-1.5 rounded-xl border border-[#0071E3]/30 bg-white px-3.5 py-2 text-sm font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/5"
      >
        <Boxes className="h-4 w-4" />
        Проверить коллизии (IFC)
      </button>

      {open && (
        <div className="fixed left-0 top-0 z-50 flex h-[125vh] w-[125vw] items-start justify-center bg-black/40 p-6">
          <div className="mt-10 w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Boxes className="h-5 w-5 text-[#0071E3]" />
                Проверка коллизий IFC-моделей
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-black/40 transition-colors hover:bg-black/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#6E6E73]">
                  Модель A (.ifc)
                </span>
                <input
                  ref={refA}
                  type="file"
                  accept=".ifc,.ifcxml,.ifczip"
                  className="w-full text-sm"
                  onChange={(e) => setFileA(e.target.files?.[0] ?? null)}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#6E6E73]">
                  Модель B (.ifc)
                </span>
                <input
                  ref={refB}
                  type="file"
                  accept=".ifc,.ifcxml,.ifczip"
                  className="w-full text-sm"
                  onChange={(e) => setFileB(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                disabled={!fileA || !fileB || busy}
                onClick={() => void run()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0062c4] disabled:opacity-40"
              >
                <Play className="h-4 w-4" />
                {busy ? 'Проверка…' : 'Запустить проверку'}
              </button>
              {clashes && clashes.length > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveAll()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-40"
                >
                  <Save className="h-4 w-4" />
                  {saving ? `Сохранение… ${saved}` : `Сохранить ${clashes.length} в реестр`}
                </button>
              )}
            </div>

            {progress && <div className="mt-3 text-xs text-[#6E6E73]">{progress}</div>}
            {err && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                {err}
              </div>
            )}

            {clashes && (
              <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-black/10">
                {clashes.length === 0 ? (
                  <div className="px-4 py-6 text-center text-sm text-[#86868B]">
                    Коллизий не найдено — модели не пересекаются
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#FAFAFC]">
                      <tr className="border-b border-black/10 text-[10px] uppercase tracking-wider text-black/40">
                        <th className="px-3 py-2 font-medium">Элемент A</th>
                        <th className="px-3 py-2 font-medium">Элемент B</th>
                        <th className="px-3 py-2 font-medium">Точка (x, y, z)</th>
                        <th className="px-3 py-2 font-medium">Объём, м³</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clashes.slice(0, 100).map((c, i) => (
                        <tr key={i} className="border-b border-black/5 last:border-0">
                          <td className="max-w-40 truncate px-3 py-2">{c.aName}</td>
                          <td className="max-w-40 truncate px-3 py-2">{c.bName}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-black/60">
                            {c.x}, {c.y}, {c.z}
                          </td>
                          <td className="px-3 py-2 text-black/60">{c.vol}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {clashes.length > 100 && (
                  <div className="px-3 py-2 text-[11px] text-black/40">
                    Показаны первые 100 из {clashes.length}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
