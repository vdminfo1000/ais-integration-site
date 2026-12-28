import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Axis3d,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  DraftingCompass,
  Eye,
  EyeOff,
  FilePlus2,
  FlipHorizontal2,
  Grid3x3,
  Hand,
  Hexagon,
  Layers,
  Magnet,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer2,
  Move,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  Save,
  Scaling,
  Spline,
  Square,
  Stamp as StampIcon,
  Trash2,
  Type,
  Undo2,
  Upload,
  ZoomIn,
} from 'lucide-react'
import { CadView, type EditOp, type Tool } from './CadView'
import { buildDxf, dwgToDxf, newId, parseDxf } from './dxf'
import { entityBBox, mirrorEntity, offsetEntity, rotateEntity, scaleEntity, translateEntity } from './edit'
import { cloudMe, cloudStore, localStore, type SchemeStore } from './api'
import type {
  CadDoc,
  CadEntity,
  Pt,
  SchemeMeta,
  SchemePayload,
  Stamp,
  TableRow,
} from './types'

const inputCls =
  'w-full rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const TOP_TOOLS: { id: Tool; title: string; icon: typeof MousePointer2 }[] = [
  { id: 'select', title: 'Выбор (рамка, Shift — добавить)', icon: MousePointer2 },
  { id: 'pan', title: 'Панорама', icon: Hand },
  { id: 'zoomwin', title: 'Увеличить рамкой', icon: ZoomIn },
  { id: 'line', title: 'Линия', icon: Minus },
  { id: 'poly', title: 'Полилиния', icon: DraftingCompass },
  { id: 'rect', title: 'Прямоугольник', icon: Square },
  { id: 'circle', title: 'Окружность', icon: Circle },
  { id: 'arc', title: 'Дуга по 3 точкам', icon: Spline },
  { id: 'text', title: 'Текст', icon: Type },
  { id: 'stamp', title: 'Штамп ИС', icon: StampIcon },
]

const SIDE_TOOLS: { id: Tool; title: string; icon: typeof Move }[] = [
  { id: 'move', title: 'Перенести', icon: Move },
  { id: 'copy', title: 'Копировать', icon: Copy },
  { id: 'rotate', title: 'Повернуть', icon: RotateCw },
  { id: 'mirror', title: 'Зеркало', icon: FlipHorizontal2 },
  { id: 'scale', title: 'Масштаб', icon: Scaling },
  { id: 'offset', title: 'Смещение (подобие)', icon: Copy },
  { id: 'dist', title: 'Измерить расстояние', icon: Ruler },
  { id: 'area', title: 'Измерить площадь', icon: Hexagon },
]

const PALETTE = [
  { v: 0, c: '#FFFFFF' },   // ПоСлою
  { v: 0xff0000, c: '#FF0000' },
  { v: 0xffff00, c: '#FFFF00' },
  { v: 0x00ff00, c: '#00FF00' },
  { v: 0x00ffff, c: '#00FFFF' },
  { v: 0x0000ff, c: '#2E5BFF' },
  { v: 0xff00ff, c: '#FF00FF' },
  { v: 0xffa500, c: '#FFA500' },
]

const EMPTY_DOC: CadDoc = {
  layers: [{ name: '0', color: 7, visible: true }],
  entities: [],
}

const SAMPLE_DXF = `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n0\nLAYER\n2\n0\n70\n0\n62\n7\n6\nCONTINUOUS\n0\nLAYER\n2\nДЕМО\n70\n0\n62\n3\n6\nCONTINUOUS\n0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLWPOLYLINE\n8\n0\n90\n4\n70\n1\n10\n0\n20\n0\n10\n120\n20\n0\n10\n120\n20\n80\n10\n0\n20\n80\n0\nLINE\n8\nДЕМО\n10\n10\n20\n10\n11\n110\n21\n10\n0\nLINE\n8\nДЕМО\n10\n10\n20\n30\n11\n110\n21\n30\n0\nLINE\n8\nДЕМО\n10\n10\n20\n50\n11\n110\n21\n50\n0\nCIRCLE\n8\n0\n10\n60\n20\n60\n40\n18\n0\nTEXT\n8\nДЕМО\n10\n10\n20\n72\n40\n4\n1\nИсполнительная схема\n0\nENDSEC\n0\nEOF\n`

function layerColorFor(name: string): number {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 240
  return 10 + (h % 240)
}

interface Snapshot {
  doc: CadDoc
  stamps: Stamp[]
}

