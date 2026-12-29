import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Cloud,
  DraftingCompass,
  FileText,
  Fingerprint,
  FolderOpen,
  Headset,
  KeyRound,
  LogOut,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Moon,
  NotebookPen,
  ScrollText,
  ShieldCheck,
  Sun,
  Truck,
  UserCircle,
  Warehouse,
  X,
} from 'lucide-react'
import {
  cloudChangePassword,
  cloudLogin,
  cloudLogout,
  cloudMe,
  cloudProjects,
  cloudSupportCompanies,
  cloudSupportOnline,
  cloudSupportUsers,
  type CloudCompany,
  type CloudProject,
  type CloudUser,
  type SupportMember,
} from './api'
import { Messenger } from './Messenger'
import { ProjectsPanel } from './ProjectsPanel'
import { SchemeList } from './SchemeList'
import { FsPanel } from './FsPanel'
import { ObjPanel } from './ObjPanel'
import { JournalPanel } from './JournalPanel'
import { ControlPanel, DevPanel, MachinesPanel, SkudPanel } from './ControlPanel'
import { ProfilePanel } from './ProfilePanel'
import { CallManager, type CallHandle, type Phase } from './CallManager'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const AREAS: { id: string; title: string; icon: typeof Briefcase }[] = [
  { id: 'projects', title: 'Проекты', icon: Briefcase },
  { id: 'files', title: 'Файлы', icon: FolderOpen },
  { id: 'documents', title: 'Документы', icon: FileText },
  { id: 'analytics', title: 'Аналитика', icon: BarChart3 },
  { id: 'ird', title: 'ИРД', icon: ScrollText },
  { id: 'documentation', title: 'П и РД', icon: BookOpen },
  { id: 'journals', title: 'Журналы', icon: NotebookPen },
  { id: 'control', title: 'Контроль', icon: ShieldCheck },
  { id: 'schemes', title: 'Редактор схем', icon: DraftingCompass },
  { id: 'stock', title: 'Склад', icon: Warehouse },
  { id: 'mach', title: 'Машины и механизмы', icon: Truck },
  { id: 'skud', title: 'СКУД', icon: Fingerprint },
]

type Page =
  | { kind: 'area'; id: string }
  | { kind: 'password' }
  | { kind: 'profile' }
  | { kind: 'support' }
  | { kind: 'projects' }

/* контекст техподдержки: чужая среда компании или конкретного пользователя */
interface SupportCtx {
  company: CloudCompany
  userName?: string
  areas: string[]
}

function LoginForm({ onLogin }: { onLogin: (u: CloudUser) => void }) {
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onLogin(await cloudLogin(login.trim(), password))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-[125vh] items-center justify-center bg-[#F5F5F7] px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-3xl border border-black/10 bg-white p-8 shadow-sm"
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0071E3]/10">
          <Cloud className="h-7 w-7 text-[#0071E3]" />
        </div>
        <h1 className="mt-4 text-center text-lg font-semibold">Рабочее пространство</h1>
        <p className="mt-1 text-center text-xs text-[#86868B]">АИС ИНТЕГРАЦИЯ · Облако</p>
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
        <a
          href="/"
          className="mt-4 block text-center text-xs text-[#86868B] transition-colors hover:text-[#1D1D1F]"
        >
          ← На главную
        </a>
      </form>
    </div>
  )
}

function AreaPanel({ id, companyId }: { id: string; companyId: string | null }) {
  if (id === 'schemes') {
    return (
      <div className="flex h-full flex-col">
        <h2 className="mb-4 text-xl font-semibold tracking-tight">Редактор схем</h2>
        {companyId ? (
          <iframe
            src={`/scheme/?company_id=${encodeURIComponent(companyId)}`}
            title="Модуль исполнительных схем"
            allow="fullscreen"
            className="min-h-[70vh] w-full flex-1 rounded-2xl border border-black/10 bg-white"
          />
        ) : (
          <div className="rounded-2xl border border-black/10 bg-white p-6 text-sm text-[#6E6E73]">
            Выберите среду компании
          </div>
        )}
      </div>
    )
  }
  if (id === 'projects') {
    return <UserProjects companyId={companyId} />
  }

  if (id === 'files' || id === 'documents') {
    if (!companyId) {
      return (
        <div className="rounded-2xl border border-black/10 bg-white p-6 text-sm text-[#6E6E73]">
          Выберите среду компании
        </div>
      )
    }
    return <FsPanel companyId={companyId} section={id as 'files' | 'documents'} />
  }

  return <CompanyAnalytics companyId={companyId} />
}

/* ---------- раздел «Проекты»: объекты, где компания пользователя — участник ---------- */

const PROJECT_STAGE_CLS: Record<string, string> = {
  pre: 'bg-black/5 text-[#6E6E73]',
  design: 'bg-[#0071E3]/10 text-[#0071E3]',
  construction: 'bg-[#FF9F0A]/15 text-[#B07600]',
  operation: 'bg-green-100 text-green-700',
}

