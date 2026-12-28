import { useEffect, useMemo, useState } from 'react'
import { SITE_SECTIONS, type SiteContent, type SiteSection } from '../data/content'
import {
  apiChangePassword,
  apiGetContent,
  apiLogin,
  apiLogout,
  apiMe,
  apiSaveSection,
  type AdminUser,
} from './api'
import { SectionEditor, type Json } from './SectionEditor'
import { UsersPanel } from './UsersPanel'
import { CloudPanel } from './CloudPanel'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

type Page =
  | { kind: 'section'; id: SiteSection }
  | { kind: 'users' }
  | { kind: 'cloud' }
  | { kind: 'password' }

function LoginForm({ onLogin }: { onLogin: (u: AdminUser) => void }) {
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onLogin(await apiLogin(login.trim(), password))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-3xl border border-black/10 bg-white p-8 shadow-sm"
      >
        <img src="/logo.png" alt="АИС ИНТЕГРАЦИЯ" className="mx-auto h-10 w-auto" />
        <h1 className="mt-4 text-center text-lg font-semibold">Вход в админ-панель</h1>
        <label className="mt-6 block">
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Логин</span>
          <input
            className={inputCls}
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            autoComplete="username"
            required
          />
        </label>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Пароль</span>
          <input
            type="password"
            className={inputCls}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && (
          <div className="mt-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">
            {error}
          </div>
        )}
        <button
          type="submit"
          disabled={busy}
          className="gloss-btn-primary mt-6 w-full rounded-xl px-4 py-3 text-sm font-medium disabled:opacity-50"
        >
          {busy ? 'Вход…' : 'Войти'}
        </button>
      </form>
    </div>
  )
}

function PasswordPanel() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const submit = async () => {
    if (next !== confirm) {
      setMsg({ ok: false, text: 'Новые пароли не совпадают' })
      return
    }
    try {
      await apiChangePassword(current, next)
      setMsg({ ok: true, text: 'Пароль изменён' })
      setCurrent('')
      setNext('')
      setConfirm('')
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Ошибка' })
    }
  }

  return (
    <div className="max-w-md">
      <h2 className="mb-6 text-xl font-semibold tracking-tight">Сменить пароль</h2>
      {msg && (
        <div
          className={`mb-5 rounded-xl px-4 py-3 text-sm ${
            msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
          }`}
        >
          {msg.text}
        </div>
      )}
      <div className="space-y-4 rounded-2xl border border-black/10 bg-white p-6">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
            Текущий пароль
          </span>
          <input
            type="password"
            className={inputCls}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
            Новый пароль (мин. 8 символов)
          </span>
          <input
            type="password"
            className={inputCls}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
            Повторите новый пароль
          </span>
          <input
            type="password"
            className={inputCls}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        <button
          type="button"
          onClick={submit}
          className="gloss-btn-primary rounded-xl px-6 py-2.5 text-sm font-medium"
        >
          Сменить пароль
        </button>
      </div>
    </div>
  )
}

export function AdminApp() {
  const [user, setUser] = useState<AdminUser | null>(null)
  const [content, setContent] = useState<SiteContent | null>(null)
  const [page, setPage] = useState<Page | null>(null)
  const [booting, setBooting] = useState(true)

  useEffect(() => {
    apiMe()
      .then(setUser)
      .catch(() => {})
      .finally(() => setBooting(false))
  }, [])

  useEffect(() => {
    if (!user) return
    apiGetContent()
      .then(setContent)
      .catch(() => setContent(null))
  }, [user])

  const allowedSections = useMemo(
    () =>
      SITE_SECTIONS.filter(
        (s) => user?.role === 'admin' || user?.sections.includes(s.id),
      ),
    [user],
  )

  const currentPage = page ?? (allowedSections[0]
    ? { kind: 'section' as const, id: allowedSections[0].id }
    : user?.role === 'admin'
      ? ({ kind: 'users' as const })
      : ({ kind: 'password' as const }))

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-[#6E6E73]">
        Загрузка…
      </div>
    )
  }

  if (!user) return <LoginForm onLogin={setUser} />

  const navBtn = (active: boolean) =>
    `block w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
      active ? 'bg-[#0071E3] text-white' : 'text-[#1D1D1F] hover:bg-black/5'
    }`

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-black/10 bg-white">
        <div className="flex items-center gap-2.5 border-b border-black/10 px-5 py-4">
          <img src="/logo.png" alt="" className="h-7 w-auto" />
          <div>
            <div className="text-sm font-semibold">Админ-панель</div>
            <div className="text-xs text-[#86868B]">{user.login}</div>
          </div>
        </div>
        <nav className="admin-nav flex-1 space-y-1 overflow-y-auto p-3">
          <div className="px-1.5 pb-1 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
            Разделы сайта
          </div>
          {allowedSections.map((s) => (
            <button
              key={s.id}
              type="button"
              className={navBtn(currentPage.kind === 'section' && currentPage.id === s.id)}
              onClick={() => setPage({ kind: 'section', id: s.id })}
            >
              {s.title}
            </button>
          ))}
          <div className="px-1.5 pt-4 pb-1 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
            Управление
          </div>
          {user.role === 'admin' && (
            <button
              type="button"
              className={navBtn(currentPage.kind === 'users')}
              onClick={() => setPage({ kind: 'users' })}
            >
              Пользователи
            </button>
          )}
          {user.role === 'admin' && (
            <button
              type="button"
              className={navBtn(currentPage.kind === 'cloud')}
              onClick={() => setPage({ kind: 'cloud' })}
            >
              Облако
            </button>
          )}
          <button
            type="button"
            className={navBtn(currentPage.kind === 'password')}
            onClick={() => setPage({ kind: 'password' })}
          >
            Сменить пароль
          </button>
        </nav>
        <div className="border-t border-black/10 p-3">
          <a
            href="/"
            target="_blank"
            className="mb-2 block rounded-xl px-3.5 py-2 text-sm text-[#6E6E73] transition-colors hover:bg-black/5"
          >
            Открыть сайт ↗
          </a>
          <button
            type="button"
            onClick={async () => {
              await apiLogout().catch(() => {})
              setUser(null)
              setPage(null)
            }}
            className="block w-full rounded-xl px-3.5 py-2 text-left text-sm text-red-600 transition-colors hover:bg-red-50"
          >
            Выйти
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 p-6 lg:p-10">
        {!content ? (
          <div className="text-sm text-[#6E6E73]">Загрузка контента…</div>
        ) : currentPage.kind === 'section' ? (
          <SectionEditor
            key={currentPage.id}
            sectionTitle={
              SITE_SECTIONS.find((s) => s.id === currentPage.id)?.title ?? currentPage.id
            }
            data={content[currentPage.id] as unknown as Json}
            onSave={async (data) => {
              await apiSaveSection(currentPage.id, data)
              setContent({ ...content, [currentPage.id]: data })
            }}
          />
        ) : currentPage.kind === 'users' ? (
          <UsersPanel currentUser={user} />
        ) : currentPage.kind === 'cloud' ? (
          <CloudPanel />
        ) : (
          <PasswordPanel />
        )}
      </main>
    </div>
  )
}