const KIND_NAMES: Record<string, string> = {
  line: 'Отрезок',
  poly: 'Полилиния',
  circle: 'Окружность',
  arc: 'Дуга',
  ellipse: 'Эллипс',
  text: 'Текст',
  point: 'Точка',
}

export function SchemeApp() {
  const [doc, setDoc] = useState<CadDoc>(EMPTY_DOC)
  const [stamps, setStamps] = useState<Stamp[]>([])
  const [volumes, setVolumes] = useState<TableRow[]>([])
  const [materials, setMaterials] = useState<TableRow[]>([])
  const [schemeName, setSchemeName] = useState('Новая исполнительная схема')
  const [fileName, setFileName] = useState<string | undefined>()
  const [schemeId, setSchemeId] = useState<string | undefined>()
  const [schemes, setSchemes] = useState<SchemeMeta[]>([])
  const [tool, setTool] = useState<Tool>('select')
  const [activeLayer, setActiveLayer] = useState('0')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [selectedStamp, setSelectedStamp] = useState<string | null>(null)
  const [snap, setSnap] = useState(true)
  const [ortho, setOrtho] = useState(false)
  const [grid, setGrid] = useState(true)
  const [offsetDist, setOffsetDist] = useState('5')
  const [fitSignal, setFitSignal] = useState(0)
  const [expandedLayer, setExpandedLayer] = useState<string | null>(null)
  const [zoomTarget, setZoomTarget] = useState<{ min: Pt; max: Pt; n: number } | null>(null)
  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [store, setStore] = useState<SchemeStore | null>(null)
  const [authState, setAuthState] = useState<'loading' | 'cloud' | 'local' | 'denied'>('loading')
  const [companyName, setCompanyName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const layerInputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [isFs, setIsFs] = useState(false)

  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const toggleFs = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void rootRef.current?.requestFullscreen().catch(() => {})
  }

  /* -------- история (undo/redo) -------- */
  const pastRef = useRef<Snapshot[]>([])
  const futureRef = useRef<Snapshot[]>([])
  const curRef = useRef<Snapshot>({ doc: EMPTY_DOC, stamps: [] })
  curRef.current = { doc, stamps }
  const [histTick, setHistTick] = useState(0)

  const record = useCallback(() => {
    pastRef.current.push(curRef.current)
    if (pastRef.current.length > 80) pastRef.current.shift()
    futureRef.current = []
    setHistTick((n) => n + 1)
  }, [])

  const undo = useCallback(() => {
    const s = pastRef.current.pop()
    if (!s) return
    futureRef.current.push(curRef.current)
    setDoc(s.doc)
    setStamps(s.stamps)
    setSelectedIds([])
    setSelectedStamp(null)
    setHistTick((n) => n + 1)
  }, [])

  const redo = useCallback(() => {
    const s = futureRef.current.pop()
    if (!s) return
    pastRef.current.push(curRef.current)
    setDoc(s.doc)
    setStamps(s.stamps)
    setSelectedIds([])
    setSelectedStamp(null)
    setHistTick((n) => n + 1)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault()
        redo()
      }
      if (e.key === 'F8') {
        e.preventDefault()
        setOrtho((v) => !v)
      }
      if (e.key === 'F9') {
        e.preventDefault()
        setSnap((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  /* -------- инициализация: облако по ?company_id= или локальный режим -------- */
  useEffect(() => {
    const cid = new URLSearchParams(location.search).get('company_id')
    if (!cid) {
      setStore(localStore())
      setAuthState('local')
      return
    }
    cloudMe()
      .then((u) => {
        const c = u.companies.find((x) => x.id === cid)
        if (!c || !(c.roles ?? []).includes('contractor')) {
          setAuthState('denied')
          return
        }
        setCompanyName(c.name)
        setStore(cloudStore(cid))
        setAuthState('cloud')
      })
      .catch(() => setAuthState('denied'))
  }, [])

  const refreshList = useCallback(async (s: SchemeStore) => {
    try {
      setSchemes(await s.list())
    } catch { /* список пуст */ }
  }, [])

  useEffect(() => {
    if (store) void refreshList(store)
  }, [store, refreshList])

  const flash = (ok: boolean, text: string) => {
    setMsg({ ok, text })
    window.setTimeout(() => setMsg(null), 4000)
  }

  /* -------- загрузка файла -------- */
  const openFile = async (f: File) => {
    setBusy(true)
    try {
      const ext = f.name.toLowerCase().split('.').pop()
      const text = ext === 'dwg' ? await dwgToDxf(await f.arrayBuffer()) : await f.text()
      const parsed = parseDxf(text)
      record()
      setDoc(parsed)
      setFileName(f.name)
      setSchemeId(undefined)
      setSchemeName(f.name.replace(/\.(dwg|dxf)$/i, ''))
      setStamps([])
      setVolumes([])
      setMaterials([])
      setSelectedIds([])
      setFitSignal((n) => n + 1)
      flash(true, `Загружено: ${f.name} — ${parsed.entities.length} объектов, ${parsed.layers.length} слоёв`)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : 'Ошибка чтения файла')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  /* -------- сущности -------- */
  const addEntity = (e: Omit<CadEntity, 'id'>) => {
    record()
    setDoc((d) => ({ ...d, entities: [...d.entities, { ...e, id: newId() } as CadEntity] }))
  }

  const deleteSelected = () => {
    if (selectedStamp) {
      record()
      setStamps((s) => s.filter((x) => x.id !== selectedStamp))
      setSelectedStamp(null)
      return
    }
    if (selectedIds.length === 0) return
    record()
    const set = new Set(selectedIds)
    setDoc((d) => ({ ...d, entities: d.entities.filter((e) => !set.has(e.id)) }))
    setSelectedIds([])
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if ((e.key === 'Delete' || e.key === 'Backspace') && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        deleteSelected()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds, selectedStamp])

  /* -------- модификация -------- */
  const applyEdit = (op: EditOp) => {
    if (selectedIds.length === 0) return
    record()
    const set = new Set(selectedIds)
    setDoc((d) => {
      const ents = [...d.entities]
      const map = new Map(ents.map((e, i) => [e.id, i]))
      const added: CadEntity[] = []
      for (const id of set) {
        const i = map.get(id)
        if (i === undefined) continue
        const e = ents[i]
        let ne: CadEntity | null = null
        let copy = false
        switch (op.kind) {
          case 'move': ne = translateEntity(e, op.dx, op.dy); break
          case 'copy': ne = translateEntity(e, op.dx, op.dy); copy = true; break
          case 'rotate': ne = rotateEntity(e, op.c, op.deg); break
          case 'copyrotate': ne = rotateEntity(e, op.c, op.deg); copy = true; break
          case 'mirror': ne = mirrorEntity(e, op.a, op.b); break
          case 'copymirror': ne = mirrorEntity(e, op.a, op.b); copy = true; break
          case 'scale': ne = scaleEntity(e, op.c, op.k); break
          case 'copyscale': ne = scaleEntity(e, op.c, op.k); copy = true; break
        }
        if (!ne) continue
        if (copy) added.push({ ...ne, id: newId() })
        else ents[i] = ne
      }
      return { ...d, entities: [...ents, ...added] }
    })
    if (op.kind === 'copy' || op.kind.startsWith('copy')) setTool('select')
  }

  const applyOffset = (entityId: string, d: number, side: Pt) => {
    const e = doc.entities.find((x) => x.id === entityId)
    if (!e || !d) return
    const ne = offsetEntity(e, d, side)
    if (!ne) {
      flash(false, 'Смещение не поддерживается для этого объекта')
      return
    }
    record()
    setDoc((dd) => ({ ...dd, entities: [...dd.entities, ne] }))
  }

  /* -------- слои -------- */
  const toggleLayer = (name: string) => {
    setDoc((d) => ({
      ...d,
      layers: d.layers.map((l) => (l.name === name ? { ...l, visible: !l.visible } : l)),
    }))
  }
  const addLayer = () => {
    const name = layerInputRef.current?.value.trim()
    if (!name || doc.layers.some((l) => l.name === name)) return
    record()
    setDoc((d) => ({ ...d, layers: [...d.layers, { name, color: layerColorFor(name), visible: true }] }))
    setActiveLayer(name)
    layerInputRef.current!.value = ''
  }
  const removeLayer = (name: string) => {
    if (name === '0') return
    if (!window.confirm(`Удалить слой «${name}» вместе с объектами на нём?`)) return
    record()
    setDoc((d) => ({
      layers: d.layers.filter((l) => l.name !== name),
      entities: d.entities.filter((e) => e.layer !== name),
    }))
    if (activeLayer === name) setActiveLayer('0')
  }

  /* -------- свойства выделенного -------- */
  const entitiesByLayer = useMemo(() => {
    const m = new Map<string, CadEntity[]>()
    for (const e of doc.entities) {
      const arr = m.get(e.layer) ?? []
      arr.push(e)
      m.set(e.layer, arr)
    }
    return m
  }, [doc.entities])

  const pickEntity = (e: CadEntity) => {
    setSelectedIds([e.id])
    setSelectedStamp(null)
    setTool('select')
    const b = entityBBox(e)
    setZoomTarget((z) => ({ min: b.min, max: b.max, n: (z?.n ?? 0) + 1 }))
  }

  const selEntity = selectedIds.length === 1 ? doc.entities.find((e) => e.id === selectedIds[0]) : undefined
  const setEntityLayer = (layer: string) => {
    record()
    const set = new Set(selectedIds)
    setDoc((d) => ({ ...d, entities: d.entities.map((e) => (set.has(e.id) ? { ...e, layer } : e)) }))
  }
  const setEntityColor = (color: number | undefined) => {
    record()
    const set = new Set(selectedIds)
    setDoc((d) => ({ ...d, entities: d.entities.map((e) => (set.has(e.id) ? { ...e, color } : e)) }))
  }

  /* -------- штампы -------- */
  const placeStamp = (p: Pt) => {
    record()
    setStamps((s) => [...s, { id: newId(), x: p.x, y: p.y, kind: 'is', fields: { doc: 'ИС', sheet: '1' } }])
    setTool('select')
  }
  const dragStamp = (id: string, p: Pt) => {
    setStamps((s) => s.map((x) => (x.id === id ? { ...x, x: p.x, y: p.y } : x)))
  }
  const setStampField = (key: keyof Stamp['fields'], v: string) => {
    setStamps((s) => s.map((x) => (x.id === selectedStamp ? { ...x, fields: { ...x.fields, [key]: v } } : x)))
  }

  /* -------- сохранение / загрузка -------- */
  const payload = (): SchemePayload => ({
    name: schemeName.trim() || 'Исполнительная схема',
    fileName,
    dxf: buildDxf(doc),
    stamps,
    volumes,
    materials,
  })

  const save = async () => {
    if (!store) return
    setBusy(true)
    try {
      const id = await store.save({ id: schemeId, ...payload() })
      setSchemeId(id)
      await refreshList(store)
      flash(true, 'Схема сохранена в список')
    } catch (e) {
      flash(false, e instanceof Error ? e.message : 'Ошибка сохранения')
    } finally {
      setBusy(false)
    }
  }

  const loadScheme = async (id: string) => {
    if (!store) return
    setBusy(true)
    try {
      const p = await store.load(id)
      record()
      setDoc(parseDxf(p.dxf))
      setStamps(p.stamps ?? [])
      setVolumes(p.volumes ?? [])
      setMaterials(p.materials ?? [])
      setSchemeName(p.name)
      setFileName(p.fileName)
      setSchemeId(id)
      setSelectedIds([])
      setSelectedStamp(null)
      setFitSignal((n) => n + 1)
      flash(true, `Схема «${p.name}» открыта`)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : 'Ошибка загрузки')
    } finally {
      setBusy(false)
    }
  }

  const removeScheme = async (id: string) => {
    if (!store || !window.confirm('Удалить схему из списка?')) return
    try {
      await store.remove(id)
      if (schemeId === id) setSchemeId(undefined)
      await refreshList(store)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : 'Ошибка удаления')
    }
  }

  const newScheme = () => {
    record()
    setDoc(EMPTY_DOC)
    setStamps([])
    setVolumes([])
    setMaterials([])
    setSchemeName('Новая исполнительная схема')
    setFileName(undefined)
    setSchemeId(undefined)
    setSelectedIds([])
    setSelectedStamp(null)
    setFitSignal((n) => n + 1)
  }

  const demoScheme = () => {
    record()
    setDoc(parseDxf(SAMPLE_DXF))
    setSchemeName('Демо-схема')
    setFitSignal((n) => n + 1)
  }

  const exportDxf = () => {
    const text = buildDxf(doc)
    const blob = new Blob([text], { type: 'application/dxf' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = (schemeName.trim() || 'scheme') + '.dxf'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const stats = useMemo(
    () => `${doc.entities.length} объектов · ${doc.layers.length} слоёв · ${stamps.length} штампов`,
    [doc, stamps],
  )

  const selStamp = stamps.find((s) => s.id === selectedStamp) ?? null

  /* -------- таблицы объёмов/материалов -------- */
  const table = (
    rows: TableRow[],
    setRows: (fn: (r: TableRow[]) => TableRow[]) => void,
    title: string,
    hint: string,
  ) => (
    <div className="mb-5">
      <div className="mb-1.5 flex items-center justify-between">
        <div className="text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">{title}</div>
        <button
          type="button"
          onClick={() => setRows((r) => [...r, { id: newId(), name: '', unit: 'м²', qty: '' }])}
          className="rounded-md bg-black/5 p-1 text-[#1D1D1F] transition-colors hover:bg-black/10"
          title="Добавить строку"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mb-1 text-[11px] text-[#86868B]">{hint}</div>
      <div className="space-y-1.5">
        {rows.length === 0 && <div className="text-[11px] text-[#86868B]">Пусто</div>}
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[1fr_52px_56px_22px] items-center gap-1">
            <input className={inputCls} value={r.name} placeholder="Наименование"
              onChange={(e) => setRows((rr) => rr.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)))} />
            <input className={inputCls} value={r.unit} placeholder="ед."
              onChange={(e) => setRows((rr) => rr.map((x) => (x.id === r.id ? { ...x, unit: e.target.value } : x)))} />
            <input className={inputCls} value={r.qty} placeholder="кол-во"
              onChange={(e) => setRows((rr) => rr.map((x) => (x.id === r.id ? { ...x, qty: e.target.value } : x)))} />
            <button type="button" onClick={() => setRows((rr) => rr.filter((x) => x.id !== r.id))}
              className="rounded-md p-1 text-red-500 transition-colors hover:bg-red-50">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )

  if (authState === 'loading') {
    return <div className="flex min-h-screen items-center justify-center text-sm text-[#6E6E73]">Загрузка…</div>
  }
  if (authState === 'denied') {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="max-w-sm rounded-3xl border border-black/10 bg-white p-8 text-center">
          <DraftingCompass className="mx-auto h-8 w-8 text-[#86868B]" />
          <h1 className="mt-3 text-lg font-semibold">Исполнительные схемы</h1>
          <p className="mt-2 text-sm text-[#6E6E73]">
            Модуль доступен сотрудникам компаний с ролью «Подрядчик». Войдите в{' '}
            <a href="/cloud/" className="text-[#0071E3] hover:underline">рабочее пространство</a>.
          </p>
          <button
            type="button"
            onClick={() => { setStore(localStore()); setAuthState('local') }}
            className="mt-4 rounded-xl bg-black/5 px-4 py-2 text-xs font-medium transition-colors hover:bg-black/10"
          >
            Локальный режим (разработка)
          </button>
        </div>
      </div>
    )
  }

  const toolBtn = (t: Tool) =>
    `flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
      tool === t ? 'bg-[#0071E3] text-white' : 'text-[#1D1D1F] hover:bg-black/8'
    }`
  const sideBtn = (t: Tool) =>
    `flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
      tool === t ? 'bg-[#0071E3] text-white' : 'text-[#1D1D1F] hover:bg-black/8'
    }`
  const toggleBtn = (on: boolean) =>
    `flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
      on ? 'bg-[#0071E3]/15 text-[#0071E3]' : 'text-[#86868B] hover:bg-black/8'
    }`

  return (
    <div ref={rootRef} className="flex h-screen min-h-0 flex-col bg-[#F5F5F7]">
      {/* верхняя панель */}
      <header className="flex items-center gap-2 border-b border-black/10 bg-white px-4 py-2.5">
        <DraftingCompass className="h-5 w-5 shrink-0 text-[#0071E3]" />
        <input
          className="w-56 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-semibold outline-none transition-colors focus:border-[#0071E3]"
          value={schemeName}
          onChange={(e) => setSchemeName(e.target.value)}
        />
        <span className="shrink-0 rounded-full bg-black/5 px-2.5 py-1 text-[10px] font-medium text-[#6E6E73]">
          {authState === 'cloud' ? `Облако · ${companyName}` : 'Локальный режим'}
        </span>
        <span className="ml-auto hidden text-[11px] text-[#86868B] xl:block">{stats}</span>
        <button type="button" onClick={demoScheme} className="rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10">
          Демо
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10"
        >
          <Upload className="h-3.5 w-3.5" />
          {busy ? 'Загрузка…' : 'DWG / DXF'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".dxf,.dwg"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void openFile(f) }}
        />
        <button type="button" onClick={exportDxf} className="shrink-0 rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10">
          Экспорт DXF
        </button>
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="gloss-btn-primary flex shrink-0 items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          Сохранить
        </button>
        <button
          type="button"
          onClick={toggleFs}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/8"
          title={isFs ? 'Выйти из полноэкранного режима (Esc)' : 'На весь экран'}
        >
          {isFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </header>

      {msg && (
        <div className={`border-b px-4 py-2 text-xs ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* левая колонка: схемы + слои */}
        {!leftOpen && (
          <aside className="hidden w-8 shrink-0 flex-col items-center gap-1 border-r border-black/10 bg-white py-2 lg:flex">
            <button type="button" onClick={() => setLeftOpen(true)} className="rounded-lg p-1.5 transition-colors hover:bg-black/8" title="Развернуть панель схем и слоёв">
              <PanelLeftOpen className="h-4 w-4 text-[#6E6E73]" />
            </button>
            <Layers className="mt-1 h-3.5 w-3.5 text-[#C4C4C7]" />
          </aside>
        )}
        <aside className={`${leftOpen ? 'hidden lg:flex' : 'hidden'} w-60 shrink-0 flex-col border-r border-black/10 bg-white`}>
          <div className="border-b border-black/10 p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">Схемы</div>
              <div className="flex items-center gap-0.5">
                <button type="button" onClick={newScheme} className="rounded-md bg-black/5 p-1 transition-colors hover:bg-black/10" title="Новая схема">
                  <FilePlus2 className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => setLeftOpen(false)} className="rounded-md p-1 transition-colors hover:bg-black/8" title="Свернуть панель">
                  <PanelLeftClose className="h-3.5 w-3.5 text-[#86868B]" />
                </button>
              </div>
            </div>
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {schemes.length === 0 && <div className="text-[11px] text-[#86868B]">Сохранённых схем нет</div>}
              {schemes.map((s) => (
                <div key={s.id} className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition-colors ${schemeId === s.id ? 'bg-[#0071E3]/10 text-[#0071E3]' : 'hover:bg-black/5'}`}>
                  <button type="button" className="min-w-0 flex-1 truncate text-left font-medium" onClick={() => loadScheme(s.id)} title={s.fileName}>
                    {s.name}
                  </button>
                  <button type="button" onClick={() => removeScheme(s.id)} className="rounded p-0.5 text-red-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-50">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
              <Layers className="h-3.5 w-3.5" /> Слои
            </div>
            <div className="space-y-0.5">
              {doc.layers.map((l) => {
                const ents = entitiesByLayer.get(l.name) ?? []
                const expanded = expandedLayer === l.name
                return (
                  <div key={l.name}>
                    <div className={`group flex items-center gap-1 rounded-lg px-1.5 py-1 ${activeLayer === l.name ? 'bg-[#0071E3]/10' : ''}`}>
                      <button
                        type="button"
                        onClick={() => setExpandedLayer(expanded ? null : l.name)}
                        className="rounded p-0.5 transition-colors hover:bg-black/5"
                        title={expanded ? 'Скрыть объекты слоя' : 'Объекты слоя'}
                      >
                        {expanded
                          ? <ChevronDown className="h-3 w-3 text-[#6E6E73]" />
                          : <ChevronRight className="h-3 w-3 text-[#6E6E73]" />}
                      </button>
                      <button type="button" onClick={() => toggleLayer(l.name)} className="rounded p-0.5 transition-colors hover:bg-black/5" title={l.visible ? 'Скрыть' : 'Показать'}>
                        {l.visible ? <Eye className="h-3.5 w-3.5 text-[#6E6E73]" /> : <EyeOff className="h-3.5 w-3.5 text-[#C4C4C7]" />}
                      </button>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: `hsl(${(l.color * 37) % 360}, 70%, 55%)` }} />
                      <button
                        type="button"
                        onClick={() => setActiveLayer(l.name)}
                        className={`min-w-0 flex-1 truncate text-left text-xs ${l.visible ? '' : 'text-[#C4C4C7]'}`}
                        title="Сделать активным"
                      >
                        {l.name}
                      </button>
                      {ents.length > 0 && (
                        <span className="rounded-full bg-black/5 px-1.5 text-[9px] text-[#86868B]">{ents.length}</span>
                      )}
                      {l.name !== '0' && (
                        <button type="button" onClick={() => removeLayer(l.name)} className="rounded p-0.5 text-red-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-50">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    {expanded && (
                      <div className="mt-0.5 mb-1 ml-6 max-h-36 space-y-0.5 overflow-y-auto border-l border-black/10 pl-1.5">
                        {ents.length === 0 && <div className="py-0.5 text-[10px] text-[#C4C4C7]">Пусто</div>}
                        {ents.map((e, i) => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => pickEntity(e)}
                            className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] transition-colors ${
                              selectedIds.includes(e.id) ? 'bg-[#FFB020]/15 text-[#B07600]' : 'text-[#6E6E73] hover:bg-black/5'
                            }`}
                            title="Выделить и приблизить"
                          >
                            {KIND_NAMES[e.kind] ?? e.kind} {i + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="mt-2 flex gap-1">
              <input ref={layerInputRef} className={inputCls} placeholder="Новый слой" onKeyDown={(e) => e.key === 'Enter' && addLayer()} />
              <button type="button" onClick={addLayer} className="shrink-0 rounded-lg bg-black/5 px-2 transition-colors hover:bg-black/10">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>

        {/* центр: тулбар сверху + панель сбоку + холст */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* верхняя панель инструментов */}
          <div className="flex items-center gap-1 border-b border-black/10 bg-white px-3 py-1.5">
            {TOP_TOOLS.map((t) => {
              const Icon = t.icon
              return (
                <button key={t.id} type="button" onClick={() => setTool(t.id)} className={toolBtn(t.id)} title={t.title}>
                  <Icon className="h-4 w-4" />
                </button>
              )
            })}
            <div className="mx-1.5 h-5 w-px bg-black/10" />
            <button type="button" onClick={undo} disabled={histTick >= 0 && pastRef.current.length === 0}
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/8 disabled:opacity-30" title="Отменить (Ctrl+Z)">
              <Undo2 className="h-4 w-4" />
            </button>
            <button type="button" onClick={redo} disabled={futureRef.current.length === 0}
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/8 disabled:opacity-30" title="Повторить (Ctrl+Y)">
              <Redo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              disabled={selectedIds.length === 0 && !selectedStamp}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-50 disabled:opacity-30"
              title="Удалить выбранное (Del)"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setFitSignal((n) => n + 1)} className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/8" title="Вписать чертёж">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
            </button>
            <div className="mx-1.5 h-5 w-px bg-black/10" />
            {/* привязки и режимы */}
            <button type="button" onClick={() => setSnap((v) => !v)} className={toggleBtn(snap)} title="Привязки к объектам (F9)">
              <Magnet className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setOrtho((v) => !v)} className={toggleBtn(ortho)} title="Орто-режим (F8)">
              <Axis3d className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setGrid((v) => !v)} className={toggleBtn(grid)} title="Сетка">
              <Grid3x3 className="h-4 w-4" />
            </button>
            {tool === 'offset' && (
              <label className="ml-1 flex items-center gap-1 text-[11px] text-[#6E6E73]">
                d=
                <input
                  className="w-14 rounded-lg border border-black/10 px-1.5 py-1 text-xs outline-none focus:border-[#0071E3]"
                  value={offsetDist}
                  onChange={(e) => setOffsetDist(e.target.value)}
                />
              </label>
            )}
            <span className="ml-auto shrink-0 text-[11px] text-[#86868B]">
              {selectedIds.length > 0 ? `Выбрано: ${selectedIds.length} · ` : ''}Слой: <b className="text-[#1D1D1F]">{activeLayer}</b>
            </span>
          </div>

          <div className="flex min-h-0 flex-1">
            {/* боковая панель инструментов редактирования */}
            <div className="flex w-12 shrink-0 flex-col items-center gap-0.5 border-r border-black/10 bg-white py-2">
              <div className="mb-1 text-[9px] font-semibold tracking-wide text-[#86868B] uppercase">Правка</div>
              {SIDE_TOOLS.map((t) => {
                const Icon = t.icon
                return (
                  <button key={t.id} type="button" onClick={() => setTool(t.id)} className={sideBtn(t.id)} title={t.title}>
                    <Icon className="h-4.5 w-4.5" style={{ width: 18, height: 18 }} />
                  </button>
                )
              })}
            </div>
            <div className="min-h-0 min-w-0 flex-1">
              <CadView
                doc={doc}
                stamps={stamps}
                selectedIds={selectedIds}
                selectedStamp={selectedStamp}
                tool={tool}
                activeLayer={activeLayer}
                snap={snap}
                ortho={ortho}
                grid={grid}
                offsetDist={parseFloat(offsetDist) || 0}
                onSelect={setSelectedIds}
                onSelectStamp={setSelectedStamp}
                onAddEntity={addEntity}
                onEdit={applyEdit}
                onOffset={applyOffset}
                onStampPlace={placeStamp}
                onStampDragStart={() => record()}
                onStampDrag={dragStamp}
                fitSignal={fitSignal}
                zoomTarget={zoomTarget}
              />
            </div>
          </div>
        </div>

        {/* правая колонка: свойства + штамп + объёмы/материалы */}
        {!rightOpen && (
          <aside className="hidden w-8 shrink-0 flex-col items-center gap-1 border-l border-black/10 bg-white py-2 lg:flex">
            <button type="button" onClick={() => setRightOpen(true)} className="rounded-lg p-1.5 transition-colors hover:bg-black/8" title="Развернуть панель свойств">
              <PanelRightOpen className="h-4 w-4 text-[#6E6E73]" />
            </button>
          </aside>
        )}
        <aside className={`${rightOpen ? 'hidden lg:block' : 'hidden'} w-72 shrink-0 overflow-y-auto border-l border-black/10 bg-white p-3`}>
          <div className="mb-2 flex justify-end">
            <button type="button" onClick={() => setRightOpen(false)} className="rounded-md p-1 transition-colors hover:bg-black/8" title="Свернуть панель">
              <PanelRightClose className="h-3.5 w-3.5 text-[#86868B]" />
            </button>
          </div>
          {selEntity && (
            <div className="mb-5">
              <div className="mb-1.5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">Свойства объекта</div>
              <div className="mb-1 text-[11px] text-[#86868B]">
                {KIND_NAMES[selEntity.kind] ?? selEntity.kind}
              </div>
              <label className="block">
                <span className="mb-0.5 block text-[10px] text-[#86868B]">Слой</span>
                <select className={inputCls} value={selEntity.layer} onChange={(e) => setEntityLayer(e.target.value)}>
                  {doc.layers.map((l) => (
                    <option key={l.name} value={l.name}>{l.name}</option>
                  ))}
                </select>
              </label>
              <div className="mt-1.5">
                <span className="mb-0.5 block text-[10px] text-[#86868B]">Цвет</span>
                <div className="flex flex-wrap gap-1">
                  {PALETTE.map((p) => (
                    <button
                      key={p.v}
                      type="button"
                      title={p.v === 0 ? 'По слою' : p.c}
                      onClick={() => setEntityColor(p.v === 0 ? undefined : p.v)}
                      className={`h-5 w-5 rounded border ${(selEntity.color ?? 0) === p.v ? 'border-[#0071E3] ring-2 ring-[#0071E3]/30' : 'border-black/15'}`}
                      style={{ background: p.c }}
                    />
                  ))}
                </div>
              </div>
              {selEntity.kind === 'text' && (
                <label className="mt-1.5 block">
                  <span className="mb-0.5 block text-[10px] text-[#86868B]">Текст</span>
                  <input
                    className={inputCls}
                    value={selEntity.text}
                    onChange={(e) => {
                      const v = e.target.value
                      setDoc((d) => ({ ...d, entities: d.entities.map((x) => (x.id === selEntity.id && x.kind === 'text' ? { ...x, text: v } : x)) }))
                    }}
                  />
                </label>
              )}
            </div>
          )}
          {selStamp && (
            <div className="mb-5">
              <div className="mb-1.5 text-xs font-semibold tracking-wide text-[#6E6E73] uppercase">Штамп ИС</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['object', 'Наименование объекта'],
                    ['doc', '№ документа'],
                    ['sheet', 'Лист'],
                    ['date', 'Дата'],
                    ['author', 'Разработал'],
                    ['checked', 'Проверил'],
                    ['approved', 'Утвердил'],
                  ] as [keyof Stamp['fields'], string][]
                ).map(([k, lb]) => (
                  <label key={k} className={k === 'object' ? 'col-span-2 block' : 'block'}>
                    <span className="mb-0.5 block text-[10px] text-[#86868B]">{lb}</span>
                    <input className={inputCls} value={selStamp.fields[k] ?? ''} onChange={(e) => setStampField(k, e.target.value)} />
                  </label>
                ))}
              </div>
            </div>
          )}
          {table(volumes, setVolumes, 'Объёмы выполненных работ', 'Работы, отображённые на исполнительной схеме')}
          {table(materials, setMaterials, 'Применённые материалы', 'Материалы по исполнительной схеме')}
        </aside>
      </div>
    </div>
  )
}
