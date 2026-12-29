import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronRight,
  Download,
  FileText,
  Folder,
  FolderPlus,
  Home,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  cloudFsDelete,
  cloudFsFileUrl,
  cloudFsList,
  cloudFsMkdir,
  cloudFsUpdate,
  cloudFsUpload,
  type FsItem,
  type FsSection,
} from './api'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const DOC_TYPES = [
  'Договор',
  'Приложение',
  'Акт',
  'Предписание',
  'Счёт',
  'Письмо',
  'Протокол',
  'Спецификация',
  'Прочее',
]

const STATUS_CLS: Record<string, string> = {
  'Подписан': 'bg-green-50 text-green-700',
  'Действует': 'bg-green-50 text-green-700',
  'Закрыто': 'bg-black/5 text-[#86868B]',
  'На подписании': 'bg-amber-50 text-amber-600',
  'Черновик': 'bg-amber-50 text-amber-600',
  'Отменён': 'bg-red-50 text-red-600',
}

function fmtSize(n: number): string {
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)} МБ`
  if (n >= 1024) return `${Math.round(n / 1024)} КБ`
  return `${n} Б`
}

function fmtDocDate(d: string): string {
  if (!d) return '—'
  const [y, m, dd] = d.split('-')
  return `${dd}.${m}.${y}`
}

export function FsPanel({
  companyId,
  section,
  projectId = '',
  stage = '',
}: {
  companyId: string
  section: FsSection
  projectId?: string
  stage?: string
}) {
  const [items, setItems] = useState<FsItem[] | null>(null)
  const [statuses, setStatuses] = useState<string[]>([])
  const [cwd, setCwd] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [mkOpen, setMkOpen] = useState(false)
  const [mkName, setMkName] = useState('')
  const [upOpen, setUpOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [edit, setEdit] = useState({ name: '', doc_type: '', status: '', doc_date: '', vpr: false, izm: '' })
  const [doc, setDoc] = useState({ name: '', doc_type: '', status: '', doc_date: '', vpr: false, izm: '' })
  const [docFile, setDocFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const docFileRef = useRef<HTMLInputElement | null>(null)
  const isDocs = section !== 'files'
  const isProjDocs = section === 'documentation'
  const sectionTitle = section === 'files' ? 'Файлы моделей' : section === 'documents' ? 'Документы' : 'Документация'
  const today = new Date().toISOString().slice(0, 10)

  const load = () => {
    cloudFsList(companyId, section, projectId, stage)
      .then((r) => {
        setItems(r.items)
        setStatuses(r.doc_statuses)
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Ошибка загрузки'))
  }

  useEffect(() => {
    setItems(null)
    setCwd('')
    setErr('')
    setMkOpen(false)
    setUpOpen(false)
    setEditId(null)
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, section, projectId, stage])

  const byId = useMemo(() => {
    const m = new Map<string, FsItem>()
    for (const i of items ?? []) m.set(i.id, i)
    return m
  }, [items])

  const path = useMemo(() => {
    const p: FsItem[] = []
    let cur = cwd
    let guard = 0
    while (cur && guard++ < 20) {
      const it = byId.get(cur)
      if (!it) break
      p.unshift(it)
      cur = it.parent
    }
    return p
  }, [cwd, byId])

  const children = useMemo(() => {
    const list = (items ?? []).filter((i) => i.parent === cwd)
    return [...list.filter((i) => i.kind === 'folder'), ...list.filter((i) => i.kind === 'file')]
  }, [items, cwd])

  const run = (fn: () => Promise<unknown>) => {
    setErr('')
    setBusy(true)
    fn()
      .then(load)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Ошибка'))
      .finally(() => setBusy(false))
  }

  const mkdir = () => {
    const name = mkName.trim()
    if (!name) return
    run(async () => {
      await cloudFsMkdir(companyId, section, cwd, name, projectId, stage)
      setMkName('')
      setMkOpen(false)
    })
  }

  const uploadFile = (f: File) => {
    run(async () => {
      await cloudFsUpload(companyId, section, cwd, f, {}, projectId, stage)
    })
  }

  const uploadDoc = () => {
    if (!docFile) return
    run(async () => {
      await cloudFsUpload(companyId, section, cwd, docFile, {
        name: doc.name.trim() || docFile.name,
        doc_type: doc.doc_type,
        status: doc.status,
        doc_date: doc.doc_date,
        vpr: doc.vpr,
        izm: doc.izm,
      }, projectId, stage)
      setDoc({ name: '', doc_type: '', status: '', doc_date: '', vpr: false, izm: '' })
      setDocFile(null)
      setUpOpen(false)
    })
  }

  const saveEdit = () => {
    if (!editId) return
    run(async () => {
      await cloudFsUpdate(editId, {
        name: edit.name.trim(),
        doc_type: edit.doc_type,
        status: edit.status,
        doc_date: edit.doc_date,
        vpr: edit.vpr,
        izm: edit.izm,
      })
      setEditId(null)
    })
  }

  const remove = (it: FsItem) => {
    const what = it.kind === 'folder' ? `папку «${it.name}» со всем содержимым` : `«${it.name}»`
    if (!window.confirm(`Удалить ${what}?`)) return
    run(() => cloudFsDelete(it.id))
  }

  const openEdit = (it: FsItem) => {
    setEditId(it.id)
    setEdit({ name: it.name, doc_type: it.doc_type, status: it.status, doc_date: it.doc_date, vpr: it.vpr, izm: it.izm })
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{sectionTitle}</h2>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => {
              setMkOpen(!mkOpen)
              setUpOpen(false)
            }}
            className="flex items-center gap-1.5 rounded-xl bg-black/5 px-3.5 py-2 text-sm font-medium transition-colors hover:bg-black/10"
          >
            <FolderPlus className="h-4 w-4" />
            Новая папка
          </button>
          <button
            type="button"
            onClick={() => {
              if (isDocs) {
                setUpOpen(!upOpen)
                setMkOpen(false)
                if (!doc.doc_date) setDoc((d) => ({ ...d, doc_date: today }))
              } else {
                fileRef.current?.click()
              }
            }}
            className="flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0077ED]"
          >
            <Upload className="h-4 w-4" />
            {isDocs ? 'Загрузить документ' : 'Загрузить файл'}
          </button>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) uploadFile(f)
              e.target.value = ''
            }}
          />
        </div>
      </div>

      {/* путь */}
      <div className="mb-4 flex flex-wrap items-center gap-1 text-sm">
        <button
          type="button"
          onClick={() => setCwd('')}
          className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition-colors ${cwd === '' ? 'text-[#1D1D1F]' : 'text-[#0071E3] hover:bg-black/5'}`}
        >
          <Home className="h-3.5 w-3.5" />
          Корень
        </button>
        {path.map((p) => (
          <span key={p.id} className="flex items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 text-[#C4C4C7]" />
            <button
              type="button"
              onClick={() => setCwd(p.id)}
              className={`rounded-lg px-2 py-1 font-medium transition-colors ${p.id === cwd ? 'text-[#1D1D1F]' : 'text-[#0071E3] hover:bg-black/5'}`}
            >
              {p.name}
            </button>
          </span>
        ))}
      </div>

      {err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{err}</div>}

      {mkOpen && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-black/10 bg-white p-4">
          <FolderPlus className="h-4 w-4 shrink-0 text-[#86868B]" />
          <input
            className={inputCls}
            placeholder="Название папки"
            value={mkName}
            autoFocus
            onChange={(e) => setMkName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && mkdir()}
          />
          <button
            type="button"
            onClick={mkdir}
            disabled={busy || !mkName.trim()}
            className="shrink-0 rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0077ED] disabled:opacity-40"
          >
            Создать
          </button>
          <button
            type="button"
            onClick={() => setMkOpen(false)}
            className="shrink-0 rounded-xl p-2 text-[#86868B] transition-colors hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {isDocs && upOpen && (
        <div className="mb-4 rounded-2xl border border-black/10 bg-white p-5">
          <div className="mb-3 text-sm font-semibold">Новый документ</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="mb-1 block text-xs text-[#86868B]">Файл</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => docFileRef.current?.click()}
                  className="rounded-xl bg-black/5 px-3.5 py-2 text-sm font-medium transition-colors hover:bg-black/10"
                >
                  Выбрать файл…
                </button>
                <span className="min-w-0 truncate text-sm text-[#6E6E73]">
                  {docFile ? `${docFile.name} · ${fmtSize(docFile.size)}` : 'не выбран'}
                </span>
                <input
                  ref={docFileRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null
                    setDocFile(f)
                    if (f && !doc.name) setDoc((d) => ({ ...d, name: f.name.replace(/\.[^.]+$/, '') }))
                  }}
                />
              </div>
            </label>
            <label className="sm:col-span-2">
              <span className="mb-1 block text-xs text-[#86868B]">Наименование</span>
              <input className={inputCls} value={doc.name} onChange={(e) => setDoc((d) => ({ ...d, name: e.target.value }))} placeholder="Наименование документа" />
            </label>
            <label>
              <span className="mb-1 block text-xs text-[#86868B]">Тип</span>
              <input className={inputCls} list="fs-doc-types" value={doc.doc_type} onChange={(e) => setDoc((d) => ({ ...d, doc_type: e.target.value }))} placeholder="Договор, акт, …" />
              <datalist id="fs-doc-types">
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
            <label>
              <span className="mb-1 block text-xs text-[#86868B]">Статус</span>
              <select className={inputCls} value={doc.status} onChange={(e) => setDoc((d) => ({ ...d, status: e.target.value }))}>
                <option value="">—</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-1 block text-xs text-[#86868B]">Дата</span>
              <input className={inputCls} type="date" value={doc.doc_date} onChange={(e) => setDoc((d) => ({ ...d, doc_date: e.target.value }))} />
            </label>
            {isProjDocs && (
              <>
                <label>
                  <span className="mb-1 block text-xs text-[#86868B]">Изм. №</span>
                  <input
                    className={inputCls}
                    value={doc.izm}
                    onChange={(e) => setDoc((d) => ({ ...d, izm: e.target.value }))}
                    placeholder="Текущее изменение"
                  />
                </label>
                <label className="flex cursor-pointer items-center gap-2 pt-6">
                  <input
                    type="checkbox"
                    checked={doc.vpr}
                    onChange={(e) => setDoc((d) => ({ ...d, vpr: e.target.checked }))}
                    className="h-4 w-4 accent-[#0071E3]"
                  />
                  <span className="text-sm">Выдан в производство работ (ВПР)</span>
                </label>
              </>
            )}
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={uploadDoc}
              disabled={busy || !docFile}
              className="rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0077ED] disabled:opacity-40"
            >
              Загрузить
            </button>
            <button
              type="button"
              onClick={() => setUpOpen(false)}
              className="rounded-xl bg-black/5 px-4 py-2 text-sm font-medium transition-colors hover:bg-black/10"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
        {items === null ? (
          <div className="px-4 py-6 text-sm text-[#86868B]">Загрузка…</div>
        ) : children.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-[#86868B]">
            Пусто — создайте папку или загрузите {isDocs ? 'документ' : 'файл'}
          </div>
        ) : isDocs ? (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 bg-[#FAFAFC] text-xs text-[#6E6E73]">
                <th className="px-4 py-3 font-medium">Наименование</th>
                <th className="px-4 py-3 font-medium">Тип</th>
                {isProjDocs && <th className="px-4 py-3 font-medium">ВПР</th>}
                {isProjDocs && <th className="px-4 py-3 font-medium">Изм</th>}
                <th className="px-4 py-3 font-medium">Статус</th>
                <th className="px-4 py-3 font-medium">Дата</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Размер</th>
                <th className="px-4 py-3 text-right font-medium" />
              </tr>
            </thead>
            <tbody>
              {children.map((it) =>
                it.kind === 'folder' ? (
                  <tr key={it.id} className="border-b border-black/5 last:border-0">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setCwd(it.id)} className="flex items-center gap-2 font-medium text-[#0071E3]">
                        <Folder className="h-4 w-4 shrink-0" />
                        {it.name}
                      </button>
                    </td>
                    <td colSpan={isProjDocs ? 5 : 3} className="px-4 py-3 text-xs text-[#86868B]">
                      Папка
                    </td>
                    <td className="hidden px-4 py-3 text-[#6E6E73] sm:table-cell">—</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => openEdit(it)} className="rounded-lg p-1.5 text-[#86868B] transition-colors hover:bg-black/5" title="Переименовать">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => remove(it)} className="rounded-lg p-1.5 text-red-400 transition-colors hover:bg-red-50" title="Удалить">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ) : editId === it.id ? (
                  <tr key={it.id} className="border-b border-black/5 bg-[#FAFAFC] last:border-0">
                    <td className="px-2 py-2" colSpan={6}>
                      <div className="flex flex-wrap items-center gap-2">
                        <input className={`${inputCls} min-w-[180px] flex-1`} value={edit.name} onChange={(e) => setEdit((d) => ({ ...d, name: e.target.value }))} placeholder="Наименование" />
                        <input className={`${inputCls} w-36`} list="fs-doc-types" value={edit.doc_type} onChange={(e) => setEdit((d) => ({ ...d, doc_type: e.target.value }))} placeholder="Тип" />
                        <select className={`${inputCls} w-40`} value={edit.status} onChange={(e) => setEdit((d) => ({ ...d, status: e.target.value }))}>
                          <option value="">—</option>
                          {statuses.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <input className={`${inputCls} w-36`} type="date" value={edit.doc_date} onChange={(e) => setEdit((d) => ({ ...d, doc_date: e.target.value }))} />
                        {isProjDocs && (
                          <>
                            <input className={`${inputCls} w-20`} value={edit.izm} onChange={(e) => setEdit((d) => ({ ...d, izm: e.target.value }))} placeholder="Изм" title="Изменение" />
                            <label className="flex cursor-pointer items-center gap-1.5 px-1 text-xs text-[#6E6E73]" title="Выдан в производство работ">
                              <input type="checkbox" checked={edit.vpr} onChange={(e) => setEdit((d) => ({ ...d, vpr: e.target.checked }))} className="h-4 w-4 accent-[#0071E3]" />
                              ВПР
                            </label>
                          </>
                        )}
                        <button type="button" onClick={saveEdit} disabled={busy} className="rounded-lg bg-[#0071E3] p-2 text-white transition-colors hover:bg-[#0077ED] disabled:opacity-40" title="Сохранить">
                          <Check className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setEditId(null)} className="rounded-lg p-2 text-[#86868B] transition-colors hover:bg-black/5" title="Отмена">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={it.id} className="border-b border-black/5 last:border-0">
                    <td className="px-4 py-3">
                      <a href={cloudFsFileUrl(it.id)} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-[#0071E3]">
                        <FileText className="h-4 w-4 shrink-0" />
                        {it.name}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-[#6E6E73]">{it.doc_type || '—'}</td>
                    {isProjDocs && (
                      <td className="px-4 py-3">
                        {it.vpr ? (
                          <span className="rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-medium text-green-700">ВПР</span>
                        ) : (
                          <span className="text-[#C4C4C7]">—</span>
                        )}
                      </td>
                    )}
                    {isProjDocs && <td className="px-4 py-3 text-[#6E6E73]">{it.izm || '—'}</td>}
                    <td className="px-4 py-3">
                      {it.status ? (
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_CLS[it.status] ?? 'bg-amber-50 text-amber-600'}`}>
                          {it.status}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#6E6E73]">{fmtDocDate(it.doc_date)}</td>
                    <td className="hidden px-4 py-3 text-[#6E6E73] sm:table-cell">{fmtSize(it.size)}</td>
                    <td className="px-4 py-3 text-right">
                      <a href={cloudFsFileUrl(it.id)} download={it.name} className="inline-block rounded-lg p-1.5 text-[#86868B] transition-colors hover:bg-black/5" title="Скачать">
                        <Download className="h-4 w-4" />
                      </a>
                      <button type="button" onClick={() => openEdit(it)} className="rounded-lg p-1.5 text-[#86868B] transition-colors hover:bg-black/5" title="Изменить">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => remove(it)} className="rounded-lg p-1.5 text-red-400 transition-colors hover:bg-red-50" title="Удалить">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 bg-[#FAFAFC] text-xs text-[#6E6E73]">
                <th className="px-4 py-3 font-medium">Файл</th>
                <th className="px-4 py-3 font-medium">Размер</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Загрузил</th>
                <th className="px-4 py-3 font-medium">Дата</th>
                <th className="px-4 py-3 text-right font-medium" />
              </tr>
            </thead>
            <tbody>
              {children.map((it) =>
                it.kind === 'folder' ? (
                  <tr key={it.id} className="border-b border-black/5 last:border-0">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setCwd(it.id)} className="flex items-center gap-2 font-medium text-[#0071E3]">
                        <Folder className="h-4 w-4 shrink-0" />
                        {it.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#86868B]">Папка</td>
                    <td className="hidden px-4 py-3 text-[#6E6E73] sm:table-cell">{it.by}</td>
                    <td className="px-4 py-3 text-[#6E6E73]">{new Date(it.ts * 1000).toLocaleDateString('ru-RU')}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => openEdit(it)} className="rounded-lg p-1.5 text-[#86868B] transition-colors hover:bg-black/5" title="Переименовать">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => remove(it)} className="rounded-lg p-1.5 text-red-400 transition-colors hover:bg-red-50" title="Удалить">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ) : editId === it.id ? (
                  <tr key={it.id} className="border-b border-black/5 bg-[#FAFAFC] last:border-0">
                    <td className="px-2 py-2" colSpan={5}>
                      <div className="flex items-center gap-2">
                        <input className={`${inputCls} flex-1`} value={edit.name} onChange={(e) => setEdit((d) => ({ ...d, name: e.target.value }))} />
                        <button type="button" onClick={saveEdit} disabled={busy} className="rounded-lg bg-[#0071E3] p-2 text-white transition-colors hover:bg-[#0077ED] disabled:opacity-40" title="Сохранить">
                          <Check className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setEditId(null)} className="rounded-lg p-2 text-[#86868B] transition-colors hover:bg-black/5" title="Отмена">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={it.id} className="border-b border-black/5 last:border-0">
                    <td className="px-4 py-3">
                      <a href={cloudFsFileUrl(it.id)} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-[#0071E3]">
                        <FileText className="h-4 w-4 shrink-0" />
                        {it.name}
                      </a>
                    </td>
                    <td className="px-4 py-3 text-[#6E6E73]">{fmtSize(it.size)}</td>
                    <td className="hidden px-4 py-3 text-[#6E6E73] sm:table-cell">{it.by}</td>
                    <td className="px-4 py-3 text-[#6E6E73]">{new Date(it.ts * 1000).toLocaleDateString('ru-RU')}</td>
                    <td className="px-4 py-3 text-right">
                      <a href={cloudFsFileUrl(it.id)} download={it.name} className="inline-block rounded-lg p-1.5 text-[#86868B] transition-colors hover:bg-black/5" title="Скачать">
                        <Download className="h-4 w-4" />
                      </a>
                      <button type="button" onClick={() => openEdit(it)} className="rounded-lg p-1.5 text-[#86868B] transition-colors hover:bg-black/5" title="Переименовать">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => remove(it)} className="rounded-lg p-1.5 text-red-400 transition-colors hover:bg-red-50" title="Удалить">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
