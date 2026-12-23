import { useEffect, useState } from 'react'
import { SITE_SECTIONS } from '../data/content'
import {
  apiDeleteUser,
  apiListUsers,
  apiSaveUser,
  type AdminUser,
} from './api'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const SECTION_TITLES: Record<string, string> = Object.fromEntries(
  SITE_SECTIONS.map((s) => [s.id, s.title]),
)

interface FormState {
  id: string
  login: string
  password: string
  role: 'admin' | 'editor'
  sections: string[]
}

const emptyForm: FormState = {
  id: '',
  login: '',
  password: '',
  role: 'editor',
  sections: [],
}

export function UsersPanel({ currentUser }: { currentUser: AdminUser }) {
  const [users, setUsers] = useState<AdminUser[]>([])
  const [allSections, setAllSections] = useState<string[]>([])
  const [form, setForm] = useState<FormState>(emptyForm)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const r = await apiListUsers()
      setUsers(r.users)
      setAllSections(r.allSections)
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка загрузки' })
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const startEdit = (u: AdminUser) => {
    setForm({
      id: u.id,
      login: u.login,
      password: '',
      role: u.role,
      sections: u.sections,
    })
    setMsg(null)
  }

  const toggleSection = (s: string) => {
    setForm((f) => ({
      ...f,
      sections: f.sections.includes(s)
        ? f.sections.filter((x) => x !== s)
        : [...f.sections, s],
    }))
  }

  const submit = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await apiSaveUser({
        id: form.id || undefined,
        login: form.login.trim(),
        password: form.password || undefined,
        role: form.role,
        sections: form.role === 'admin' ? [] : form.sections,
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

  const remove = async (u: AdminUser) => {
    if (!window.confirm(`Удалить пользователя «${u.login}»?`)) return
    try {
      await apiDeleteUser(u.id)
      await load()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка' })
    }
  }

  return (
    <div>
      <h2 className="mb-6 text-xl font-semibold tracking-tight">Пользователи</h2>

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
              <th className="px-4 py-3 font-medium">Роль</th>
              <th className="px-4 py-3 font-medium">Доступные разделы</th>
              <th className="px-4 py-3 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-black/5 last:border-0">
                <td className="px-4 py-3 font-medium">
                  {u.login}
                  {u.id === currentUser.id && (
                    <span className="ml-2 text-xs font-normal text-[#86868B]">(вы)</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {u.role === 'admin' ? 'Администратор' : 'Редактор'}
                </td>
                <td className="px-4 py-3 text-xs text-[#6E6E73]">
                  {u.role === 'admin'
                    ? 'Все разделы'
                    : u.sections.map((s) => SECTION_TITLES[s] ?? s).join(', ') || '—'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => startEdit(u)}
                    className="mr-2 rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10"
                  >
                    Изменить
                  </button>
                  {u.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => remove(u)}
                      className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-100"
                    >
                      Удалить
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white p-6">
        <h3 className="mb-4 text-base font-semibold">
          {form.id ? `Редактирование: ${form.login}` : 'Новый пользователь'}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Логин</span>
            <input
              className={inputCls}
              value={form.login}
              onChange={(e) => setForm((f) => ({ ...f, login: e.target.value }))}
              placeholder="например, editor1"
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
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Роль</span>
            <select
              className={inputCls}
              value={form.role}
              onChange={(e) =>
                setForm((f) => ({ ...f, role: e.target.value as 'admin' | 'editor' }))
              }
            >
              <option value="editor">Редактор (только выбранные разделы)</option>
              <option value="admin">Администратор (все разделы + пользователи)</option>
            </select>
          </label>
        </div>

        {form.role === 'editor' && (
          <div className="mt-5">
            <span className="mb-2 block text-xs font-medium text-[#6E6E73]">
              Разделы, которые может редактировать
            </span>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {allSections.map((s) => (
                <label key={s} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[#0071E3]"
                    checked={form.sections.includes(s)}
                    onChange={() => toggleSection(s)}
                  />
                  {SECTION_TITLES[s] ?? s}
                </label>
              ))}
            </div>
          </div>
        )}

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
