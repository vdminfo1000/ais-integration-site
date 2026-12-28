import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Circle,
  DraftingCompass,
  Eye,
  EyeOff,
  FilePlus2,
  Hand,
  Layers,
  Minus,
  MousePointer2,
  Plus,
  Save,
  Square,
  Stamp as StampIcon,
  Trash2,
  Type,
  Upload,
} from 'lucide-react'
import { CadView, type Tool } from './CadView'
import { buildDxf, dwgToDxf, newId, parseDxf } from './dxf'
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

const TOOLS: { id: Tool; title: string; icon: typeof MousePointer2 }[] = [
  { id: 'select', title: 'Выбор / удалить', icon: MousePointer2 },
  { id: 'pan', title: 'Панорама', icon: Hand },
  { id: 'line', title: 'Линия', icon: Minus },
  { id: 'poly', title: 'Полилиния', icon: DraftingCompass },
  { id: 'rect', title: 'Прямоугольник', icon: Square },
  { id: 'circle', title: 'Окружность', icon: Circle },
  { id: 'text', title: 'Текст', icon: Type },
  { id: 'stamp', title: 'Штамп ИС', icon: StampIcon },
]

const EMPTY_DOC: CadDoc = {
  layers: [{ name: '0', color: 7, visible: true }],
  entities: [],
}

const SAMPLE_DXF = `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n0\nLAYER\n2\n0\n70\n0\n62\n7\n6\nCONTINUOUS\n0\nLAYER\n2\nДЕМО\n70\n0\n62\n3\n6\nCONTINUOUS\n0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLWPOLYLINE\n8\n0\n90\n4\n70\n1\n10\n0\n20\n0\n10\n120\n20\n0\n10\n120\n20\n80\n10\n0\n20\n80\n0\nLINE\n8\nДЕМО\n10\n10\n20\n10\n11\n110\n21\n10\n0\nLINE\n8\nДЕМО\n10\n10\n20\n30\n11\n110\n21\n30\n0\nLINE\n8\nДЕМО\n10\n10\n20\n50\n11\n110\n21\n50\n0\nCIRCLE\n8\n0\n10\n60\n20\n60\n40\n18\n0\nTEXT\n8\nДЕМО\n10\n10\n20\n72\n40\n4\n1\nИсполнительная схема\n0\nENDSEC\n0\nEOF\n`

