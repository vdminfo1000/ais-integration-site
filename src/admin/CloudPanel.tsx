import { useEffect, useRef, useState } from 'react'
import {
  apiDeleteCloudCompany,
  apiDeleteCloudUser,
  apiListCloudUsers,
  apiSaveCloudCompany,
  apiSaveCloudUser,
  type CloudCompany,
  type CloudUser,
} from './api'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const AREA_TITLES: Record<string, string> = {
  projects: 'Проекты',
  files: 'Файлы',
  documents: 'Документы',
  analytics: 'Аналитика',
  schemes: 'Исполнительные схемы',
}

const ROLE_TITLES: Record<string, string> = {
  govern: 'Гос. заказчик',
  developer: 'Девелопер/Застройщик',
  designer: 'Проектировщик',
  contractor: 'Подрядчик',
  control: 'Стройконтроль',
}

interface UserForm {
  id: string
  login: string
  name: string
  position: string
  password: string
  areas: string[]
  companies: string[]
}

interface CompanyForm {
  id: string
  inn: string
  name: string
  roles: string[]
  admin: boolean
}

const emptyUser: UserForm = {
  id: '',
  login: '',
  name: '',
  position: '',
  password: '',
  areas: [],
  companies: [],
}

const emptyCompany: CompanyForm = { id: '', inn: '', name: '', roles: [], admin: false }

function matches(c: CloudCompany, q: string): boolean {
  const s = q.trim().toLowerCase()
  if (!s) return true
  return c.name.toLowerCase().includes(s) || c.inn.includes(s)
}

