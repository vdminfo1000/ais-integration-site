import { useEffect, useRef, useState } from 'react'
import { Check, FileText, Paperclip, Pencil, Plus, Trash2, X } from 'lucide-react'
import {
  cloudObjDelete,
  cloudObjFileUrl,
  cloudObjList,
  cloudObjSave,
  type ObjFields,
  type ObjKind,
  type ObjRecord,
} from './api'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const JOURNALS = [
  'Общий журнал работ',
  'Журнал бетонных работ',
  'Журнал сварочных работ',
  'Журнал монтажных работ',
  'Журнал антикоррозионной защиты',
  'Журнал гидроизоляционных работ',
  'Журнал авторского надзора',
  'Специальный журнал',
]

const STOCK_STATE_TITLES: Record<string, string> = {
  delivered: 'Поставлен',
  planned: 'Планируется',
}

const TITLES: Record<ObjKind, { title: string; add: string; empty: string }> = {
  vor: {
    title: 'ВОР — ведомость объёмов работ',
    add: 'Добавить работу',
    empty: 'Записей нет — добавьте наименования работ и их объёмы',
  },
  vom: {
    title: 'ВОМ — ведомость материалов',
    add: 'Добавить материал',
    empty: 'Записей нет — добавьте материалы и их объёмы',
  },
  journal: {
    title: 'Журналы работ',
    add: 'Добавить запись',
    empty: 'Записей нет — добавьте записи в журналы',
  },
  stock: {
    title: 'Склад',
    add: 'Добавить материал',
    empty: 'Записей нет — добавьте поставленные или планируемые материалы',
  },
  acts: {
    title: 'Реестр актов',
    add: 'Добавить акт',
    empty: 'Актов нет — добавьте исполнительные акты объекта',
  },
}

const ACT_TYPES = [
  'Акт освидетельствования скрытых работ (АОСР)',
  'Акт освидетельствования ответственных конструкций',
  'Акт освидетельствования геодезической разбивочной основы',
  'Акт освидетельствования участков сетей инженерно-технического обеспечения',
  'Акт промежуточной приёмки ответственных конструкций',
  'Акт испытаний и опрессовок',
  'Акт технической готовности объекта',
  'Акт приёмки материалов (входной контроль)',
]

const EMPTY_FORM: ObjFields = {
  name: '',
  unit: '',
  qty: '',
  note: '',
  journal: '',
  date: '',
  text: '',
  supplier: '',
  doc_section: '',
  state: '',
}

