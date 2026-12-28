import { useEffect, useState, type ReactNode } from 'react'
import { Check, ChevronDown, ChevronRight, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react'
import { cloudObjDelete, cloudObjList, cloudObjSave, type ObjRecord } from './api'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

/* Разделы общего журнала работ по действующей форме —
   приказ Минстроя России от 02.12.2022 № 1026/пр (с 01.09.2023) */
const OZHR_SECTIONS = [
  'Раздел 1. Список инженерно-технического персонала',
  'Раздел 2. Перечень специальных журналов и журналов авторского надзора',
  'Раздел 3. Сведения о выполнении работ',
  'Раздел 4. Сведения о строительном контроле застройщика или технического заказчика',
  'Раздел 5. Перечень исполнительной документации',
  'Раздел 6. Сведения о государственном строительном надзоре',
]
const OZHR_SET = new Set(OZHR_SECTIONS)

/* подсказки содержания записей по разделам ОЖР */
const OZHR_HINTS: Record<string, string> = {
  [OZHR_SECTIONS[0]]:
    'ФИО, должность, дата начала, вид работ, дата окончания',
  [OZHR_SECTIONS[1]]:
    'Наименование журнала, дата выдачи, кому передан',
  [OZHR_SECTIONS[2]]:
    'Условия производства; наименование работ (оси, отметки, этажи); применённые материалы; испытания',
  [OZHR_SECTIONS[3]]:
    'Выявленные недостатки, срок и фактическая дата устранения',
  [OZHR_SECTIONS[4]]:
    'Наименование и реквизиты документа, вид работ, место расположения',
  [OZHR_SECTIONS[5]]:
    'Контрольное (надзорное) мероприятие, выявленное нарушение, срок и дата устранения',
}

/* типовые специальные журналы работ */
const SPEC_TYPES = [
  'Журнал бетонных работ',
  'Журнал сварочных работ',
  'Журнал монтажных работ',
  'Журнал арматурных работ',
  'Журнал земляных работ',
  'Журнал свайных работ',
  'Журнал буронабивных работ',
  'Журнал кирпичной кладки',
  'Журнал антикоррозионных работ',
  'Журнал гидроизоляционных работ',
  'Журнал теплоизоляционных работ',
  'Журнал окрасочных работ',
  'Журнал электромонтажных работ',
  'Журнал сантехнических работ',
  'Журнал авторского надзора',
  'Журнал строительного контроля',
  'Журнал входного контроля материалов',
  'Журнал учёта выдерживания бетона',
  'Журнал испытаний грунтов и оснований',
  'Журнал обследования строительных конструкций',
]

/* приведение старых названий разделов/журналов к действующим разделам ОЖР */
const LEGACY_SECTION: Record<string, string> = {
  'Общий журнал работ': OZHR_SECTIONS[2],
  'Раздел 1. Общие сведения': OZHR_SECTIONS[0],
  'Раздел 2. Сведения о выполнении работ': OZHR_SECTIONS[2],
  'Раздел 3. Перечень инженерно-технического персонала': OZHR_SECTIONS[0],
  'Раздел 4. Перечень специальных журналов ведения работ': OZHR_SECTIONS[1],
  'Раздел 5. Перечень актов освидетельствования скрытых работ': OZHR_SECTIONS[4],
  'Раздел 6. Перечень актов испытаний конструкций и инженерных сетей': OZHR_SECTIONS[4],
  'Раздел 7. Перечень исполнительных геодезических схем': OZHR_SECTIONS[4],
  'Раздел 8. Замечания и предложения лиц, проверяющих строительство': OZHR_SECTIONS[3],
}
const canonName = (j: string) => LEGACY_SECTION[j] ?? j

function fmtDate(d: string): string {
  if (!d) return '—'
  const [y, m, dd] = d.split('-')
  return `${dd}.${m}.${y}`
}

interface EntryForm {
  date: string
  text: string
}

export function JournalPanel({
  companyId,
  projectId,
}: {
  companyId: string
  projectId: string
}) {
  const [items, setItems] = useState<ObjRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sub, setSub] = useState<'ozhr' | 'spec'>('ozhr')
  const [openSections, setOpenSections] = useState<Set<string>>(new Set())
  const [addFor, setAddFor] = useState('')
  const [form, setForm] = useState<EntryForm>({ date: '', text: '' })
  const [editId, setEditId] = useState('')
  const [editForm, setEditForm] = useState<EntryForm>({ date: '', text: '' })
  const [saving, setSaving] = useState(false)
  const [newJournal, setNewJournal] = useState('')
  const [addingJournal, setAddingJournal] = useState(false)

  const load = () => {
    setLoading(true)
    cloudObjList(companyId, projectId, 'journal')
      .then((r) => setItems(r.items.map((i) => ({ ...i, journal: canonName(i.journal) }))))
      .catch(() => setError('Не удалось загрузить'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    setItems([])
    setError(null)
    setAddFor('')
    setEditId('')
    setOpenSections(new Set())
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, projectId])

  const toggle = (name: string) =>
    setOpenSections((s) => {
      const n = new Set(s)
      if (n.has(name)) n.delete(name)
      else n.add(name)
      return n
    })

  const addEntry = async (journal: string) => {
    if (!form.text.trim()) return
    setSaving(true)
    setError(null)
    try {
      await cloudObjSave(companyId, projectId, 'journal', {
        journal,
        date: form.date,
        text: form.text.trim(),
      })
      setForm({ date: '', text: '' })
      setAddFor('')
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  const saveEdit = async (r: ObjRecord) => {
    setSaving(true)
    try {
      await cloudObjSave(companyId, projectId, 'journal', {
        journal: r.journal,
        date: editForm.date,
        text: editForm.text.trim(),
      }, r.id)
      setEditId('')
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  const del = async (r: ObjRecord) => {
    if (!window.confirm('Удалить запись?')) return
    try {
      await cloudObjDelete(r.id)
      setItems((l) => l.filter((x) => x.id !== r.id))
    } catch {
      setError('Не удалось удалить')
    }
  }

  const addJournal = async () => {
    const name = newJournal.trim()
    if (!name) return
    setAddingJournal(true)
    setError(null)
    try {
      await cloudObjSave(companyId, projectId, 'journal', {
        name,
        journal: name,
        state: 'spec_head',
      })
      setNewJournal('')
      setOpenSections((s) => new Set(s).add(name))
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось добавить журнал')
    } finally {
      setAddingJournal(false)
    }
  }

  const delJournal = async (name: string) => {
    if (!window.confirm(`Удалить журнал «${name}» со всеми записями?`)) return
    const ids = items
      .filter((r) => r.journal === name && !OZHR_SET.has(r.journal))
      .map((r) => r.id)
    try {
      await Promise.all(ids.map((id) => cloudObjDelete(id)))
      setItems((l) => l.filter((x) => !ids.includes(x.id)))
    } catch {
      setError('Не удалось удалить журнал')
    }
  }

  /* таблица записей журнала */
  const entryRows = (list: ObjRecord[]) => (
    <table className="w-full">
      <tbody>
        {list.map((r) => (
          <tr key={r.id} className="border-t border-black/5">
            {editId === r.id ? (
              <td colSpan={4} className="px-4 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    className={`${inputCls} w-40`}
                    value={editForm.date}
                    onChange={(e) => setEditForm((f) => ({ ...f, date: e.target.value }))}
                  />
                  <input
                    className={`${inputCls} min-w-52 flex-1`}
                    value={editForm.text}
                    onChange={(e) => setEditForm((f) => ({ ...f, text: e.target.value }))}
                  />
                  <button
                    onClick={() => saveEdit(r)}
                    disabled={saving}
                    className="rounded-lg bg-[#0071E3] p-2 text-white hover:bg-[#0062c4] disabled:opacity-50"
                    title="Сохранить"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setEditId('')}
                    className="rounded-lg border border-black/10 px-3 py-2 text-sm text-black/60 hover:bg-black/5"
                  >
                    Отмена
                  </button>
                </div>
              </td>
            ) : (
              <>
                <td className="w-32 whitespace-nowrap px-4 py-2.5 text-sm text-black/70">
                  {fmtDate(r.date)}
                </td>
                <td className="px-4 py-2.5 text-sm text-black/85">{r.text}</td>
                <td className="w-40 whitespace-nowrap px-4 py-2.5 text-sm text-black/50">
                  {r.by}
                </td>
                <td className="w-20 px-4 py-2.5">
                  <div className="flex justify-end gap-1">
                    <button
                      onClick={() => {
                        setEditId(r.id)
                        setEditForm({ date: r.date, text: r.text })
                      }}
                      title="Редактировать"
                      className="rounded-lg p-1.5 text-black/45 hover:bg-black/5 hover:text-black/80"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => del(r)}
                      title="Удалить"
                      className="rounded-lg p-1.5 text-black/45 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )

  /* раскрывающийся блок журнала/раздела с записями и формой добавления */
  const journalBlock = (name: string, entries: ObjRecord[], extra?: ReactNode) => {
    const open = openSections.has(name)
    const adding = addFor === name
    return (
      <div key={name} className="overflow-hidden rounded-2xl border border-black/10 bg-white">
        <button
          onClick={() => toggle(name)}
          className="flex w-full items-center gap-2 px-5 py-3.5 text-left transition-colors hover:bg-black/[0.02]"
        >
          {open ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-black/40" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-black/40" />
          )}
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-black/85">
            {name}
          </span>
          <span className="shrink-0 rounded-full bg-black/5 px-2 py-0.5 text-[11px] text-black/50">
            {entries.length}
          </span>
          {extra}
        </button>
        {open && (
          <div className="border-t border-black/10">
            {entries.length > 0 && entryRows(entries)}
            {entries.length === 0 && !adding && (
              <div className="px-5 py-4 text-sm text-black/40">Записей нет</div>
            )}
            {adding ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-black/10 bg-[#0071E3]/5 px-4 py-3">
                <input
                  type="date"
                  className={`${inputCls} w-40`}
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                />
                <input
                  className={`${inputCls} min-w-52 flex-1`}
                  placeholder={OZHR_HINTS[name] ?? 'Содержание записи'}
                  value={form.text}
                  onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && addEntry(name)}
                />
                <button
                  onClick={() => addEntry(name)}
                  disabled={saving || !form.text.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#0062c4] disabled:opacity-50"
                >
                  <Check className="h-4 w-4" /> Добавить
                </button>
                <button
                  onClick={() => setAddFor('')}
                  className="rounded-xl border border-black/10 px-3 py-2 text-sm text-black/60 hover:bg-black/5"
                >
                  Отмена
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setAddFor(name)
                  setForm({ date: '', text: '' })
                }}
                className="flex w-full items-center gap-1.5 border-t border-black/10 px-5 py-2.5 text-sm font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/5"
              >
                <Plus className="h-4 w-4" /> Добавить запись
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  /* группировка: разделы ОЖР и спецжурналы */
  const ozhrBySection = new Map<string, ObjRecord[]>()
  for (const s of OZHR_SECTIONS) ozhrBySection.set(s, [])
  const specEntries = new Map<string, ObjRecord[]>()
  const specHeadNames = new Set<string>()
  for (const r of items) {
    if (OZHR_SET.has(r.journal)) {
      ozhrBySection.get(r.journal)?.push(r)
    } else if (r.state === 'spec_head') {
      specHeadNames.add(r.journal)
    } else if (r.journal) {
      const l = specEntries.get(r.journal) ?? []
      l.push(r)
      specEntries.set(r.journal, l)
    }
  }
  const specNames = [...new Set([...specHeadNames, ...specEntries.keys()])]
  /* записи внутри журнала — по возрастанию даты/времени */
  const byTs = (a: ObjRecord, b: ObjRecord) => a.ts - b.ts

  return (
    <section>
      <div className="mb-4 flex gap-1.5">
        {(
          [
            ['ozhr', 'ОЖР'],
            ['spec', 'Спецжурналы'],
          ] as const
        ).map(([id, t]) => (
          <button
            key={id}
            onClick={() => setSub(id)}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              sub === id ? 'bg-[#0071E3] text-white' : 'bg-white text-[#1D1D1F] hover:bg-black/5'
            }`}
          >
            <NotebookPen className="h-4 w-4" />
            {t}
          </button>
        ))}
      </div>
      {error && <div className="mb-3 text-sm text-red-600">{error}</div>}
      {loading ? (
        <div className="rounded-2xl border border-black/10 bg-white px-5 py-8 text-center text-sm text-black/40">
          Загрузка…
        </div>
      ) : sub === 'ozhr' ? (
        <div className="space-y-3">
          {OZHR_SECTIONS.map((s) =>
            journalBlock(s, (ozhrBySection.get(s) ?? []).slice().sort(byTs)),
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-black/10 bg-white px-4 py-3">
            <input
              className={`${inputCls} min-w-64 flex-1`}
              list="spec-journal-types"
              placeholder="Название спецжурнала — выберите из списка или введите"
              value={newJournal}
              onChange={(e) => setNewJournal(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addJournal()}
            />
            <datalist id="spec-journal-types">
              {SPEC_TYPES.filter((t) => !specNames.includes(t)).map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            <button
              onClick={addJournal}
              disabled={addingJournal || !newJournal.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#0062c4] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Добавить журнал
            </button>
          </div>
          {specNames.length === 0 && (
            <div className="rounded-2xl border border-black/10 bg-white px-5 py-8 text-center text-sm text-black/40">
              Журналов нет — добавьте спецжурнал из списка
            </div>
          )}
          {specNames.map((name) =>
            journalBlock(
              name,
              (specEntries.get(name) ?? []).slice().sort(byTs),
              <span
                role="button"
                tabIndex={0}
                title="Удалить журнал"
                onClick={(e) => {
                  e.stopPropagation()
                  delJournal(name)
                }}
                onKeyDown={(e) => e.key === 'Enter' && delJournal(name)}
                className="shrink-0 rounded-lg p-1 text-black/35 transition-colors hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </span>,
            ),
          )}
        </div>
      )}
    </section>
  )
}