function LAYER_COLORS(name: string): number {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 240
  return 10 + (h % 240)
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
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedStamp, setSelectedStamp] = useState<string | null>(null)
  const [fitSignal, setFitSignal] = useState(0)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [store, setStore] = useState<SchemeStore | null>(null)
  const [authState, setAuthState] = useState<'loading' | 'cloud' | 'local' | 'denied'>('loading')
  const [companyName, setCompanyName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const layerInputRef = useRef<HTMLInputElement>(null)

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
        if (!c) {
          setAuthState('denied')
          return
        }
        if (!(c.roles ?? []).includes('contractor')) {
          setAuthState('denied')
          return
        }
        setCompanyName(c.name)
        setStore(cloudStore(cid))
        setAuthState('cloud')
      })
      .catch(() => {
        setAuthState('denied')
      })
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
      let text: string
      if (ext === 'dwg') {
        text = await dwgToDxf(await f.arrayBuffer())
      } else {
        text = await f.text()
      }
      const parsed = parseDxf(text)
      setDoc(parsed)
      setFileName(f.name)
      setSchemeId(undefined)
      setSchemeName(f.name.replace(/\.(dwg|dxf)$/i, ''))
      setStamps([])
      setVolumes([])
      setMaterials([])
      setSelectedId(null)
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
    setDoc((d) => ({ ...d, entities: [...d.entities, { ...e, id: newId() } as CadEntity] }))
  }

  const deleteSelected = () => {
    if (selectedStamp) {
      setStamps((s) => s.filter((x) => x.id !== selectedStamp))
      setSelectedStamp(null)
      return
    }
    if (!selectedId) return
    setDoc((d) => ({ ...d, entities: d.entities.filter((e) => e.id !== selectedId) }))
    setSelectedId(null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && (e.target as HTMLElement).tagName !== 'INPUT') {
        deleteSelected()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, selectedStamp])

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
    setDoc((d) => ({ ...d, layers: [...d.layers, { name, color: LAYER_COLORS(name), visible: true }] }))
    setActiveLayer(name)
    layerInputRef.current!.value = ''
  }
  const removeLayer = (name: string) => {
    if (name === '0') return
    if (!window.confirm(`Удалить слой «${name}» вместе с объектами на нём?`)) return
    setDoc((d) => ({
      layers: d.layers.filter((l) => l.name !== name),
      entities: d.entities.filter((e) => e.layer !== name),
    }))
    if (activeLayer === name) setActiveLayer('0')
  }

  /* -------- штампы -------- */
  const placeStamp = (p: Pt) => {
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
      setDoc(parseDxf(p.dxf))
      setStamps(p.stamps ?? [])
      setVolumes(p.volumes ?? [])
      setMaterials(p.materials ?? [])
      setSchemeName(p.name)
      setFileName(p.fileName)
      setSchemeId(id)
      setSelectedId(null)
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
    setDoc(EMPTY_DOC)
    setStamps([])
    setVolumes([])
    setMaterials([])
    setSchemeName('Новая исполнительная схема')
    setFileName(undefined)
    setSchemeId(undefined)
    setSelectedId(null)
    setSelectedStamp(null)
    setFitSignal((n) => n + 1)
  }

  const demoScheme = () => {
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
            <input
              className={inputCls}
              value={r.name}
              placeholder="Наименование"
              onChange={(e) => setRows((rr) => rr.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)))}
            />
            <input
              className={inputCls}
              value={r.unit}
              placeholder="ед."
              onChange={(e) => setRows((rr) => rr.map((x) => (x.id === r.id ? { ...x, unit: e.target.value } : x)))}
            />
            <input
              className={inputCls}
              value={r.qty}
              placeholder="кол-во"
              onChange={(e) => setRows((rr) => rr.map((x) => (x.id === r.id ? { ...x, qty: e.target.value } : x)))}
            />
            <button
              type="button"
              onClick={() => setRows((rr) => rr.filter((x) => x.id !== r.id))}
              className="rounded-md p-1 text-red-500 transition-colors hover:bg-red-50"
            >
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

  return (
    <div className="flex h-screen min-h-0 flex-col bg-[#F5F5F7]">
      {/* верхняя панель */}
      <header className="flex items-center gap-2 border-b border-black/10 bg-white px-4 py-2.5">
        <DraftingCompass className="h-5 w-5 text-[#0071E3]" />
        <input
          className="w-64 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-semibold outline-none transition-colors focus:border-[#0071E3]"
          value={schemeName}
          onChange={(e) => setSchemeName(e.target.value)}
        />
        <span className="rounded-full bg-black/5 px-2.5 py-1 text-[10px] font-medium text-[#6E6E73]">
          {authState === 'cloud' ? `Облако · ${companyName}` : 'Локальный режим'}
        </span>
        <span className="ml-auto hidden text-[11px] text-[#86868B] md:block">{stats}</span>
        <button type="button" onClick={demoScheme} className="rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10">
          Демо
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="flex items-center gap-1.5 rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10"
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
        <button type="button" onClick={exportDxf} className="rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10">
          Экспорт DXF
        </button>
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="gloss-btn-primary flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          Сохранить
        </button>
      </header>

      {msg && (
        <div className={`border-b px-4 py-2 text-xs ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
          {msg.text}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* левая колонка: схемы + слои */}
        <aside className="flex w-60 shrink-0 flex-col border-r border-black/10 bg-white">
          <div className="border-b border-black/10 p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">Схемы</div>
              <button type="button" onClick={newScheme} className="rounded-md bg-black/5 p-1 transition-colors hover:bg-black/10" title="Новая схема">
                <FilePlus2 className="h-3.5 w-3.5" />
              </button>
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
              {doc.layers.map((l) => (
                <div key={l.name} className={`group flex items-center gap-1 rounded-lg px-1.5 py-1 ${activeLayer === l.name ? 'bg-[#0071E3]/10' : ''}`}>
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
                  {l.name !== '0' && (
                    <button type="button" onClick={() => removeLayer(l.name)} className="rounded p-0.5 text-red-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-50">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-1">
              <input ref={layerInputRef} className={inputCls} placeholder="Новый слой" onKeyDown={(e) => e.key === 'Enter' && addLayer()} />
              <button type="button" onClick={addLayer} className="shrink-0 rounded-lg bg-black/5 px-2 transition-colors hover:bg-black/10">
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>

        {/* центр: тулбар + холст */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-1 border-b border-black/10 bg-white px-3 py-1.5">
            {TOOLS.map((t) => {
              const Icon = t.icon
              return (
                <button key={t.id} type="button" onClick={() => setTool(t.id)} className={toolBtn(t.id)} title={t.title}>
                  <Icon className="h-4 w-4" />
                </button>
              )
            })}
            <div className="mx-2 h-5 w-px bg-black/10" />
            <button
              type="button"
              onClick={deleteSelected}
              disabled={!selectedId && !selectedStamp}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-50 disabled:opacity-30"
              title="Удалить выбранное (Del)"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setFitSignal((n) => n + 1)} className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-black/8" title="Вписать чертёж">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
            </button>
            <span className="ml-auto text-[11px] text-[#86868B]">
              Слой: <b className="text-[#1D1D1F]">{activeLayer}</b>
            </span>
          </div>
          <div className="min-h-0 flex-1">
            <CadView
              doc={doc}
              stamps={stamps}
              selectedId={selectedId}
              selectedStamp={selectedStamp}
              tool={tool}
              activeLayer={activeLayer}
              onSelect={setSelectedId}
              onSelectStamp={setSelectedStamp}
              onAddEntity={addEntity}
              onStampPlace={placeStamp}
              onStampDrag={dragStamp}
              fitSignal={fitSignal}
              onDraftChange={() => {}}
            />
          </div>
        </div>

        {/* правая колонка: штамп + объёмы/материалы */}
        <aside className="w-72 shrink-0 overflow-y-auto border-l border-black/10 bg-white p-3">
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
