import { useEffect, useState } from 'react'
import {
  Building2,
  ChevronDown,
  ChevronUp,
  PlugZap,
  Plus,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  cloudProjectDelete,
  cloudProjectIntegrations,
  cloudProjectMember,
  cloudProjects,
  cloudProjectSave,
  cloudSupportCompanies,
  type CloudCompany,
  type CloudProject,
  type ProjectIntegration,
} from './api'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const STAGE_CLS: Record<string, string> = {
  pre: 'bg-black/5 text-[#6E6E73]',
  design: 'bg-[#0071E3]/10 text-[#0071E3]',
  construction: 'bg-[#FF9F0A]/15 text-[#B07600]',
  operation: 'bg-green-100 text-green-700',
}

/* вкладки среды объекта, которые можно выдать участнику */
const OBJ_AREAS = [
  { id: 'ird', title: 'ИРД' },
  { id: 'documentation', title: 'П и РД' },
  { id: 'journals', title: 'Журналы' },
  { id: 'schemes', title: 'Исполнительная документация' },
  { id: 'control', title: 'Контроль' },
  { id: 'mach', title: 'Машины и механизмы' },
  { id: 'skud', title: 'СКУД' },
  { id: 'stock', title: 'Склад' },
  { id: 'analytics', title: 'Аналитика' },
]

const emptyIntegration = (): ProjectIntegration => ({
  platform: '',
  url: '',
  login: '',
  token: '',
  enabled: true,
})