function fmtSize(n: number): string {
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)} МБ`
  if (n >= 1024) return `${Math.round(n / 1024)} КБ`
  return `${n} Б`
}

function fmtDate(d: string): string {
  if (!d) return '—'
  const [y, m, dd] = d.split('-')
  return `${dd}.${m}.${y}`
}

export function ObjPanel({
  companyId,
  projectId,
  kind,
}: {
  companyId: string
  projectId: string
  kind: ObjKind
}) {
  const [items, setItems] = useState<ObjRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState<ObjFields>(EMPTY_FORM)
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const [editId, setEditId] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const cfg = TITLES[kind]

  const load = () => {
    setLoading(true)
    cloudObjList(companyId, projectId, kind)
      .then((r) => setItems(r.items))
      .catch(() => setError('Не удалось загрузить'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    setItems([])
    setAddOpen(false)
    setEditId('')
    setForm(EMPTY_FORM)
    setFiles([])
    setError(null)
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, projectId, kind])

  const set = (k: keyof ObjFields, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const resetForm = () => {
    setForm(EMPTY_FORM)
    setFiles([])
    setEditId('')
    setAddOpen(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const submit = async () => {
    setSaving(true)
    setError(null)
    try {
      await cloudObjSave(companyId, projectId, kind, form, editId, files)
      resetForm()
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (r: ObjRecord) => {
    setEditId(r.id)
    setForm({
      name: r.name,
      unit: r.unit,
      qty: r.qty,
      note: r.note,
      journal: r.journal,
      date: r.date,
      text: r.text,
      supplier: r.supplier,
      doc_section: r.doc_section,
      state: r.state,
    })
    setFiles([])
    setAddOpen(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const del = async (r: ObjRecord) => {
    if (!window.confirm(`Удалить запись «${r.name || r.journal}»?`)) return
    try {
      await cloudObjDelete(r.id)
      setItems((l) => l.filter((x) => x.id !== r.id))
    } catch {
      setError('Не удалось удалить')
    }
  }

  /* форма создания/редактирования по виду раздела */
  const recordForm = (
    <div className="border-b border-black/10 bg-[#0071E3]/5 px-5 py-3">
      <div className="grid gap-3 md:grid-cols-6">
        <label className="block md:col-span-3">
          <span className="mb-1 block text-xs text-black/50">
            {kind === 'journal'
              ? 'Журнал'
              : kind === 'vom' || kind === 'stock'
                ? 'Наименование материала'
                : kind === 'acts'
                  ? 'Наименование акта'
                  : 'Наименование работы'}
          </span>
          {kind === 'journal' ? (
            <>
              <input
                className={inputCls}
                list="obj-journal-types"
                value={form.journal ?? ''}
                onChange={(e) => set('journal', e.target.value)}
              />
              <datalist id="obj-journal-types">
                {JOURNALS.map((j) => (
                  <option key={j} value={j} />
                ))}
              </datalist>
            </>
          ) : (
            <input
              className={inputCls}
              value={form.name ?? ''}
              onChange={(e) => set('name', e.target.value)}
            />
          )}
        </label>
        {kind === 'acts' && (
          <>
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-black/50">Тип акта</span>
              <input
                className={inputCls}
                list="obj-act-types"
                value={form.journal ?? ''}
                onChange={(e) => set('journal', e.target.value)}
              />
              <datalist id="obj-act-types">
                {ACT_TYPES.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
            <label className="block md:col-span-1">
              <span className="mb-1 block text-xs text-black/50">Дата</span>
              <input
                type="date"
                className={inputCls}
                value={form.date ?? ''}
                onChange={(e) => set('date', e.target.value)}
              />
            </label>
            <label className="block md:col-span-3">
              <span className="mb-1 block text-xs text-black/50">
                Выполненные работы / участок
              </span>
              <input
                className={inputCls}
                value={form.doc_section ?? ''}
                onChange={(e) => set('doc_section', e.target.value)}
                placeholder="напр. устройство фундаментов · оси 1–5, А–Б"
              />
            </label>
          </>
        )}
        {kind !== 'journal' && kind !== 'acts' && (
          <>
            <label className="block md:col-span-1">
              <span className="mb-1 block text-xs text-black/50">Ед. изм.</span>
              <input
                className={inputCls}
                value={form.unit ?? ''}
                onChange={(e) => set('unit', e.target.value)}
                placeholder="м², м³, шт"
              />
            </label>
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-black/50">
                {kind === 'vom' || kind === 'stock' ? 'Кол-во / объём' : 'Объём работ'}
              </span>
              <input
                className={inputCls}
                value={form.qty ?? ''}
                onChange={(e) => set('qty', e.target.value)}
              />
            </label>
          </>
        )}
        {kind === 'journal' && (
          <>
            <label className="block md:col-span-1">
              <span className="mb-1 block text-xs text-black/50">Дата</span>
              <input
                type="date"
                className={inputCls}
                value={form.date ?? ''}
                onChange={(e) => set('date', e.target.value)}
              />
            </label>
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-black/50">Запись</span>
              <input
                className={inputCls}
                value={form.text ?? ''}
                onChange={(e) => set('text', e.target.value)}
                placeholder="Содержание записи"
              />
            </label>
          </>
        )}
        {kind === 'stock' && (
          <>
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-black/50">Поставщик</span>
              <input
                className={inputCls}
                value={form.supplier ?? ''}
                onChange={(e) => set('supplier', e.target.value)}
              />
            </label>
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-black/50">
                Раздел РД / для каких работ
              </span>
              <input
                className={inputCls}
                value={form.doc_section ?? ''}
                onChange={(e) => set('doc_section', e.target.value)}
                placeholder="напр. КР-1 · фундаменты"
              />
            </label>
            <label className="block md:col-span-1">
              <span className="mb-1 block text-xs text-black/50">Статус</span>
              <select
                className={inputCls}
                value={form.state ?? ''}
                onChange={(e) => set('state', e.target.value)}
              >
                <option value="">—</option>
                {Object.entries(STOCK_STATE_TITLES).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="block md:col-span-1">
              <span className="mb-1 block text-xs text-black/50">Дата</span>
              <input
                type="date"
                className={inputCls}
                value={form.date ?? ''}
                onChange={(e) => set('date', e.target.value)}
              />
            </label>
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-black/50">
                Сертификаты / паспорта
              </span>
              <input
                ref={fileRef}
                type="file"
                multiple
                className="w-full text-sm"
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              />
            </label>
          </>
        )}
        {(kind === 'vor' || kind === 'vom' || kind === 'stock' || kind === 'acts') && (
          <label className="block md:col-span-4">
            <span className="mb-1 block text-xs text-black/50">Примечание</span>
            <input
              className={inputCls}
              value={form.note ?? ''}
              onChange={(e) => set('note', e.target.value)}
            />
          </label>
        )}
        <div className="flex items-end gap-2 md:col-span-2">
          <button
            onClick={submit}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0062c4] disabled:opacity-50"
          >
            <Check className="h-4 w-4" /> {saving ? 'Сохранение…' : 'Сохранить'}
          </button>
          <button
            onClick={resetForm}
            className="rounded-xl border border-black/10 px-3 py-2 text-sm text-black/60 transition-colors hover:bg-black/5"
          >
            Отмена
          </button>
        </div>
      </div>
    </div>
  )

  /* заголовок и колонки таблицы по виду */
  const head =
    kind === 'journal' ? (
      <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wider text-black/40">
        <th className="px-5 py-3 font-medium">Дата</th>
        <th className="px-5 py-3 font-medium">Журнал</th>
        <th className="px-5 py-3 font-medium">Запись</th>
        <th className="px-5 py-3 font-medium">Автор</th>
        <th className="w-24 px-5 py-3" />
      </tr>
    ) : kind === 'acts' ? (
      <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wider text-black/40">
        <th className="px-5 py-3 font-medium">Наименование акта</th>
        <th className="px-5 py-3 font-medium">Тип акта</th>
        <th className="px-5 py-3 font-medium">Работы / участок</th>
        <th className="px-5 py-3 font-medium">Дата</th>
        <th className="px-5 py-3 font-medium">Примечание</th>
        <th className="w-24 px-5 py-3" />
      </tr>
    ) : kind === 'stock' ? (
      <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wider text-black/40">
        <th className="px-5 py-3 font-medium">Материал</th>
        <th className="px-5 py-3 font-medium">Кол-во</th>
        <th className="px-5 py-3 font-medium">Поставщик</th>
        <th className="px-5 py-3 font-medium">Раздел РД / работы</th>
        <th className="px-5 py-3 font-medium">Статус</th>
        <th className="px-5 py-3 font-medium">Документы</th>
        <th className="px-5 py-3 font-medium">Дата</th>
        <th className="w-24 px-5 py-3" />
      </tr>
    ) : (
      <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wider text-black/40">
        <th className="px-5 py-3 font-medium">
          {kind === 'vor' ? 'Наименование работы' : 'Наименование материала'}
        </th>
        <th className="px-5 py-3 font-medium">Ед. изм.</th>
        <th className="px-5 py-3 font-medium">Объём</th>
        <th className="px-5 py-3 font-medium">Примечание</th>
        <th className="px-5 py-3 font-medium">Автор</th>
        <th className="w-24 px-5 py-3" />
      </tr>
    )

  const row = (r: ObjRecord) => (
    <>
      {kind === 'journal' ? (
        <>
          <td className="whitespace-nowrap px-5 py-3 text-sm text-black/70">{fmtDate(r.date)}</td>
          <td className="px-5 py-3 text-sm font-medium text-black/85">{r.journal}</td>
          <td className="px-5 py-3 text-sm text-black/80">{r.text}</td>
          <td className="whitespace-nowrap px-5 py-3 text-sm text-black/50">{r.by}</td>
        </>
      ) : kind === 'acts' ? (
        <>
          <td className="px-5 py-3 text-sm font-medium text-black/85">{r.name}</td>
          <td className="px-5 py-3 text-sm text-black/70">{r.journal || '—'}</td>
          <td className="px-5 py-3 text-sm text-black/70">{r.doc_section || '—'}</td>
          <td className="whitespace-nowrap px-5 py-3 text-sm text-black/70">{fmtDate(r.date)}</td>
          <td className="px-5 py-3 text-sm text-black/50">{r.note || '—'}</td>
        </>
      ) : kind === 'stock' ? (
        <>
          <td className="px-5 py-3 text-sm font-medium text-black/85">{r.name}</td>
          <td className="whitespace-nowrap px-5 py-3 text-sm text-black/70">
            {r.qty}
            {r.unit ? ` ${r.unit}` : ''}
          </td>
          <td className="px-5 py-3 text-sm text-black/70">{r.supplier || '—'}</td>
          <td className="px-5 py-3 text-sm text-black/70">{r.doc_section || '—'}</td>
          <td className="px-5 py-3">
            {r.state ? (
              <span
                className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  r.state === 'delivered'
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {STOCK_STATE_TITLES[r.state] ?? r.state}
              </span>
            ) : (
              '—'
            )}
          </td>
          <td className="px-5 py-3">
            {r.files.length === 0 ? (
              <span className="text-xs text-black/35">—</span>
            ) : (
              <div className="flex flex-col gap-0.5">
                {r.files.map((f) => (
                  <a
                    key={f.id}
                    href={cloudObjFileUrl(r.id, f.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#0071E3] hover:underline"
                    title={`${f.name} (${fmtSize(f.size)})`}
                  >
                    <FileText className="h-3 w-3 shrink-0" />
                    <span className="max-w-40 truncate">{f.name}</span>
                  </a>
                ))}
              </div>
            )}
          </td>
          <td className="whitespace-nowrap px-5 py-3 text-sm text-black/50">{fmtDate(r.date)}</td>
        </>
      ) : (
        <>
          <td className="px-5 py-3 text-sm font-medium text-black/85">{r.name}</td>
          <td className="whitespace-nowrap px-5 py-3 text-sm text-black/70">{r.unit || '—'}</td>
          <td className="whitespace-nowrap px-5 py-3 text-sm text-black/70">{r.qty || '—'}</td>
          <td className="px-5 py-3 text-sm text-black/50">{r.note || '—'}</td>
          <td className="whitespace-nowrap px-5 py-3 text-sm text-black/50">{r.by}</td>
        </>
      )}
      <td className="px-5 py-3">
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => startEdit(r)}
            title="Редактировать"
            className="rounded-lg p-1.5 text-black/45 transition-colors hover:bg-black/5 hover:text-black/80"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={() => del(r)}
            title="Удалить"
            className="rounded-lg p-1.5 text-black/45 transition-colors hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </td>
    </>
  )

  return (
    <section className="overflow-hidden rounded-2xl border border-black/10 bg-white">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <h3 className="text-sm font-semibold text-black/85">{cfg.title}</h3>
        {!addOpen && !editId && (
          <button
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0062c4]"
          >
            <Plus className="h-4 w-4" /> {cfg.add}
          </button>
        )}
      </div>
      {error && <div className="px-5 pb-2 text-sm text-red-600">{error}</div>}
      {addOpen && recordForm}
      {loading ? (
        <div className="px-5 py-8 text-center text-sm text-black/40">Загрузка…</div>
      ) : items.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-black/40">
          <Paperclip className="mx-auto mb-2 h-6 w-6 text-black/20" />
          {cfg.empty}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead>{head}</thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className="border-b border-black/5 last:border-0 hover:bg-black/[0.015]">
                  {editId === r.id ? (
                    <td colSpan={8} className="p-0">
                      {recordForm}
                    </td>
                  ) : (
                    row(r)
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