function UserProjects({ companyId }: { companyId: string | null }) {
  const [projects, setProjects] = useState<CloudProject[] | null>(null)
  const [stages, setStages] = useState<Record<string, string>>({})
  const [open, setOpen] = useState<CloudProject | null>(null)
  const [tab, setTab] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    setOpen(null)
    setTab('')
    setErr('')
    if (!companyId) {
      setProjects([])
      return
    }
    setProjects(null)
    cloudProjects(companyId)
      .then((r) => {
        setProjects(r.projects)
        setStages(r.stages)
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Ошибка загрузки'))
  }, [companyId])

  /* среда открытого объекта — инструменты по роли компании в объекте */
  if (open) {
    /* вкладки среды объекта — набор участника (по роли или заданный техподдержкой) */
    const tabs = AREAS.filter((a) => (open.my_areas ?? []).includes(a.id))
    /* во вкладке объекта «Исполнительные схемы» — список схем с просмотром,
       а не редактор; название вкладки отличается от раздела среды */
    const tabTitle = (id: string) => (id === 'schemes' ? 'Исполнительная документация' : '')
    const cur = tabs.some((t) => t.id === tab) ? tab : (tabs[0]?.id ?? '')
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen(null)}
          className="mb-4 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#6E6E73] transition-colors hover:bg-black/5"
        >
          <ArrowLeft className="h-4 w-4" />
          К списку объектов
        </button>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Building2 className="h-6 w-6 shrink-0 text-[#0071E3]" />
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold tracking-tight">
              <span className="mr-1.5 text-[#86868B]">#{open.num}</span>
              {open.name}
            </h2>
            {open.address && (
              <div className="truncate text-xs text-[#86868B]">{open.address}</div>
            )}
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${PROJECT_STAGE_CLS[open.stage] ?? PROJECT_STAGE_CLS.pre}`}
          >
            {stages[open.stage] ?? open.stage}
          </span>
          {open.my_role_title && (
            <span className="rounded-full bg-[#0071E3]/10 px-2.5 py-1 text-[11px] font-medium text-[#0071E3]">
              {open.my_role_title}
            </span>
          )}
        </div>
        {open.description && (
          <p className="mb-5 max-w-3xl text-sm text-[#6E6E73]">{open.description}</p>
        )}
        {tabs.length === 0 ? (
          <div className="rounded-2xl border border-black/10 bg-white px-6 py-8 text-sm text-[#86868B]">
            Нет доступных инструментов — права вашей учётной записи не пересекаются с
            инструментами роли «{open.my_role_title ?? open.my_role}».
          </div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap gap-1.5">
              {tabs.map((t) => {
                const Icon = t.icon
                const active = cur === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                      active ? 'bg-[#0071E3] text-white' : 'bg-white text-[#1D1D1F] hover:bg-black/5'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tabTitle(t.id) || t.title}
                  </button>
                )
              })}
            </div>
            {cur === 'schemes' ? (
              /* исполнительная документация: реестр актов + схемы */
              <ExecDocs companyId={companyId ?? ''} project={open} />
            ) : cur === 'analytics' ? (
              /* аналитика только по этому объекту */
              <AnalyticsView projects={[open]} stages={stages} single />
            ) : cur === 'ird' ? (
              /* исходно-разрешительная документация объекта */
              <ObjPanel companyId={companyId ?? ''} projectId={open.id} kind="ird" />
            ) : cur === 'documentation' ? (
              /* проектная и рабочая документация этого объекта по стадиям */
              <ProjectDocs companyId={companyId ?? ''} projectId={open.id} />
            ) : cur === 'journals' ? (
              /* журналы работ этого объекта: ОЖР + спецжурналы */
              <JournalPanel companyId={companyId ?? ''} projectId={open.id} />
            ) : cur === 'control' ? (
              /* стройконтроль, авторский надзор, ОТиТБ, цифровой контроль, допуски */
              <ControlPanel companyId={companyId ?? ''} projectId={open.id} />
            ) : cur === 'mach' ? (
              /* машины и механизмы на строительстве */
              <MachinesPanel companyId={companyId ?? ''} projectId={open.id} />
            ) : cur === 'skud' ? (
              /* контроль и управление доступом: сотрудники, транспорт, камеры, вывоз */
              <SkudPanel companyId={companyId ?? ''} projectId={open.id} />
            ) : cur === 'stock' ? (
              /* склад этого объекта */
              <ObjPanel companyId={companyId ?? ''} projectId={open.id} kind="stock" />
            ) : (
              cur && <AreaPanel id={cur} companyId={companyId} />
            )}
          </>
        )}
      </div>
    )
  }

  return (
    <div>
      <h2 className="mb-2 text-xl font-semibold tracking-tight">Проекты</h2>
      <p className="mb-6 text-sm text-[#6E6E73]">
        Объекты, в которых ваша компания назначена участником
      </p>
      {err && (
        <div className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{err}</div>
      )}
      {projects === null ? (
        <div className="text-sm text-[#86868B]">Загрузка…</div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 px-6 py-10 text-center text-sm text-[#86868B]">
          Пока нет объектов — техническая поддержка добавит вашу компанию участником объекта
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setOpen(p)
                setTab('')
              }}
              className="rounded-2xl border border-black/10 bg-white p-5 text-left transition-colors hover:border-[#0071E3]/40 hover:shadow-sm"
            >
              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0071E3]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">
                    <span className="mr-1.5 text-[#86868B]">#{p.num}</span>
                    {p.name}
                  </div>
                  {p.address && (
                    <div className="mt-0.5 truncate text-xs text-[#86868B]">{p.address}</div>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${PROJECT_STAGE_CLS[p.stage] ?? PROJECT_STAGE_CLS.pre}`}
                    >
                      {stages[p.stage] ?? p.stage}
                    </span>
                    {p.my_role_title && (
                      <span className="rounded-full bg-[#0071E3]/10 px-2.5 py-1 text-[11px] font-medium text-[#0071E3]">
                        {p.my_role_title}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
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
      await cloudChangePassword(current, next)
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
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Текущий пароль</span>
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

/* ---------- панель техподдержки: выбор чужой среды ---------- */

function SupportPanel({
  ctx,
  onEnter,
  onExit,
}: {
  ctx: SupportCtx | null
  onEnter: (ctx: SupportCtx) => void
  onExit: () => void
}) {
  const [companies, setCompanies] = useState<CloudCompany[] | null>(null)
  const [members, setMembers] = useState<SupportMember[]>([])
  const [cid, setCid] = useState(ctx?.company.id ?? '')
  const [uid, setUid] = useState('')
  const [err, setErr] = useState('')

  useEffect(() => {
    cloudSupportCompanies()
      .then((r) => setCompanies(r.companies))
      .catch((e) => setErr(e instanceof Error ? e.message : 'Ошибка загрузки'))
  }, [])

  useEffect(() => {
    if (!cid) {
      setMembers([])
      return
    }
    cloudSupportUsers(cid)
      .then((r) => setMembers(r.users))
      .catch(() => setMembers([]))
    setUid('')
  }, [cid])

  const company = companies?.find((c) => c.id === cid)
  const member = members.find((m) => m.id === uid)

  return (
    <div className="max-w-lg">
      <h2 className="mb-2 text-xl font-semibold tracking-tight">Техническая поддержка</h2>
      <p className="mb-5 text-sm text-[#6E6E73]">
        Выберите компанию — откроется общая среда компании и её модули. Если дополнительно
        указать пользователя — откроется рабочая среда этого сотрудника.
      </p>
      {ctx && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-[#FF9F0A]/30 bg-[#FF9F0A]/8 px-4 py-3 text-sm">
          <Headset className="h-4 w-4 shrink-0 text-[#B07600]" />
          <span>
            Открыта среда: <b>{ctx.company.name}</b>
            {ctx.userName ? ` · ${ctx.userName}` : ' (общая)'}
          </span>
          <button
            type="button"
            onClick={onExit}
            className="ml-auto rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10"
          >
            Завершить сеанс
          </button>
        </div>
      )}
      {err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{err}</div>}
      <div className="space-y-4 rounded-2xl border border-black/10 bg-white p-6">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">Компания</span>
          <select
            className={inputCls}
            value={cid}
            onChange={(e) => setCid(e.target.value)}
          >
            <option value="">— выберите компанию —</option>
            {(companies ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (ИНН {c.inn})
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">
            Пользователь компании (необязательно)
          </span>
          <select
            className={inputCls}
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            disabled={!cid}
          >
            <option value="">— Общая среда компании —</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.login})
              </option>
            ))}
          </select>
        </label>
        {company && (
          <div className="text-xs text-[#86868B]">
            {member
              ? `Среда пользователя «${member.name}»: ${member.areas.length} разделов`
              : `Общая среда «${company.name}»: ${company.areas?.length ?? 0} разделов и подключённые модули`}
          </div>
        )}
        <button
          type="button"
          disabled={!company}
          onClick={() => {
            if (!company) return
            onEnter({ company, userName: member?.name, areas: member ? member.areas : (company.areas ?? []) })
          }}
          className="gloss-btn-primary rounded-xl px-6 py-2.5 text-sm font-medium disabled:opacity-40"
        >
          Открыть среду
        </button>
      </div>
    </div>
  )
}