export function ProjectsPanel() {
  const [projects, setProjects] = useState<CloudProject[]>([])
  const [stages, setStages] = useState<Record<string, string>>({})
  const [roles, setRoles] = useState<Record<string, string>>({})
  const [roleAreas, setRoleAreas] = useState<Record<string, string[]>>({})
  const [commonAreas, setCommonAreas] = useState<string[]>([])
  const [companies, setCompanies] = useState<CloudCompany[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  /* форма нового объекта */
  const [creating, setCreating] = useState(false)
  const [nName, setNName] = useState('')
  const [nAddress, setNAddress] = useState('')
  const [nDesc, setNDesc] = useState('')
  const [nStage, setNStage] = useState('pre')

  /* развёрнутая карточка + черновики редактирования */
  const [openId, setOpenId] = useState('')
  const [dName, setDName] = useState('')
  const [dAddress, setDAddress] = useState('')
  const [dDesc, setDDesc] = useState('')
  const [dStage, setDStage] = useState('pre')
  const [dInts, setDInts] = useState<ProjectIntegration[]>([])
  const [addCid, setAddCid] = useState('')
  const [addRole, setAddRole] = useState('')
  /* ключ `${p.id}:${cid}` участника с открытым редактором вкладок */
  const [areasFor, setAreasFor] = useState('')

  const load = () => {
    cloudProjects()
      .then((r) => {
        setProjects(r.projects)
        setStages(r.stages)
        setRoles(r.project_roles ?? {})
        setRoleAreas(r.role_areas ?? {})
        setCommonAreas(r.common_areas ?? [])
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Ошибка загрузки'))
  }

  useEffect(() => {
    load()
    cloudSupportCompanies()
      .then((r) => setCompanies(r.companies))
      .catch(() => {})
  }, [])

  const open = (p: CloudProject) => {
    if (openId === p.id) {
      setOpenId('')
      return
    }
    setOpenId(p.id)
    setDName(p.name)
    setDAddress(p.address)
    setDDesc(p.description)
    setDStage(p.stage)
    setDInts(p.integrations.map((i) => ({ ...i })))
    setAddCid('')
    setAddRole('')
  }

  const patch = (p: CloudProject) =>
    setProjects((prev) => prev.map((x) => (x.id === p.id ? p : x)))

  const run = async (fn: () => Promise<{ project: CloudProject }>, onErr: string) => {
    setBusy(true)
    try {
      const r = await fn()
      patch(r.project)
      setErr('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : onErr)
    } finally {
      setBusy(false)
    }
  }

  const create = async () => {
    if (!nName.trim()) return
    setBusy(true)
    try {
      const r = await cloudProjectSave({
        name: nName.trim(),
        address: nAddress.trim(),
        description: nDesc.trim(),
        stage: nStage,
      })
      setProjects((prev) => [...prev, r.project])
      setCreating(false)
      setNName('')
      setNAddress('')
      setNDesc('')
      setNStage('pre')
      open(r.project)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не удалось создать объект')
    } finally {
      setBusy(false)
    }
  }

  const saveFields = (p: CloudProject) =>
    run(
      () =>
        cloudProjectSave({
          id: p.id,
          name: dName.trim(),
          address: dAddress.trim(),
          description: dDesc.trim(),
          stage: dStage,
        }),
      'Не удалось сохранить объект',
    )

  const saveInts = (p: CloudProject) =>
    run(
      () =>
        cloudProjectIntegrations(
          p.id,
          dInts.filter((i) => i.platform.trim() !== ''),
        ),
      'Не удалось сохранить интеграции',
    )

  const remove = async (p: CloudProject) => {
    if (!window.confirm(`Удалить объект «${p.name}»?`)) return
    try {
      await cloudProjectDelete(p.id)
      setProjects((prev) => prev.filter((x) => x.id !== p.id))
      if (openId === p.id) setOpenId('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не удалось удалить объект')
    }
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Объекты</h2>
          <p className="mt-1 text-sm text-[#6E6E73]">
            Реестр объектов: участники и их роли, стадия, интеграции с внешними платформами
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="gloss-btn-primary flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium"
        >
          <Plus className="h-4 w-4" />
          Новый объект
        </button>
      </div>

      {err && (
        <div className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">
          {err}
          <button className="ml-2" onClick={() => setErr('')}>
            ×
          </button>
        </div>
      )}

      {creating && (
        <div className="mb-4 space-y-3 rounded-2xl border border-[#0071E3]/30 bg-white p-5">
          <div className="text-sm font-semibold">Новый объект</div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#6E6E73]">Название *</span>
            <input
              className={inputCls}
              value={nName}
              onChange={(e) => setNName(e.target.value)}
              placeholder="ЖК «Пример», корпус 2"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#6E6E73]">Адрес</span>
            <input
              className={inputCls}
              value={nAddress}
              onChange={(e) => setNAddress(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#6E6E73]">Описание</span>
            <textarea
              className={`${inputCls} min-h-20`}
              value={nDesc}
              onChange={(e) => setNDesc(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#6E6E73]">Стадия</span>
            <select
              className={inputCls}
              value={nStage}
              onChange={(e) => setNStage(e.target.value)}
            >
              {Object.entries(stages).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy || !nName.trim()}
              onClick={() => void create()}
              className="gloss-btn-primary rounded-xl px-5 py-2 text-sm font-medium disabled:opacity-40"
            >
              Создать
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rounded-xl border border-black/10 px-5 py-2 text-sm font-medium text-[#6E6E73] hover:bg-black/5"
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {projects.length === 0 && !creating && (
        <div className="rounded-2xl border border-dashed border-black/15 px-6 py-10 text-center text-sm text-[#86868B]">
          Объектов пока нет — нажмите «Новый объект»
        </div>
      )}

      <div className="space-y-3">
        {projects.map((p) => {
          const expanded = openId === p.id
          const memberIds = new Set(p.companies.map((m) => m.company_id))
          return (
            <div
              key={p.id}
              className="overflow-hidden rounded-2xl border border-black/10 bg-white"
            >
              <button
                type="button"
                onClick={() => open(p)}
                className="flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-black/[0.02]"
              >
                <Building2 className="h-5 w-5 shrink-0 text-[#0071E3]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">
                    <span className="mr-1.5 text-[#86868B]">#{p.num}</span>
                    {p.name}
                  </div>
                  {p.address && (
                    <div className="truncate text-xs text-[#86868B]">{p.address}</div>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${STAGE_CLS[p.stage] ?? STAGE_CLS.pre}`}
                >
                  {stages[p.stage] ?? p.stage}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[11px] text-[#86868B]">
                  <Users className="h-3.5 w-3.5" />
                  {p.companies.length}
                </span>
                {expanded ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[#86868B]" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#86868B]" />
                )}
              </button>

              {expanded && (
                <div className="space-y-5 border-t border-black/10 px-5 py-4">
                  {/* данные объекта */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[#6E6E73]">
                        Название
                      </span>
                      <input
                        className={inputCls}
                        value={dName}
                        onChange={(e) => setDName(e.target.value)}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-[#6E6E73]">
                        Стадия
                      </span>
                      <select
                        className={inputCls}
                        value={dStage}
                        onChange={(e) => setDStage(e.target.value)}
                      >
                        {Object.entries(stages).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-[#6E6E73]">
                        Адрес
                      </span>
                      <input
                        className={inputCls}
                        value={dAddress}
                        onChange={(e) => setDAddress(e.target.value)}
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="mb-1 block text-xs font-medium text-[#6E6E73]">
                        Описание
                      </span>
                      <textarea
                        className={`${inputCls} min-h-20`}
                        value={dDesc}
                        onChange={(e) => setDDesc(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || !dName.trim()}
                      onClick={() => void saveFields(p)}
                      className="gloss-btn-primary rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-40"
                    >
                      Сохранить
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(p)}
                      className="flex items-center gap-1.5 rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      Удалить объект
                    </button>
                  </div>

                  {/* участники */}
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-[#86868B] uppercase">
                      <Users className="h-3.5 w-3.5" />
                      Компании-участники
                    </div>
                    {p.companies.length === 0 && (
                      <div className="mb-2 text-xs text-[#86868B]">
                        Нет участников — объект не привязан ни к одной компании
                      </div>
                    )}
                    <div className="space-y-1.5">
                      {p.companies.map((m) => {
                        const aKey = `${p.id}:${m.company_id}`
                        const areasOpen = areasFor === aKey
                        /* текущие вкладки участника: явные либо набор по роли */
                        const cur =
                          m.areas ??
                          Array.from(new Set([...(roleAreas[m.role] ?? []), ...commonAreas]))
                        return (
                          <div key={m.company_id}>
                            <div className="flex items-center gap-2 rounded-xl bg-[#F5F5F7] px-3 py-2">
                              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                {m.company_name}
                              </span>
                              <select
                                className="rounded-lg border border-black/10 bg-white px-2 py-1.5 text-xs outline-none focus:border-[#0071E3]"
                                value={m.role}
                                onChange={(e) =>
                                  void run(
                                    () => cloudProjectMember(p.id, m.company_id, e.target.value),
                                    'Не удалось назначить роль',
                                  )
                                }
                              >
                                {Object.entries(roles).map(([k, v]) => (
                                  <option key={k} value={k}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                title="Доступ к вкладкам объекта"
                                onClick={() => setAreasFor(areasOpen ? '' : aKey)}
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-black/5 ${
                                  areasOpen || m.areas
                                    ? 'text-[#0071E3]'
                                    : 'text-[#86868B]'
                                }`}
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Убрать компанию"
                                onClick={() =>
                                  void run(
                                    () => cloudProjectMember(p.id, m.company_id, ''),
                                    'Не удалось убрать компанию',
                                  )
                                }
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#86868B] transition-colors hover:bg-black/5 hover:text-red-500"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {areasOpen && (
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-dashed border-black/15 px-3 py-2">
                                {OBJ_AREAS.map((a) => (
                                  <label
                                    key={a.id}
                                    className="flex cursor-pointer items-center gap-1.5 text-xs"
                                  >
                                    <input
                                      type="checkbox"
                                      className="h-3.5 w-3.5 accent-[#0071E3]"
                                      disabled={busy}
                                      checked={cur.includes(a.id)}
                                      onChange={(e) => {
                                        const next = e.target.checked
                                          ? [...cur, a.id]
                                          : cur.filter((x) => x !== a.id)
                                        void run(
                                          () =>
                                            cloudProjectMember(p.id, m.company_id, m.role, next),
                                          'Не удалось сохранить доступы',
                                        )
                                      }}
                                    />
                                    {a.title}
                                  </label>
                                ))}
                                {m.areas && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void run(
                                        () =>
                                          cloudProjectMember(p.id, m.company_id, m.role, null),
                                        'Не удалось сбросить доступы',
                                      )
                                    }
                                    className="text-xs font-medium text-[#0071E3] hover:underline disabled:opacity-40"
                                  >
                                    По роли
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                      <div className="flex items-center gap-2 pt-1">
                        <select
                          className="min-w-0 flex-1 rounded-lg border border-black/10 bg-white px-2.5 py-2 text-xs outline-none focus:border-[#0071E3]"
                          value={addCid}
                          onChange={(e) => setAddCid(e.target.value)}
                        >
                          <option value="">— компания —</option>
                          {companies
                            .filter((c) => !memberIds.has(c.id))
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} (ИНН {c.inn})
                              </option>
                            ))}
                        </select>
                        <select
                          className="rounded-lg border border-black/10 bg-white px-2 py-2 text-xs outline-none focus:border-[#0071E3]"
                          value={addRole}
                          onChange={(e) => setAddRole(e.target.value)}
                        >
                          <option value="">— роль —</option>
                          {Object.entries(roles).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy || !addCid || !addRole}
                          onClick={() =>
                            void run(
                              () => cloudProjectMember(p.id, addCid, addRole),
                              'Не удалось добавить участника',
                            ).then(() => {
                              setAddCid('')
                              setAddRole('')
                            })
                          }
                          className="gloss-btn-primary shrink-0 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-40"
                        >
                          Добавить
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* интеграции */}
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-[#86868B] uppercase">
                      <PlugZap className="h-3.5 w-3.5" />
                      Интеграции с внешними платформами
                    </div>
                    <div className="space-y-2">
                      {dInts.map((i, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 rounded-xl bg-[#F5F5F7] p-2.5 sm:grid-cols-[160px_1fr_140px_160px_auto]"
                        >
                          <input
                            className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#0071E3]"
                            placeholder="Платформа (BIM360, PlanRadar…)"
                            value={i.platform}
                            onChange={(e) =>
                              setDInts((prev) =>
                                prev.map((x, j) =>
                                  j === idx ? { ...x, platform: e.target.value } : x,
                                ),
                              )
                            }
                          />
                          <input
                            className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#0071E3]"
                            placeholder="https://api.…"
                            value={i.url}
                            onChange={(e) =>
                              setDInts((prev) =>
                                prev.map((x, j) =>
                                  j === idx ? { ...x, url: e.target.value } : x,
                                ),
                              )
                            }
                          />
                          <input
                            className="col-span-1 rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#0071E3]"
                            placeholder="Логин"
                            value={i.login}
                            onChange={(e) =>
                              setDInts((prev) =>
                                prev.map((x, j) =>
                                  j === idx ? { ...x, login: e.target.value } : x,
                                ),
                              )
                            }
                          />
                          <input
                            className="rounded-lg border border-black/10 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#0071E3]"
                            placeholder="Токен / ключ"
                            value={i.token}
                            onChange={(e) =>
                              setDInts((prev) =>
                                prev.map((x, j) =>
                                  j === idx ? { ...x, token: e.target.value } : x,
                                ),
                              )
                            }
                          />
                          <div className="flex items-center gap-1.5">
                            <label className="flex cursor-pointer items-center gap-1 text-[11px] text-[#6E6E73]">
                              <input
                                type="checkbox"
                                checked={i.enabled}
                                onChange={(e) =>
                                  setDInts((prev) =>
                                    prev.map((x, j) =>
                                      j === idx ? { ...x, enabled: e.target.checked } : x,
                                    ),
                                  )
                                }
                              />
                              вкл
                            </label>
                            <button
                              type="button"
                              title="Удалить интеграцию"
                              onClick={() =>
                                setDInts((prev) => prev.filter((_, j) => j !== idx))
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#86868B] transition-colors hover:bg-black/5 hover:text-red-500"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDInts((prev) => [...prev, emptyIntegration()])}
                        className="flex items-center gap-1.5 rounded-lg border border-black/10 px-3 py-1.5 text-xs font-medium text-[#6E6E73] transition-colors hover:bg-black/5"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Интеграция
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void saveInts(p)}
                        className="gloss-btn-primary rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                      >
                        Сохранить интеграции
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
