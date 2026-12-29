import { useEffect, useRef, useState } from 'react'
import { Check, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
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

const fmtDate = (iso: string) =>
  iso ? new Date(iso + 'T00:00:00').toLocaleDateString('ru-RU') : '—'
const fmtSize = (n: number) =>
  n > 1048576 ? `${(n / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`

/* цвет бейджа статуса */
const STATE_CLS: Record<string, string> = {
  issued: 'bg-[#0071E3]/10 text-[#0071E3]',
  in_progress: 'bg-amber-100 text-amber-700',
  scanned: 'bg-amber-100 text-amber-700',
  processed: 'bg-amber-100 text-amber-700',
  expiring: 'bg-amber-100 text-amber-700',
  resolved: 'bg-emerald-100 text-emerald-700',
  documented: 'bg-emerald-100 text-emerald-700',
  valid: 'bg-emerald-100 text-emerald-700',
  closed: 'bg-emerald-100 text-emerald-700',
  expired: 'bg-black/5 text-black/50',
}

type FieldKey = keyof ObjFields
type FieldDef = {
  key: FieldKey | 'files'
  label: string
  span?: number
  type?: 'text' | 'date' | 'select' | 'files'
  options?: Record<string, string>
  list?: string[]
  placeholder?: string
}
type SubDef = {
  id: string
  kind: ObjKind
  title: string
  addTitle: string
  empty: string
  nameLabel: string
  fields: FieldDef[]
  cols: { label: string; key: string; type?: 'date' | 'state' | 'files' | 'qty' }[]
}

const SK_STATES = { issued: 'Выдано', in_progress: 'На устранении', resolved: 'Устранено' }
const DC_STATES = { scanned: 'Отсканировано', processed: 'Обработано', documented: 'Документы сформированы' }
const PERM_STATES = { valid: 'Действует', expiring: 'Истекает', expired: 'Истёк' }

const OTB_CATEGORIES = [
  'СИЗ',
  'Работы на высоте',
  'Электробезопасность',
  'Пожарная безопасность',
  'Ограждения и знаки',
  'Механизмы и оборудование',
  'Бытовые условия',
]

const SUBS: SubDef[] = [
  {
    id: 'sc',
    kind: 'sc',
    title: 'Стройконтроль',
    addTitle: 'Добавить замечание',
    empty: 'Замечаний нет — добавьте инспекции и предписания строительного контроля',
    nameLabel: 'Предписание / предмет',
    fields: [
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'supplier', label: 'Кем выдано', placeholder: 'инспектор / орган СК' },
      { key: 'doc_section', label: 'Участок / вид работ', placeholder: 'напр. монолитные работы · оси 1–5' },
      { key: 'text', label: 'Содержание замечания', span: 3 },
      { key: 'journal', label: 'Ответственный за устранение' },
      { key: 'state', label: 'Статус', type: 'select', options: SK_STATES },
      { key: 'files', label: 'Фото / документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Предписание', key: 'name' },
      { label: 'Кем выдано', key: 'supplier' },
      { label: 'Участок / работы', key: 'doc_section' },
      { label: 'Замечание', key: 'text' },
      { label: 'Ответственный', key: 'journal' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Файлы', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'an',
    kind: 'an',
    title: 'Авторский надзор',
    addTitle: 'Добавить запись',
    empty: 'Записей нет — добавьте инспекции и записи авторского надзора',
    nameLabel: 'Инспекция / предмет',
    fields: [
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'supplier', label: 'Автор надзора', placeholder: 'кто провёл осмотр' },
      { key: 'doc_section', label: 'Участок / конструктив', placeholder: 'напр. фасад · марка КР' },
      { key: 'text', label: 'Замечание / отклонение от проекта', span: 3 },
      { key: 'journal', label: 'Запись в журнал АН' },
      { key: 'state', label: 'Статус', type: 'select', options: SK_STATES },
      { key: 'files', label: 'Фото / документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Инспекция', key: 'name' },
      { label: 'Автор надзора', key: 'supplier' },
      { label: 'Участок', key: 'doc_section' },
      { label: 'Замечание', key: 'text' },
      { label: 'Запись в журнал АН', key: 'journal' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Файлы', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'otb',
    kind: 'otb',
    title: 'ОТиТБ',
    addTitle: 'Добавить запись',
    empty: 'Записей нет — добавьте мероприятия и нарушения по охране труда и технике безопасности',
    nameLabel: 'Мероприятие / нарушение',
    fields: [
      { key: 'date', label: 'Дата', type: 'date' },
      { key: 'journal', label: 'Категория', list: OTB_CATEGORIES },
      { key: 'supplier', label: 'Проверяющий / служба', placeholder: 'служба ОТ, инспекция' },
      { key: 'doc_section', label: 'Участок', placeholder: 'место / участок работ' },
      { key: 'text', label: 'Описание', span: 3 },
      { key: 'state', label: 'Статус', type: 'select', options: SK_STATES },
      { key: 'files', label: 'Фото / документы', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Мероприятие / нарушение', key: 'name' },
      { label: 'Категория', key: 'journal' },
      { label: 'Проверяющий', key: 'supplier' },
      { label: 'Участок', key: 'doc_section' },
      { label: 'Описание', key: 'text' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Файлы', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'dc',
    kind: 'dc',
    title: 'Цифровой контроль',
    addTitle: 'Добавить сканирование',
    empty: 'Записей нет — добавьте результаты сканирования выполненных объёмов работ',
    nameLabel: 'Объект / участок сканирования',
    fields: [
      { key: 'date', label: 'Дата сканирования', type: 'date' },
      { key: 'doc_section', label: 'Раздел / работы', placeholder: 'напр. АР · перегородки 3 этаж' },
      { key: 'qty', label: 'Объём по скану', placeholder: 'напр. 125' },
      { key: 'unit', label: 'Ед. изм.', placeholder: 'м², м³, шт' },
      { key: 'text', label: 'Отклонение от проекта', span: 3 },
      { key: 'state', label: 'Статус', type: 'select', options: DC_STATES },
      { key: 'files', label: 'Данные сканирования', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'Дата', key: 'date', type: 'date' },
      { label: 'Объект / участок', key: 'name' },
      { label: 'Раздел / работы', key: 'doc_section' },
      { label: 'Объём по скану', key: 'qty', type: 'qty' },
      { label: 'Отклонение от проекта', key: 'text' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Данные', key: 'files', type: 'files' },
    ],
  },
  {
    id: 'perm',
    kind: 'perm',
    title: 'Допуски',
    addTitle: 'Добавить работника',
    empty: 'Записей нет — добавьте работников, их допуски и документы по видам работ',
    nameLabel: 'ФИО работника',
    fields: [
      { key: 'supplier', label: 'Организация', placeholder: 'работодатель' },
      { key: 'journal', label: 'Профессия / должность' },
      { key: 'doc_section', label: 'Вид работ', placeholder: 'напр. электромонтаж, высота' },
      { key: 'unit', label: '№ документа / удостоверения' },
      { key: 'date', label: 'Срок действия', type: 'date' },
      { key: 'state', label: 'Статус', type: 'select', options: PERM_STATES },
      { key: 'files', label: 'Документы / допуски', type: 'files', span: 2 },
      { key: 'note', label: 'Примечание', span: 4 },
    ],
    cols: [
      { label: 'ФИО', key: 'name' },
      { label: 'Организация', key: 'supplier' },
      { label: 'Профессия', key: 'journal' },
      { label: 'Вид работ', key: 'doc_section' },
      { label: '№ документа', key: 'unit' },
      { label: 'Срок действия', key: 'date', type: 'date' },
      { label: 'Статус', key: 'state', type: 'state' },
      { label: 'Документы', key: 'files', type: 'files' },
    ],
  },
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

export function ControlPanel({ companyId, projectId }: { companyId: string; projectId: string }) {
  const [sub, setSub] = useState('sc')
  const cur = SUBS.find((s) => s.id === sub) ?? SUBS[0]
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {SUBS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSub(s.id)}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              sub === s.id ? 'bg-[#0071E3] text-white' : 'bg-white text-[#1D1D1F] hover:bg-black/5'
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>
      <SubTable key={cur.id} cfg={cur} companyId={companyId} projectId={projectId} />
    </div>
  )
}

function SubTable({
  cfg,
  companyId,
  projectId,
}: {
  cfg: SubDef
  companyId: string
  projectId: string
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

  const load = () => {
    setLoading(true)
    cloudObjList(companyId, projectId, cfg.kind)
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
  }, [companyId, projectId, cfg.kind])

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
      await cloudObjSave(companyId, projectId, cfg.kind, form, editId, files)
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
    if (!window.confirm(`Удалить запись «${r.name}»?`)) return
    try {
      await cloudObjDelete(r.id)
      setItems((l) => l.filter((x) => x.id !== r.id))
    } catch {
      setError('Не удалось удалить')
    }
  }

  const cellVal = (r: ObjRecord, key: string): string =>
    String((r as unknown as Record<string, unknown>)[key] ?? '')

  const cell = (r: ObjRecord, c: SubDef['cols'][number]) => {
    if (c.type === 'date') {
      return <span className="whitespace-nowrap text-black/70">{fmtDate(cellVal(r, c.key))}</span>
    }
    if (c.type === 'state') {
      const v = cellVal(r, c.key)
      const titles = cfg.fields.find((f) => f.key === 'state')?.options ?? {}
      return v ? (
        <span
          className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium ${
            STATE_CLS[v] ?? 'bg-[#0071E3]/10 text-[#0071E3]'
          }`}
        >
          {titles[v] ?? v}
        </span>
      ) : (
        <span className="text-black/35">—</span>
      )
    }
    if (c.type === 'files') {
      return r.files.length === 0 ? (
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
      )
    }
    if (c.type === 'qty') {
      return (
        <span className="whitespace-nowrap text-black/70">
          {cellVal(r, 'qty')}
          {r.unit ? ` ${r.unit}` : ''}
        </span>
      )
    }
    const v = cellVal(r, c.key)
    return v ? (
      <span className={c.key === 'name' ? 'font-medium text-black/85' : 'text-black/70'}>{v}</span>
    ) : (
      <span className="text-black/35">—</span>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
      <div className="flex items-center justify-between border-b border-black/10 px-5 py-3">
        <div className="text-sm font-semibold">{cfg.title}</div>
        <button
          type="button"
          onClick={() => {
            setForm(EMPTY_FORM)
            setFiles([])
            setEditId('')
            setAddOpen((v) => !v)
          }}
          className="flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0062c4]"
        >
          <Plus className="h-4 w-4" />
          {cfg.addTitle}
        </button>
      </div>

      {(addOpen || editId) && (
        <div className="border-b border-black/10 bg-[#0071E3]/5 px-5 py-3">
          <div className="grid gap-3 md:grid-cols-6">
            <label className="block md:col-span-2">
              <span className="mb-1 block text-xs text-black/50">{cfg.nameLabel}</span>
              <input
                className={inputCls}
                value={form.name ?? ''}
                onChange={(e) => set('name', e.target.value)}
              />
            </label>
            {cfg.fields.map((f) => (
              <label key={f.key} className={`block md:col-span-${f.span ?? 1}`}>
                <span className="mb-1 block text-xs text-black/50">{f.label}</span>
                {f.type === 'files' ? (
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    className="w-full text-sm"
                    onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                  />
                ) : f.type === 'select' ? (
                  <select
                    className={inputCls}
                    value={(form[f.key as FieldKey] as string) ?? ''}
                    onChange={(e) => set(f.key as FieldKey, e.target.value)}
                  >
                    <option value="">—</option>
                    {Object.entries(f.options ?? {}).map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <input
                      type={f.type === 'date' ? 'date' : 'text'}
                      list={f.list ? `ctl-${f.key}` : undefined}
                      className={inputCls}
                      value={(form[f.key as FieldKey] as string) ?? ''}
                      placeholder={f.placeholder}
                      onChange={(e) => set(f.key as FieldKey, e.target.value)}
                    />
                    {f.list && (
                      <datalist id={`ctl-${f.key}`}>
                        {f.list.map((v) => (
                          <option key={v} value={v} />
                        ))}
                      </datalist>
                    )}
                  </>
                )}
              </label>
            ))}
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
      )}

      {error && <div className="border-b border-red-100 bg-red-50 px-5 py-2.5 text-sm text-red-600">{error}</div>}

      {loading ? (
        <div className="px-5 py-8 text-sm text-black/40">Загрузка…</div>
      ) : items.length === 0 ? (
        <div className="px-5 py-8 text-sm text-black/40">{cfg.empty}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/10 text-left text-xs uppercase tracking-wider text-black/40">
                {cfg.cols.map((c) => (
                  <th key={c.label} className="px-5 py-3 font-medium">
                    {c.label}
                  </th>
                ))}
                <th className="w-24 px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className="border-b border-black/5 last:border-0">
                  {cfg.cols.map((c) => (
                    <td key={c.label} className="max-w-56 truncate px-5 py-3 text-sm">
                      {cell(r, c)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <button
                      type="button"
                      title="Редактировать"
                      onClick={() => startEdit(r)}
                      className="mr-1 inline-flex h-7 w-7 items-center justify-center rounded-lg text-black/40 transition-colors hover:bg-black/5 hover:text-[#0071E3]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Удалить"
                      onClick={() => void del(r)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-black/40 transition-colors hover:bg-black/5 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