export function CloudApp() {
  const [user, setUser] = useState<CloudUser | null>(null)
  const [page, setPage] = useState<Page | null>(null)
  const [supportCtx, setSupportCtx] = useState<SupportCtx | null>(null)
  const [booting, setBooting] = useState(true)
  const [mobileNav, setMobileNav] = useState(false)
  const [companyId, setCompanyId] = useState('')
  const callRef = useRef<CallHandle>(null)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMin, setChatMin] = useState(false)
  const [incoming, setIncoming] = useState<string | null>(null)
  const [callPhase, setCallPhase] = useState<Phase>('idle')
  const [callPortalEl, setCallPortalEl] = useState<HTMLElement | null>(null)
  const [night, setNight] = useState(() => localStorage.getItem('cloud_night') === '1')
  const toggleNight = () => {
    setNight((v) => {
      localStorage.setItem('cloud_night', v ? '0' : '1')
      return !v
    })
  }

  useEffect(() => {
    cloudMe()
      .then(setUser)
      .catch(() => {})
      .finally(() => setBooting(false))
  }, [])

  const activeCompany =
    user?.companies.find((c) => c.id === companyId) ?? user?.companies[0] ?? null

  /* действующая среда: своя либо открытая техподдержкой */
  const effCompany: CloudCompany | null = supportCtx?.company ?? activeCompany

  /* разделы активной среды: права пользователя ∩ инструменты ролей компании;
     в режиме техподдержки — инструменты выбранной среды */
  const allowedAreas = useMemo(() => {
    const set = supportCtx ? supportCtx.areas : (activeCompany?.areas ?? user?.areas ?? [])
    return AREAS.filter((a) => set.includes(a.id))
  }, [user, activeCompany, supportCtx])

  const currentPage: Page | null =
    page && (page.kind !== 'area' || allowedAreas.some((a) => a.id === page.id))
      ? page
      : allowedAreas[0]
        ? { kind: 'area', id: allowedAreas[0].id }
        : { kind: 'password' }

  if (booting) {
    return (
      <div className="flex min-h-[125vh] items-center justify-center text-sm text-[#6E6E73]">
        Загрузка…
      </div>
    )
  }

  if (!user) return <LoginForm onLogin={setUser} />

  /* переключатель Online — приём обращений и звонков техподдержки */
  const toggleOnline = async () => {
    try {
      const r = await cloudSupportOnline(!user.online)
      setUser({ ...user, online: r.online })
    } catch {
      /* сеть — состояние не меняем */
    }
  }

  const navBtn = (active: boolean) =>
    `flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
      active ? 'bg-[#0071E3] text-white' : 'text-[#1D1D1F] hover:bg-black/5'
    }`

  const nav = (
    <>
      <div className="px-1.5 pb-1 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
        Рабочее пространство
      </div>
      <button
        type="button"
        className={`${navBtn(false)} ${incoming ? 'call-blink' : ''}`}
        onClick={() => {
          setChatOpen(true)
          setMobileNav(false)
        }}
      >
        <MessageSquare className="h-4 w-4" />
        {incoming ? 'Входящий вызов' : 'Мессенджер'}
      </button>
      {allowedAreas.length === 0 && (
        <div className="rounded-xl bg-amber-50 px-3.5 py-3 text-xs text-amber-700">
          Нет доступных разделов — обратитесь к администратору
        </div>
      )}
      {allowedAreas.map((a) => {
        const Icon = a.icon
        return (
          <button
            key={a.id}
            type="button"
            className={navBtn(currentPage?.kind === 'area' && currentPage.id === a.id)}
            onClick={() => {
              setPage({ kind: 'area', id: a.id })
              setMobileNav(false)
            }}
          >
            <Icon className="h-4 w-4" />
            {a.title}
          </button>
        )
      })}
      <div className="px-1.5 pt-4 pb-1 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
        Аккаунт
      </div>
      <button
        type="button"
        className={navBtn(currentPage?.kind === 'profile')}
        onClick={() => {
          setPage({ kind: 'profile' })
          setMobileNav(false)
        }}
      >
        <UserCircle className="h-4 w-4" />
        Профиль
      </button>
      <button
        type="button"
        className={navBtn(currentPage?.kind === 'password')}
        onClick={() => {
          setPage({ kind: 'password' })
          setMobileNav(false)
        }}
      >
        <KeyRound className="h-4 w-4" />
        Сменить пароль
      </button>
      {user.support && (
        <>
          <div className="px-1.5 pt-4 pb-1 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
            Сервис
          </div>
          <button
            type="button"
            className={navBtn(currentPage?.kind === 'projects')}
            onClick={() => {
              setPage({ kind: 'projects' })
              setMobileNav(false)
            }}
          >
            <Building2 className="h-4 w-4" />
            Объекты
          </button>
          <button
            type="button"
            className={navBtn(currentPage?.kind === 'support')}
            onClick={() => {
              setPage({ kind: 'support' })
              setMobileNav(false)
            }}
          >
            <Headset className="h-4 w-4" />
            Техподдержка
          </button>
          <button
            type="button"
            onClick={() => void toggleOnline()}
            title="Приём обращений и звонков техподдержки"
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
              user.online
                ? 'bg-green-50 text-green-700 hover:bg-green-100'
                : 'text-[#6E6E73] hover:bg-black/5'
            }`}
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                user.online ? 'bg-green-500 shadow-[0_0_6px_rgba(52,199,89,.8)]' : 'bg-black/20'
              }`}
            />
            {user.online ? 'Online · принимаю' : 'Online — выкл'}
          </button>
        </>
      )}
    </>
  )

  return (
    <div className={`flex h-[125vh] overflow-hidden ${night ? 'cloud-night' : ''}`}>
      <aside className="hidden w-64 shrink-0 flex-col border-r border-black/10 bg-white md:flex">
        <div className="border-b border-black/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" className="h-7 w-auto" />
            <div>
              <div className="text-sm font-semibold">Облако</div>
              <div className="text-xs text-[#86868B]">{user.name}</div>
            </div>
            <button
              type="button"
              onClick={toggleNight}
              className="ml-auto rounded-lg p-1.5 text-[#6E6E73] transition-colors hover:bg-black/5"
              title={night ? 'Дневной режим' : 'Ночной режим'}
            >
              {night ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
          {supportCtx ? (
            <div className="mt-3">
              <div className="mb-1 text-[11px] font-medium text-[#86868B]">Среда техподдержки</div>
              <div className="rounded-lg bg-[#FF9F0A]/10 px-3 py-2 text-xs font-medium text-[#B07600]">
                {supportCtx.company.name}
                {supportCtx.userName && (
                  <div className="mt-0.5 text-[10px] text-[#86868B]">{supportCtx.userName}</div>
                )}
              </div>
            </div>
          ) : (
          user.companies.length > 0 && (
            <div className="mt-3">
              <div className="mb-1 text-[11px] font-medium text-[#86868B]">Среда компании</div>
              {user.companies.length === 1 ? (
                <div className="rounded-lg bg-[#0071E3]/8 px-3 py-2 text-xs font-medium text-[#0071E3]">
                  {activeCompany?.name}
                </div>
              ) : (
                <select
                  className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-2 text-xs font-medium outline-none focus:border-[#0071E3]"
                  value={activeCompany?.id ?? ''}
                  onChange={(e) => {
                    setCompanyId(e.target.value)
                    setPage(null)
                  }}
                >
                  {user.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">{nav}</nav>
        <div className="border-t border-black/10 p-3">
          <a
            href="/"
            className="mb-2 block rounded-xl px-3.5 py-2 text-sm text-[#6E6E73] transition-colors hover:bg-black/5"
          >
            На сайт ↗
          </a>
          <button
            type="button"
            onClick={async () => {
              await cloudLogout().catch(() => {})
              setUser(null)
              setPage(null)
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left text-sm text-red-600 transition-colors hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            Выйти
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* мобильная шапка */}
        <div className="flex items-center justify-between border-b border-black/10 bg-white px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="" className="h-6 w-auto" />
            <div>
              <div className="text-sm font-semibold">{user.name}</div>
              {effCompany && (
                <div className="text-[11px] text-[#86868B]">
                  {supportCtx ? 'ТП: ' : ''}{effCompany.name}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleNight}
              className="rounded-lg p-1.5 text-[#6E6E73] transition-colors hover:bg-black/5"
              title={night ? 'Дневной режим' : 'Ночной режим'}
            >
              {night ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileNav((v) => !v)}
              className="rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium"
            >
              Меню
            </button>
            <button
              type="button"
              onClick={async () => {
                await cloudLogout().catch(() => {})
                setUser(null)
                setPage(null)
              }}
              className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-600"
            >
              Выйти
            </button>
          </div>
        </div>
        {mobileNav && (
          <nav className="max-h-[50vh] space-y-1 overflow-y-auto border-b border-black/10 bg-white p-3 md:hidden">
            {nav}
          </nav>
        )}

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-10">
          {currentPage?.kind === 'projects' ? (
            <ProjectsPanel />
          ) : currentPage?.kind === 'support' ? (
            <SupportPanel
              ctx={supportCtx}
              onEnter={(c) => {
                setSupportCtx(c)
                setPage(null)
              }}
              onExit={() => {
                setSupportCtx(null)
                setPage(null)
              }}
            />
          ) : currentPage?.kind === 'area' ? (
            <>
              {supportCtx && (
                <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-[#FF9F0A]/30 bg-[#FF9F0A]/8 px-4 py-2.5 text-sm">
                  <Headset className="h-4 w-4 shrink-0 text-[#B07600]" />
                  <span>
                    Режим техподдержки: <b>{supportCtx.company.name}</b>
                    {supportCtx.userName ? ` · ${supportCtx.userName}` : ' · общая среда компании'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSupportCtx(null)
                      setPage(null)
                    }}
                    className="ml-auto rounded-lg bg-black/5 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-black/10"
                  >
                    Завершить сеанс
                  </button>
                </div>
              )}
              <AreaPanel id={currentPage.id} companyId={effCompany?.id ?? null} />
            </>
          ) : currentPage?.kind === 'profile' ? (
            <ProfilePanel user={user} onSaved={() => cloudMe().then(setUser)} />
          ) : (
            <PasswordPanel />
          )}
        </main>
      </div>
      {chatOpen && (
        <ChatWindow
          user={user}
          company={effCompany}
          onClose={() => setChatOpen(false)}
          min={chatMin}
          onToggleMin={() => setChatMin((v) => !v)}
          callActive={callPhase !== 'idle'}
          onAreaMount={setCallPortalEl}
          onStartCall={(mode, cid, cname, to) =>
            callRef.current?.startCall(mode, cid, cname, to)
          }
          onToggleOnline={user.support ? toggleOnline : undefined}
        />
      )}
      <CallManager
        ref={callRef}
        user={user}
        onIncoming={(caller) => {
          setIncoming(caller)
          if (caller) {
            setChatOpen(true)
            setChatMin(false)
          }
        }}
        onPhaseChange={setCallPhase}
        portalEl={callPortalEl}
        compact={chatMin}
      />
    </div>
  )
}

/* ---------- плавающее окно мессенджера ---------- */

function ChatWindow({
  user,
  company,
  onClose,
  min,
  onToggleMin,
  callActive,
  onAreaMount,
  onStartCall,
  onToggleOnline,
}: {
  user: CloudUser
  company: CloudCompany | null
  onClose: () => void
  min: boolean
  onToggleMin: () => void
  callActive: boolean
  onAreaMount: (el: HTMLElement | null) => void
  onStartCall: (m: 'audio' | 'video', cid: string, cname: string, to?: string) => void
  onToggleOnline?: () => void
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const [full, setFull] = useState(false)
  const winRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null)

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = winRef.current
    if (!el || (e.target as HTMLElement).closest('button')) return
    const r = el.getBoundingClientRect()
    drag.current = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !winRef.current) return
    const w = winRef.current.offsetWidth
    const nx = Math.min(
      Math.max(0, drag.current.ox + e.clientX - drag.current.sx),
      window.innerWidth - Math.min(w, 80),
    )
    const ny = Math.min(
      Math.max(0, drag.current.oy + e.clientY - drag.current.sy),
      window.innerHeight - 48,
    )
    setPos({ x: nx, y: ny })
  }
  const onPointerUp = () => {
    drag.current = null
  }

  return (
    <div
      ref={winRef}
      className={
        full
          ? 'fixed inset-3 z-40 flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white shadow-2xl'
          : `fixed right-4 bottom-4 z-40 flex w-[min(430px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white shadow-2xl ${
              min ? '' : 'h-[min(600px,calc(100vh-5rem))]'
            }`
      }
      style={!full && pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
    >
      <div
        className={`flex items-center justify-between border-b border-black/10 px-4 py-2.5 select-none ${
          full ? '' : 'cursor-move'
        }`}
        onPointerDown={full ? undefined : onPointerDown}
        onPointerMove={full ? undefined : onPointerMove}
        onPointerUp={full ? undefined : onPointerUp}
      >
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <MessageSquare className="h-4 w-4 shrink-0 text-[#0071E3]" />
          <span className="truncate">GoodOk.org</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setFull((v) => !v)
              if (min) onToggleMin()
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6E6E73] transition-colors hover:bg-black/5"
            aria-label={full ? 'В окно' : 'Развернуть на весь экран'}
          >
            {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setFull(false)
              onToggleMin()
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6E6E73] transition-colors hover:bg-black/5"
            aria-label={min ? 'Развернуть' : 'Свернуть'}
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6E6E73] transition-colors hover:bg-red-50 hover:text-red-600"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div
        ref={onAreaMount}
        className={
          min
            ? callActive
              ? 'relative h-11 shrink-0'
              : 'hidden'
            : 'relative min-h-0 flex-1'
        }
      >
        <div className={min ? 'hidden' : 'h-full'}>
          <Messenger
            user={user}
            company={company}
            onStartCall={onStartCall}
            onToggleOnline={onToggleOnline}
          />
        </div>
      </div>
    </div>
  )
}

/* ---------- аналитика по объектам ---------- */

const ANALYTICS_STAGE_ORDER = ['pre', 'design', 'construction', 'operation']

function fmtTs(ts: number): string {
  return ts ? new Date(ts * 1000).toLocaleDateString('ru-RU') : '—'
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-5">
      <div className="text-xs font-medium text-[#86868B]">{label}</div>
      <div className="mt-2 truncate text-2xl font-semibold tracking-tight">{value}</div>
      {sub && <div className="mt-1 text-xs text-[#0071E3]">{sub}</div>}
    </div>
  )
}

/* сводка по набору объектов: один объект (single) или все объекты компании */
function AnalyticsView({
  projects,
  stages,
  single,
}: {
  projects: CloudProject[]
  stages: Record<string, string>
  single?: boolean
}) {
  const companies = new Map<string, string>()
  const roleCount: Record<string, { title: string; n: number }> = {}
  let intsOn = 0
  let intsAll = 0
  for (const p of projects) {
    for (const m of p.companies) {
      companies.set(m.company_id, m.company_name)
      const rc = roleCount[m.role] ?? { title: m.role_title || m.role, n: 0 }
      rc.n += 1
      roleCount[m.role] = rc
    }
    intsAll += p.integrations.length
    intsOn += p.integrations.filter((i) => i.enabled).length
  }
  const stageCount = (s: string) => projects.filter((p) => p.stage === s).length
  const stageTitle = (s: string) => stages[s] ?? s

  if (single) {
    const p = projects[0]
    if (!p) return null
    const pIntsOn = p.integrations.filter((i) => i.enabled).length
    return (
      <div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Стадия" value={stageTitle(p.stage)} sub={`создан ${fmtTs(p.created)}`} />
          <StatCard label="Участников" value={String(p.companies.length)} sub="компаний в объекте" />
          <StatCard
            label="Интеграции"
            value={`${pIntsOn} / ${p.integrations.length}`}
            sub="включено из настроенных"
          />
          <StatCard label="Обновлён" value={fmtTs(p.updated)} sub="последнее изменение" />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
            <div className="border-b border-black/10 bg-[#FAFAFC] px-4 py-3 text-xs font-medium text-[#6E6E73]">
              Компании-участники
            </div>
            {p.companies.length === 0 ? (
              <div className="px-4 py-5 text-sm text-[#86868B]">Участники не назначены</div>
            ) : (
              <table className="w-full text-left text-sm">
                <tbody>
                  {p.companies.map((m) => (
                    <tr key={m.company_id} className="border-b border-black/5 last:border-0">
                      <td className="px-4 py-2.5 font-medium">{m.company_name}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span className="rounded-full bg-[#0071E3]/10 px-2.5 py-1 text-[11px] font-medium text-[#0071E3]">
                          {m.role_title}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
            <div className="border-b border-black/10 bg-[#FAFAFC] px-4 py-3 text-xs font-medium text-[#6E6E73]">
              Интеграции с внешними платформами
            </div>
            {p.integrations.length === 0 ? (
              <div className="px-4 py-5 text-sm text-[#86868B]">Интеграции не настроены</div>
            ) : (
              <table className="w-full text-left text-sm">
                <tbody>
                  {p.integrations.map((i, idx) => (
                    <tr key={idx} className="border-b border-black/5 last:border-0">
                      <td className="px-4 py-2.5 font-medium">{i.platform || i.url || '—'}</td>
                      <td className="max-w-0 truncate px-4 py-2.5 text-[#6E6E73]">{i.url}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            i.enabled ? 'bg-green-50 text-green-700' : 'bg-black/5 text-[#86868B]'
                          }`}
                        >
                          {i.enabled ? 'Вкл' : 'Выкл'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Объектов всего"
          value={String(projects.length)}
          sub={stageCount('construction') > 0 ? `${stageCount('construction')} на стадии «${stageTitle('construction')}»` : undefined}
        />
        <StatCard
          label="Компаний-участников"
          value={String(companies.size)}
          sub={`${projects.reduce((n, p) => n + p.companies.length, 0)} назначений ролей`}
        />
        <StatCard label="Интеграций включено" value={`${intsOn} / ${intsAll}`} sub="по всем объектам" />
        <StatCard
          label="Объектов в эксплуатации"
          value={String(stageCount('operation'))}
          sub={stageCount('design') > 0 ? `${stageCount('design')} в проектировании` : undefined}
        />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
          <div className="border-b border-black/10 bg-[#FAFAFC] px-4 py-3 text-xs font-medium text-[#6E6E73]">
            Объекты компании
          </div>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/5 text-xs text-[#86868B]">
                <th className="px-4 py-2.5 font-medium">Объект</th>
                <th className="px-4 py-2.5 font-medium">Стадия</th>
                <th className="px-4 py-2.5 font-medium">Роль компании</th>
                <th className="px-4 py-2.5 text-right font-medium">Участн.</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-b border-black/5 last:border-0">
                  <td className="max-w-0 truncate px-4 py-2.5 font-medium">
                    <span className="mr-1 text-[#86868B]">#{p.num}</span>
                    {p.name}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${PROJECT_STAGE_CLS[p.stage] ?? PROJECT_STAGE_CLS.pre}`}>
                      {stageTitle(p.stage)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-[#6E6E73]">{p.my_role_title ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right text-[#6E6E73]">{p.companies.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-hidden rounded-2xl border border-black/10 bg-white">
          <div className="border-b border-black/10 bg-[#FAFAFC] px-4 py-3 text-xs font-medium text-[#6E6E73]">
            По стадиям
          </div>
          <div className="space-y-2.5 p-4">
            {ANALYTICS_STAGE_ORDER.map((s) => {
              const n = stageCount(s)
              const pct = projects.length ? Math.round((n / projects.length) * 100) : 0
              return (
                <div key={s}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-[#6E6E73]">{stageTitle(s)}</span>
     
                    <span className="font-medium">{n}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-black/5">
                    <div className="h-full rounded-full bg-[#0071E3]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
            {Object.keys(roleCount).length > 0 && (
              <div className="mt-4 border-t border-black/10 pt-3">
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
                  Роли участников
                </div>
                {Object.values(roleCount)
                  .sort((a, b) => b.n - a.n)
                  .slice(0, 6)
                  .map((r) => (
                    <div key={r.title} className="flex items-center justify-between py-0.5 text-xs">
                      <span className="truncate text-[#6E6E73]">{r.title}</span>
                      <span className="ml-2 font-medium">{r.n}</span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/* раздел «Аналитика» боковой панели: сводка по всем объектам компании */
function CompanyAnalytics({ companyId }: { companyId: string | null }) {
  const [projects, setProjects] = useState<CloudProject[] | null>(null)
  const [stages, setStages] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')

  useEffect(() => {
    setErr('')
    setStages({})
    if (!companyId) {
      setProjects([])
      return
    }
    setProjects(null)
    cloudProjects(companyId)
      .then((r) => {
        setProjects(r.projects)
        setStages(r.stages)
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Ошибка загрузки'))
  }, [companyId])

  return (
    <div>
      <h2 className="mb-2 text-xl font-semibold tracking-tight">Аналитика</h2>
      <p className="mb-6 text-sm text-[#6E6E73]">Сводка по всем объектам компании</p>
      {err && (
        <div className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600">{err}</div>
      )}
      {!companyId ? (
        <div className="rounded-2xl border border-black/10 bg-white p-6 text-sm text-[#6E6E73]">
          Выберите среду компании
        </div>
      ) : projects === null ? (
        <div className="text-sm text-[#86868B]">Загрузка…</div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-black/15 px-6 py-10 text-center text-sm text-[#86868B]">
          Компания пока не назначена участником ни одного объекта
        </div>
      ) : (
        <AnalyticsView projects={projects} stages={stages} />
      )}
    </div>
  )
}

/* вкладка «П и РД»: документация объекта по стадиям — проектная и рабочая */
function ProjectDocs({ companyId, projectId }: { companyId: string; projectId: string }) {
  const [stage, setStage] = useState<'dev' | 'p' | 'exp' | 'rd'>('dev')
  return (
    <div>
      <div className="mb-4 flex gap-1.5">
        {(
          [
            ['dev', 'Разработка'],
            ['p', 'Стадия П'],
            ['exp', 'Экспертиза'],
            ['rd', 'Стадия РД'],
          ] as const
        ).map(([id, t]) => (
          <button
            key={id}
            type="button"
            onClick={() => setStage(id)}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              stage === id ? 'bg-[#0071E3] text-white' : 'bg-white text-[#1D1D1F] hover:bg-black/5'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      {stage === 'dev' ? (
        /* среда разработки ПД: модели, нормоконтроль, коллизии */
        <DevPanel companyId={companyId} projectId={projectId} />
      ) : (
        <FsPanel
          key={stage}
          companyId={companyId}
          section="documentation"
          projectId={projectId}
          stage={stage}
        />
      )}
    </div>
  )
}

/* вкладка «Исполнительная документация»: реестр актов + исполнительные схемы */
function ExecDocs({
  companyId,
  project,
}: {
  companyId: string
  project: CloudProject
}) {
  const [sub, setSub] = useState<'acts' | 'schemes' | 'vor' | 'vom'>('acts')
  return (
    <div>
      <div className="mb-4 flex gap-1.5">
        {(
          [
            ['acts', 'Реестр актов'],
            ['schemes', 'Исполнительные схемы'],
            ['vor', 'ВОР'],
            ['vom', 'Ведомость материалов'],
          ] as const
        ).map(([id, t]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSub(id)}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
              sub === id ? 'bg-[#0071E3] text-white' : 'bg-white text-[#1D1D1F] hover:bg-black/5'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      {sub === 'acts' ? (
        <ObjPanel companyId={companyId} projectId={project.id} kind="acts" />
      ) : sub === 'schemes' ? (
        <SchemeList companyId={companyId} project={project} />
      ) : (
        <ObjPanel companyId={companyId} projectId={project.id} kind={sub} />
      )}
    </div>
  )
}
