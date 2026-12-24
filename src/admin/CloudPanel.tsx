import { useEffect, useState } from 'react'
import {
  apiDeleteCloudUser,
  apiListCloudUsers,
  apiSaveCloudUser,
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

interface FormState {
  id: string
  login: string
  name: string
  password: string
  areas: string[]
}

const emptyForm: FormState = {
  id: '',
  login: '',
  name: '',
  password: '',
  areas: [],
}

export function CloudPanel() {
  const [users, setUsers] = useState<CloudUser[]>([])
  const [allAreas, setAllAreas] = useState<string[]>([])
  const [form, setForm] = useState<FormState>(emptyForm)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const r = await apiListCloudUsers()
      setUsers(r.users)
      setAllAreas(r.allAreas)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка загрузки' })
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const startEdit = (u: CloudUser) => {
    setForm({ id: u.id, login: u.login, name: u.name, password: '', areas: u.areas })
    setMsg(null)
  }

  const toggleArea = (a: string) => {
    setForm((f) => ({
      ...f,
      areas: f.areas.includes(a) ? f.areas.filter((x) => x !== a) : [...f.areas, a],
    }))
  }

  const submit = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await apiSaveCloudUser({
        id: form.id || undefined,
        login: form.login.trim(),
        name: form.name.trim() || undefined,
        password: form.password || undefined,
        areas: form.areas,
      })
      setMsg({ ok: true, text: form.id ? 'Пользователь обновлён' : 'Пользователь создан' })
      setForm(emptyForm)
      await load()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка' })
    } finally {
      setBusy(false)
    }
  }

  const remove = async (u: CloudUser) => {
    if (!window.confirm(`Удалить пользователя облака «${u.login}»?`)) return
    try {
      await apiDeleteCloudUser(u.id)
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

      <div className="mb-8 overflow-hidden rounded-2xl border border-black/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-black/10 bg-[#FAFAFC] text-xs text-[#6E6E73]">
              <th className="px-4 py-3 font-medium">Логин</th>
              <th className="px-4 py-3 font-medium">Имя</th>
              <th className="px-4 py-3 font-medium">Доступные разделы</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-[#86868B]">
                  Пользователей пока нет — создайте первого ниже
                </td>
              </tr>
            )}
            {users.map((u) => (
              <tr key={u.id} className="border-b border-black/5 last:border-0">
                <td className="px-4 py-3 font-medium">{u.login}</td>
                <td className="px-4 py-3">{u.name}</td>
                <td className="px-4 py-3 text-xs text-[#6E6E73]">
                  {u.areas.map((a) => AREA_TITLES[a] ?? a).join(', ') || '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => startEdit(u)}
                    className="mr-2 rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10"
                  >
                    Изменить
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(u)}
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
          {form.id ? `Редактирование: ${form.login}` : 'Новый пользователь облака'}
        </h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Логин</span>
            <input
              className={inputCls}
              value={form.login}
              onChange={(e) => setForm((f) => ({ ...f, login: e.target.value }))}
              placeholder="например, client1"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
              Отображаемое имя
            </span>
            <input
              className={inputCls}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Иван Петров"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
              {form.id ? 'Новый пароль (пусто — не менять)' : 'Пароль (мин. 8 символов)'}
            </span>
            <input
              type="password"
              className={inputCls}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              autoComplete="new-password"
            />
          </label>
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
                  checked={form.areas.includes(a)}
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
            onClick={submit}
            disabled={busy}
            className="gloss-btn-primary rounded-xl px-6 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            {form.id ? 'Сохранить изменения' : 'Создать пользователя'}
          </button>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(emptyForm)}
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