/* Мультивыбор компаний: строка поиска + выпадающий список + выбранные чипы */
function CompanyMultiSelect({
  companies,
  selected,
  onToggle,
}: {
  companies: CloudCompany[]
  selected: string[]
  onToggle: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const options = companies.filter((c) => !selected.includes(c.id) && matches(c, query))
  const selectedList = companies.filter((c) => selected.includes(c.id))

  return (
    <div ref={boxRef} className="relative">
      <input
        className={inputCls}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        placeholder="Поиск компании по названию или ИНН…"
      />
      {open && (
        <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-black/10 bg-white shadow-lg">
          {options.length === 0 && (
            <div className="px-3.5 py-2.5 text-xs text-[#86868B]">
              {companies.length === 0 ? 'Компаний нет — добавьте ниже' : 'Не найдено'}
            </div>
          )}
          {options.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onToggle(c.id)
                setQuery('')
              }}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-[#F5F5F7]"
            >
              <span className="font-medium">{c.name}</span>
              <span className="text-xs text-[#86868B]">ИНН {c.inn}</span>
            </button>
          ))}
        </div>
      )}
      {selectedList.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {selectedList.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3]/10 px-3 py-1 text-xs font-medium text-[#0071E3]"
            >
              {c.name}
              <button
                type="button"
                onClick={() => onToggle(c.id)}
                className="rounded-full leading-none text-[#0071E3]/60 transition-colors hover:text-[#0071E3]"
                aria-label={`Убрать ${c.name}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/* Поиск компании: строка + выпадающий список, выбор одной компании */
function CompanySearch({
  companies,
  onPick,
}: {
  companies: CloudCompany[]
  onPick: (c: CloudCompany | null) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const options = query.trim() === '' ? companies : companies.filter((c) => matches(c, query))

  return (
    <div ref={boxRef} className="relative">
      <input
        className={inputCls}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          if (e.target.value.trim() === '') onPick(null)
        }}
        onFocus={() => setOpen(true)}
        placeholder="Поиск компании по названию или ИНН…"
      />
      {open && (
        <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-black/10 bg-white shadow-lg">
          {options.length === 0 && (
            <div className="px-3.5 py-2.5 text-xs text-[#86868B]">Не найдено</div>
          )}
          {options.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onPick(c)
                setQuery(c.name)
                setOpen(false)
              }}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-[#F5F5F7]"
            >
              <span className="font-medium">{c.name}</span>
              <span className="text-xs text-[#86868B]">ИНН {c.inn}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function CloudPanel() {
  const [users, setUsers] = useState<CloudUser[]>([])
  const [allAreas, setAllAreas] = useState<string[]>([])
  const [allRoles, setAllRoles] = useState<string[]>([])
  const [roleAreas, setRoleAreas] = useState<Record<string, string[]>>({})
  const [companies, setCompanies] = useState<CloudCompany[]>([])
  const [userForm, setUserForm] = useState<UserForm>(emptyUser)
  const [companyForm, setCompanyForm] = useState<CompanyForm>(emptyCompany)
  const [pickedCompany, setPickedCompany] = useState<CloudCompany | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [busyCompany, setBusyCompany] = useState(false)

  const load = async () => {
    try {
      const r = await apiListCloudUsers()
      setUsers(r.users)
      setAllAreas(r.allAreas)
      setAllRoles(r.allRoles)
      setRoleAreas(r.roleAreas)
      setCompanies(r.companies)
      setPickedCompany((p) => (p ? (r.companies.find((c) => c.id === p.id) ?? null) : null))
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка загрузки' })
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const startEditUser = (u: CloudUser) => {
    setUserForm({
      id: u.id,
      login: u.login,
      name: u.name,
      position: u.position ?? '',
      password: '',
      areas: u.areas,
      companies: u.companies.map((c) => c.id),
    })
    setMsg(null)
  }

  const toggleArea = (a: string) => {
    setUserForm((f) => ({
      ...f,
      areas: f.areas.includes(a) ? f.areas.filter((x) => x !== a) : [...f.areas, a],
    }))
  }

  const toggleCompany = (id: string) => {
    setUserForm((f) => ({
      ...f,
      companies: f.companies.includes(id)
        ? f.companies.filter((x) => x !== id)
        : [...f.companies, id],
    }))
  }

  const submitUser = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await apiSaveCloudUser({
        id: userForm.id || undefined,
        login: userForm.login.trim(),
        name: userForm.name.trim() || undefined,
        position: userForm.position.trim() || undefined,
        password: userForm.password || undefined,
        areas: userForm.areas,
        companies: userForm.companies,
      })
      setMsg({
        ok: true,
        text: userForm.id ? 'Пользователь обновлён' : 'Пользователь создан',
      })
      setUserForm(emptyUser)
      await load()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка' })
    } finally {
      setBusy(false)
    }
  }

  const removeUser = async (u: CloudUser) => {
    if (!window.confirm(`Удалить пользователя облака «${u.login}»?`)) return
    try {
      await apiDeleteCloudUser(u.id)
      await load()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка' })
    }
  }

  const submitCompany = async () => {
    setBusyCompany(true)
    setMsg(null)
    try {
      await apiSaveCloudCompany({
        id: companyForm.id || undefined,
        inn: companyForm.inn.trim(),
        name: companyForm.name.trim(),
        roles: companyForm.roles,
        admin: companyForm.admin,
      })
      setMsg({
        ok: true,
        text: companyForm.id ? 'Компания обновлена' : 'Компания добавлена',
      })
      setCompanyForm(emptyCompany)
      await load()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка' })
    } finally {
      setBusyCompany(false)
    }
  }

  const toggleRole = (r: string) => {
    setCompanyForm((f) => ({
      ...f,
      roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r],
    }))
  }

  const removeCompany = async (c: CloudCompany) => {
    if (
      !window.confirm(
        `Удалить компанию «${c.name}»? Доступ к её среде будет убран у всех пользователей.`,
      )
    )
      return
    try {
      await apiDeleteCloudCompany(c.id)
      setPickedCompany(null)
      await load()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка' })
    }
  }

  return (
    <div>
      <h2 className="mb-1 text-xl font-semibold tracking-tight">Облако — пользователи</h2>
      <p className="mb-6 text-sm text-[#6E6E73]">
        Доступ в рабочее пространство по адресу{' '}
        <a href="/cloud/" target="_blank" className="text-[#0071E3] hover:underline">
          /cloud/
        </a>
      </p>

      {msg && (
        <div
          className={`mb-5 rounded-xl px-4 py-3 text-sm ${
            msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* ---------------- Пользователи ---------------- */}
      <div className="mb-8 overflow-hidden rounded-2xl border border-black/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 bg-[#FAFAFC] text-xs text-[#6E6E73]">
              <th className="px-4 py-3 font-medium">Логин</th>
              <th className="px-4 py-3 font-medium">Имя</th>
              <th className="px-4 py-3 font-medium">Компании</th>
              <th className="px-4 py-3 font-medium">Разделы</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-[#86868B]">
                  Пользователей пока нет — создайте первого ниже
                </td>
              </tr>
            )}
            {users.map((u) => (
              <tr key={u.id} className="border-b border-black/5 last:border-0">
                <td className="px-4 py-3 font-medium">{u.login}</td>
                <td className="px-4 py-3">
                  {u.name}
                  {u.position && (
                    <span className="mt-0.5 block text-xs text-[#86868B]">{u.position}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-[#6E6E73]">
                  {u.companies.map((c) => c.name).join(', ') || '—'}
                </td>
                <td className="px-4 py-3 text-xs text-[#6E6E73]">
                  {u.areas.map((a) => AREA_TITLES[a] ?? a).join(', ') || '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => startEditUser(u)}
                    className="mr-2 rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10"
                  >
                    Изменить
                  </button>
                  <button
                    type="button"
                    onClick={() => removeUser(u)}
                    className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-100"
                  >
                    Удалить
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mb-10 rounded-2xl border border-black/10 bg-white p-6">
        <h3 className="mb-4 text-base font-semibold">
          {userForm.id ? `Редактирование: ${userForm.login}` : 'Новый пользователь облака'}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Логин</span>
            <input
              className={inputCls}
              value={userForm.login}
              onChange={(e) => setUserForm((f) => ({ ...f, login: e.target.value }))}
              placeholder="например, client1"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
              Отображаемое имя
            </span>
            <input
              className={inputCls}
              value={userForm.name}
              onChange={(e) => setUserForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Иван Петров"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Должность</span>
            <input
              className={inputCls}
              value={userForm.position}
              onChange={(e) => setUserForm((f) => ({ ...f, position: e.target.value }))}
              placeholder="Инженер ПТО"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
              {userForm.id
                ? 'Новый пароль (пусто — не менять)'
                : 'Пароль (мин. 8 символов)'}
            </span>
            <input
              type="password"
              className={inputCls}
              value={userForm.password}
              onChange={(e) => setUserForm((f) => ({ ...f, password: e.target.value }))}
              autoComplete="new-password"
            />
          </label>
        </div>

        <div className="mt-5">
          <span className="mb-2 block text-xs font-medium text-[#6E6E73]">
            Компании, к среде которых есть доступ
          </span>
          <CompanyMultiSelect
            companies={companies}
            selected={userForm.companies}
            onToggle={toggleCompany}
          />
        </div>

        <div className="mt-5">
          <span className="mb-2 block text-xs font-medium text-[#6E6E73]">
            Разделы рабочего пространства, доступные пользователю
          </span>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {allAreas.map((a) => (
              <label key={a} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[#0071E3]"
                  checked={userForm.areas.includes(a)}
                  onChange={() => toggleArea(a)}
                />
                {AREA_TITLES[a] ?? a}
              </label>
            ))}
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={submitUser}
            disabled={busy}
            className="gloss-btn-primary rounded-xl px-6 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            {userForm.id ? 'Сохранить изменения' : 'Создать пользователя'}
          </button>
          {userForm.id && (
            <button
              type="button"
              onClick={() => setUserForm(emptyUser)}
              className="rounded-xl px-4 py-2 text-sm text-[#6E6E73] transition-colors hover:bg-black/5"
            >
              Отмена
            </button>
          )}
        </div>
      </div>

      {/* ---------------- Компании ---------------- */}
      <h2 className="mb-1 text-xl font-semibold tracking-tight">Компании</h2>
      <p className="mb-6 text-sm text-[#6E6E73]">
        Организации, чьи среды доступны в облачном пространстве
      </p>

      <div className="mb-6 max-w-xl">
        <CompanySearch companies={companies} onPick={setPickedCompany} />
      </div>

      {pickedCompany && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-black/10 bg-white p-5">
          <div>
            <div className="text-sm font-semibold">{pickedCompany.name}</div>
            <div className="mt-0.5 font-mono text-xs text-[#6E6E73]">
              ИНН {pickedCompany.inn}
            </div>
            <div className="mt-1 text-xs text-[#86868B]">
              Пользователей с доступом:{' '}
              {users.filter((u) => u.companies.some((x) => x.id === pickedCompany.id)).length}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {pickedCompany.admin && (
                <span className="inline-flex items-center rounded-full bg-[#FF9F0A]/15 px-2.5 py-1 text-[11px] font-medium text-[#B07600]">
                  Администратор облака
                </span>
              )}
              {(pickedCompany.roles ?? []).length === 0 && (
                <span className="text-xs text-[#86868B]">Роли не назначены — все инструменты</span>
              )}
              {(pickedCompany.roles ?? []).map((r) => (
                <span
                  key={r}
                  className="inline-flex items-center rounded-full bg-[#0071E3]/10 px-2.5 py-1 text-[11px] font-medium text-[#0071E3]"
                  title={(roleAreas[r] ?? []).map((a) => AREA_TITLES[a] ?? a).join(', ')}
                >
                  {ROLE_TITLES[r] ?? r}
                </span>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setCompanyForm({
                  id: pickedCompany.id,
                  inn: pickedCompany.inn,
                  name: pickedCompany.name,
                  roles: pickedCompany.roles ?? [],
                  admin: pickedCompany.admin ?? false,
                })
                setMsg(null)
              }}
              className="rounded-lg bg-black/5 px-4 py-2 text-xs font-medium transition-colors hover:bg-black/10"
            >
              Изменить
            </button>
            <button
              type="button"
              onClick={() => removeCompany(pickedCompany)}
              className="rounded-lg bg-red-50 px-4 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-100"
            >
              Удалить
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-black/10 bg-white p-6">
        <h3 className="mb-4 text-base font-semibold">
          {companyForm.id ? `Редактирование: ${companyForm.name}` : 'Новая компания'}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
              ИНН (10 или 12 цифр)
            </span>
            <input
              className={inputCls}
              value={companyForm.inn}
              onChange={(e) =>
                setCompanyForm((f) => ({
                  ...f,
                  inn: e.target.value.replace(/\D/g, '').slice(0, 12),
                }))
              }
              placeholder="9002018673"
              inputMode="numeric"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
              Название
            </span>
            <input
              className={inputCls}
              value={companyForm.name}
              onChange={(e) => setCompanyForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="ООО «Строймонтаж»"
            />
          </label>
        </div>

        <div className="mt-5">
          <span className="mb-2 block text-xs font-medium text-[#6E6E73]">
            Роли компании в рабочем пространстве (можно несколько; пусто — все
            инструменты)
          </span>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {allRoles.map((r) => (
              <label
                key={r}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 transition-colors ${
                  companyForm.roles.includes(r)
                    ? 'border-[#0071E3]/40 bg-[#0071E3]/5'
                    : 'border-black/10 hover:bg-black/[0.02]'
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-[#0071E3]"
                  checked={companyForm.roles.includes(r)}
                  onChange={() => toggleRole(r)}
                />
                <span>
                  <span className="block text-sm font-medium">
                    {ROLE_TITLES[r] ?? r}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[#86868B]">
                    {(roleAreas[r] ?? []).map((a) => AREA_TITLES[a] ?? a).join(' · ')}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-xl border border-black/10 px-3.5 py-3 transition-colors hover:bg-black/[0.02]">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-[#FF9F0A]"
            checked={companyForm.admin}
            onChange={(e) => setCompanyForm((f) => ({ ...f, admin: e.target.checked }))}
          />
          <span>
            <span className="block text-sm font-medium">Администратор облака (техподдержка)</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-[#86868B]">
              Сотрудники этой компании получают вкладку «Техподдержка» и могут открывать
              рабочие среды любых компаний и их пользователей
            </span>
          </span>
        </label>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={submitCompany}
            disabled={busyCompany}
            className="gloss-btn-primary rounded-xl px-6 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            {companyForm.id ? 'Сохранить изменения' : 'Добавить компанию'}
          </button>
          {companyForm.id && (
            <button
              type="button"
              onClick={() => setCompanyForm(emptyCompany)}
              className="rounded-xl px-4 py-2 text-sm text-[#6E6E73] transition-colors hover:bg-black/5"
            >
              Отмена
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
