import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Building2, DraftingCompass, FileText } from 'lucide-react'
import { cloudSchemeGet, cloudSchemes, type CloudProject, type SchemeDoc, type SchemeListItem } from './api'
import { dxfToPdf } from './schemePdf'

function fmtDate(ts: number) {
  if (!ts) return '—'
  return new Date(ts * 1000).toLocaleDateString('ru-RU')
}

/* поле метаданных в левой панели просмотра */
function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <div className="text-[10px] font-semibold tracking-wide text-[#86868B] uppercase">
        {label}
      </div>
      <div className="mt-0.5 text-sm text-[#1D1D1F]">{value?.trim() ? value : '—'}</div>
    </div>
  )
}

function Table({ title, rows }: { title: string; rows: { name: string; unit: string; qty: string }[] }) {
  return (
    <div>
      <div className="mb-1 text-[10px] font-semibold tracking-wide text-[#86868B] uppercase">
        {title}
      </div>
      {rows.length === 0 ? (
        <div className="text-sm text-[#86868B]">—</div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-black/10">
          {rows.map((r, i) => (
            <div
              key={i}
              className="flex items-baseline gap-2 border-b border-black/5 px-2.5 py-1.5 text-xs last:border-0 odd:bg-[#FAFAFC]"
            >
              <span className="min-w-0 flex-1">{r.name || '—'}</span>
              <span className="shrink-0 text-[#6E6E73]">
                {r.qty} {r.unit}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function SchemeList({
  companyId,
  project,
}: {
  companyId: string
  project: CloudProject
}) {
  const [list, setList] = useState<SchemeListItem[] | null>(null)
  const [err, setErr] = useState('')
  const [doc, setDoc] = useState<SchemeDoc | null>(null)
  const [pdfUrl, setPdfUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const urlRef = useRef('')

  useEffect(() => {
    setList(null)
    setDoc(null)
    if (!companyId) {
      setList([])
      return
    }
    cloudSchemes(companyId, project.id)
      .then((r) => setList(r.schemes.filter((s) => s.project_id === project.id)))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Ошибка загрузки'))
  }, [companyId, project.id])

  /* освобождение blob-URL при смене/закрытии просмотра */
  const setPdf = (u: string) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = u
    setPdfUrl(u)
  }
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    },
    [],
  )

  const open = async (id: string) => {
    setLoading(true)
    setErr('')
    try {
      const r = await cloudSchemeGet(id)
      const blob = await dxfToPdf(r.scheme.dxf)
      setPdf(URL.createObjectURL(blob))
      setDoc(r.scheme)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не удалось открыть схему')
    } finally {
      setLoading(false)
    }
  }

  /* ---- просмотр: слева метаданные, справа интерактивный PDF ---- */
  if (doc) {
    const stamp = doc.stamps[0]?.fields ?? {}
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            setDoc(null)
            setPdf('')
          }}
          className="mb-4 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#6E6E73] transition-colors hover:bg-black/5"
        >
          <ArrowLeft className="h-4 w-4" />
          К списку схем
        </button>
        <div className="flex gap-4">
          <div className="w-72 shrink-0 space-y-4 rounded-2xl border border-black/10 bg-white p-5">
            <Field label="Название" value={doc.name} />
            <Field label="Шифр проекта" value={stamp.doc} />
            <div>
              <div className="text-[10px] font-semibold tracking-wide text-[#86868B] uppercase">
                Проект
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-sm text-[#0071E3]">
                <Building2 className="h-3.5 w-3.5 shrink-0" />
                #{project.num} {project.name}
              </div>
            </div>
            <Field label="Лист проекта" value={stamp.sheet} />
            <Field label="Наименование работы" value={stamp.object} />
            <Table title="Наименование материалов и объёмов" rows={doc.materials} />
            {doc.volumes.length > 0 && <Table title="Объёмы работ" rows={doc.volumes} />}
            <Field label="Дата" value={stamp.date} />
            <Field label="Разработал" value={stamp.author} />
          </div>
          <div className="min-h-[70vh] min-w-0 flex-1 overflow-hidden rounded-2xl border border-black/10 bg-white">
            {pdfUrl ? (
              <iframe
                src={pdfUrl}
                title={`Схема «${doc.name}» — PDF`}
                className="h-full min-h-[70vh] w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[#86868B]">
                Формируется PDF…
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  /* ---- список схем компании ---- */
  return (
    <div>
      <h2 className="mb-6 text-xl font-semibold tracking-tight">Исполнительные схемы</h2>
      {err && (
        <div className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{err}</div>
      )}
      {loading && <div className="mb-4 text-sm text-[#86868B]">Открываю схему…</div>}
      {list === null ? (
        <div className="text-sm text-[#86868B]">Загрузка…</div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 px-6 py-10 text-center text-sm text-[#86868B]">
          Схем этого объекта пока нет — сохраните схему в объект из «Редактора схем»
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={loading}
              onClick={() => void open(s.id)}
              className="flex items-start gap-3 rounded-2xl border border-black/10 bg-white p-4 text-left transition-colors hover:border-[#0071E3]/40 hover:shadow-sm disabled:opacity-50"
            >
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#0071E3]" />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{s.name}</div>
                <div className="mt-0.5 truncate text-xs text-[#86868B]">
                  {s.fileName || 'Схема'} · {fmtDate(s.updated)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      {list !== null && list.length === 0 && (
        <div className="mt-3 flex items-center gap-1.5 text-xs text-[#86868B]">
          <DraftingCompass className="h-3.5 w-3.5" />
          Схемы создаются и редактируются в разделе «Редактор схем» рабочей среды
        </div>
      )}
    </div>
  )
}
