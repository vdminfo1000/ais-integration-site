import { useEffect, useState } from 'react'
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
}

interface UserForm {
  id: string
  login: string
  name: string
  password: string
  areas: string[]
  companies: string[]
}

interface CompanyForm {
  id: string
  inn: string
  name: string
}

const emptyUser: UserForm = {
  id: '',
  login: '',
  name: '',
  password: '',
  areas: [],
  companies: [],
}

const emptyCompany: CompanyForm = { id: '', inn: '', name: '' }

export function CloudPanel() {
  const [users, setUsers] = useState<CloudUser[]>([])
  const [allAreas, setAllAreas] = useState<string[]>([])
  const [companies, setCompanies] = useState<CloudCompany[]>([])
  const [userForm, setUserForm] = useState<UserForm>(emptyUser)
  const [companyForm, setCompanyForm] = useState<CompanyForm>(emptyCompany)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [busyCompany, setBusyCompany] = useState(false)

  const load = async () => {
    try {
      const r = await apiListCloudUsers()
      setUsers(r.users)
      setAllAreas(r.allAreas)
      setCompanies(r.companies)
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

  const removeCompany = async (c: CloudCompany) => {
    if (
      !window.confirm(
        `Удалить компанию «${c.name}»? Доступ к её среде будет убран у всех пользователей.`,
      )
    )
      return
    try {
      await apiDeleteCloudCompany(c.id)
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
                <td className="px-4 py-3">{u.name}</td>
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
        <div className="grid gap-4 sm:grid-cols-3">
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
          {companies.length === 0 ? (
            <p className="text-xs text-[#86868B]">
              Сначала добавьте компанию в блоке ниже
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {companies.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#0071E3]"
                    checked={userForm.companies.includes(c.id)}
                    onChange={() => toggleCompany(c.id)}
                  />
                  {c.name}
                  <span className="text-xs text-[#86868B]">ИНН {c.inn}</span>
                </label>
              ))}
            </div>
          )}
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

      <div className="mb-8 overflow-hidden rounded-2xl border border-black/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 bg-[#FAFAFC] text-xs text-[#6E6E73]">
              <th className="px-4 py-3 font-medium">ИНН</th>
              <th className="px-4 py-3 font-medium">Название</th>
              <th className="px-4 py-3 font-medium">Пользователей</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {companies.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-[#86868B]">
                  Компаний пока нет — добавьте первую ниже
                </td>
              </tr>
            )}
            {companies.map((c) => (
              <tr key={c.id} className="border-b border-black/5 last:border-0">
                <td className="px-4 py-3 font-mono text-xs">{c.inn}</td>
                <td className="px-4 py-3 font-medium">{c.name}</td>
                <td className="px-4 py-3 text-xs text-[#6E6E73]">
                  {users.filter((u) => u.companies.some((x) => x.id === c.id)).length ||
                    '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setCompanyForm({ id: c.id, inn: c.inn, name: c.name })
                      setMsg(null)
                    }}
                    className="mr-2 rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10"
                  >
                    Изменить
                  </button>
                  <button
                    type="button"
                    onClick={() => removeCompany(c)}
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
