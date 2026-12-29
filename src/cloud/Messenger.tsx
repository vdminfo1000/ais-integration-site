import { useCallback, useEffect, useRef, useState } from 'react'
import { Headset, Mic, MonitorUp, Paperclip, Phone, Send, Square, Users, Video, X } from 'lucide-react'
import {
  cloudMembers,
  cloudMessages,
  cloudRemoveContact,
  cloudRequestStatus,
  cloudRequestTransfer,
  cloudSendFile,
  cloudSendText,
  cloudSupportAccept,
  cloudSupportStaff,
  type ChatMessage,
  type CloudCompany,
  type CloudMember,
  type CloudUser,
  type SupportRequest,
} from './api'

/* псевдо-чат «Обращения» — все заявки в техподдержку (только у сотрудников ТП) */
const REQUESTS_PEER: CloudMember = {
  id: '__requests__',
  login: 'support',
  name: 'Обращения',
  position: 'Все заявки в техподдержку',
  companies: [],
}

function peerApiId(peer: CloudMember | null): string {
  if (!peer) return ''
  return peer.id === '__requests__' ? 'support' : peer.id
}

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

function fmtTime(ts: number) {
  const d = new Date(ts * 1000)
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}

function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} КБ`
  return `${(bytes / 1048576).toFixed(1)} МБ`
}

function fmtDur(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function pickRecMime(candidates: string[]): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return ''
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) ?? ''
}

interface ActiveRec {
  kind: 'voice' | 'screen'
  recorder: MediaRecorder
  stream: MediaStream
  cleanup: () => void
}

export function Messenger({
  user,
  company,
  onStartCall,
  onToggleOnline,
}: {
  user: CloudUser
  company: CloudCompany | null
  onStartCall: (
    mode: 'audio' | 'video',
    companyId: string,
    companyName: string,
    toUserId?: string,
  ) => void
  /* сотрудник ТП: переключение приёма обращений */
  onToggleOnline?: () => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [contacts, setContacts] = useState<CloudMember[]>([])
  const [peer, setPeer] = useState<CloudMember | null>(null)
  const [request, setRequest] = useState<SupportRequest | null>(null)
  const [staff, setStaff] = useState<{ id: string; name: string; position?: string }[]>([])
  const [transferOpen, setTransferOpen] = useState(false)
  const [transferSeq, setTransferSeq] = useState<number | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const [attachOpen, setAttachOpen] = useState(false)
  const [rec, setRec] = useState<ActiveRec | null>(null)
  const [recSecs, setRecSecs] = useState(0)
  const [draftFile, setDraftFile] = useState<File | null>(null)
  const [draftUrl, setDraftUrl] = useState('')
  const afterRef = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const recRef = useRef<ActiveRec | null>(null)
  const recDiscard = useRef(false)
  const recTimerRef = useRef<number | undefined>(undefined)
  const companyId = company?.id ?? ''
  const apiTo = peerApiId(peer)
  const isRequests = apiTo === 'support'
  const isTicket = peer?.id.startsWith('req:') ?? false

  const scrollDown = useCallback(() => {
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ block: 'end' }))
  }, [])

  /* загрузка контактов — все пользователи общих сред компаний */
  const loadContacts = useCallback(() => {
    cloudMembers()
      .then((r) => setContacts(r.members.filter((m) => m.id !== r.me)))
      .catch(() => {})
  }, [])

  useEffect(() => {
    loadContacts()
  }, [loadContacts])

  /* polling сообщений (общий чат компании, личный диалог или «Обращения») */
  useEffect(() => {
    if (!companyId && !apiTo) {
      setMessages([])
      return
    }
    let stop = false
    let timer: ReturnType<typeof setTimeout> | undefined
    afterRef.current = 0
    setMessages([])
    setRequest(null)
    setTransferOpen(false)

    const pump = async () => {
      if (stop) return
      try {
        const r = await cloudMessages(companyId, afterRef.current, apiTo)
        if (stop) return
        if (r.full) {
          /* «Обращения»/тикет: сервер отдаёт всю ленту — статусы меняются задним числом */
          setMessages(r.messages)
          if (r.request) setRequest(r.request)
          scrollDown()
        } else if (r.messages.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.seq))
            const fresh = r.messages.filter((m) => !seen.has(m.seq))
            return fresh.length ? [...prev, ...fresh] : prev
          })
          afterRef.current = Math.max(...r.messages.map((m) => m.seq))
          scrollDown()
        }
        /* обновляем контакты — после «Принять» появляется новый собеседник */
        if (apiTo === 'support') loadContacts()
      } catch {
        /* повторим */
      }
      if (!stop) timer = setTimeout(pump, 3000)
    }
    void pump()
    return () => {
      stop = true
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [companyId, apiTo, scrollDown, loadContacts])

  const send = async () => {
    const t = text.trim()
    if (!t || (!companyId && !apiTo)) return
    setSending(true)
    try {
      await cloudSendText(companyId, t, apiTo)
      setText('')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Не удалось отправить')
    } finally {
      setSending(false)
    }
  }

  const sendFile = async (f: File) => {
    if (!companyId && !apiTo) return
    setSending(true)
    try {
      await cloudSendFile(companyId, text.trim(), f, apiTo)
      setText('')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Не удалось загрузить файл')
    } finally {
      setSending(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const clearDraft = () => {
    if (draftUrl) URL.revokeObjectURL(draftUrl)
    setDraftFile(null)
    setDraftUrl('')
  }

  /* запись голосового сообщения / демонстрации экрана через MediaRecorder */
  const beginRec = (kind: ActiveRec['kind'], stream: MediaStream, cleanup: () => void = () => {}) => {
    const mime = pickRecMime(
      kind === 'screen'
        ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
        : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'],
    )
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
    } catch {
      setNotice('Запись не поддерживается браузером')
      stream.getTracks().forEach((t) => t.stop())
      cleanup()
      return
    }
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      cleanup()
      recRef.current = null
      setRec(null)
      setRecSecs(0)
      if (recDiscard.current || chunks.length === 0) return
      const type = recorder.mimeType || (kind === 'screen' ? 'video/webm' : 'audio/webm')
      const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'mp4' : 'webm'
      const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '-')
      clearDraft()
      const f = new File(chunks, `${kind === 'screen' ? 'screen' : 'voice'}-${stamp}.${ext}`, { type })
      setDraftFile(f)
      setDraftUrl(URL.createObjectURL(f))
    }
    recDiscard.current = false
    recorder.start(250)
    const ar: ActiveRec = { kind, recorder, stream, cleanup }
    recRef.current = ar
    setRec(ar)
    setRecSecs(0)
    recTimerRef.current = window.setInterval(() => setRecSecs((s) => s + 1), 1000)
  }

  const stopRec = (keep: boolean) => {
    recDiscard.current = !keep
    if (recTimerRef.current !== undefined) {
      clearInterval(recTimerRef.current)
      recTimerRef.current = undefined
    }
    const r = recRef.current
    if (r && r.recorder.state !== 'inactive') r.recorder.stop()
  }

  const startVoiceRec = async () => {
    setAttachOpen(false)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setNotice('Запись аудио недоступна в этом браузере')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      beginRec('voice', stream)
    } catch {
      setNotice('Нет доступа к микрофону')
    }
  }

  const startScreenRec = async () => {
    setAttachOpen(false)
    if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === 'undefined') {
      setNotice('Запись экрана недоступна в этом браузере')
      return
    }
    let display: MediaStream
    try {
      display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
    } catch {
      return /* пользователь отменил выбор экрана */
    }
    /* голосовое сопровождение — микшируем микрофон со звуком вкладки/системы */
    let stream = display
    let cleanup = () => {}
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true })
      const ctx = new AudioContext()
      const dest = ctx.createMediaStreamDestination()
      ctx.createMediaStreamSource(mic).connect(dest)
      if (display.getAudioTracks().length > 0) {
        ctx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(dest)
      }
      stream = new MediaStream([...display.getVideoTracks(), ...dest.stream.getAudioTracks()])
      cleanup = () => {
        mic.getTracks().forEach((t) => t.stop())
        void ctx.close()
      }
    } catch {
      /* без голоса — пишем только экран */
    }
    beginRec('screen', stream, cleanup)
    /* «Завершить показ» в интерфейсе браузера — останавливаем и сохраняем запись */
    const vt = display.getVideoTracks()[0]
    if (vt) vt.onended = () => stopRec(true)
  }

  /* остановка записи при размонтировании */
  useEffect(
    () => () => {
      if (recTimerRef.current !== undefined) clearInterval(recTimerRef.current)
      const r = recRef.current
      if (r && r.recorder.state !== 'inactive') {
        recDiscard.current = true
        try {
          r.recorder.stop()
        } catch {
          /* уже остановлен */
        }
      }
    },
    [],
  )

  const acceptRequest = async (seq: number) => {
    try {
      const r = await cloudSupportAccept(seq)
      loadContacts()
      /* открываем тикет — он появится в контактах после обновления */
      cloudMembers()
        .then((m) => {
          setContacts(m.members.filter((x) => x.id !== m.me))
          const t = m.members.find((x) => x.id === r.contact)
          if (t) setPeer(t)
        })
        .catch(() => {})
      const mm = await cloudMessages(companyId, 0, 'support')
      setMessages(mm.messages)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Не удалось принять обращение')
    }
  }

  const reqId = peer?.id.startsWith('req:') ? peer.id.slice(4) : ''

  const setStatus = async (status: 'work' | 'done') => {
    if (!reqId) return
    try {
      const r = await cloudRequestStatus(reqId, status)
      setRequest(r.request)
      if (status === 'done') {
        loadContacts()
        setPeer(null)
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Не удалось сменить статус')
    }
  }

  const transfer = async (uid: string) => {
    if (!reqId) return
    try {
      await cloudRequestTransfer(reqId, uid)
      setTransferOpen(false)
      loadContacts()
      setPeer(null)
      setNotice('Обращение передано')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Не удалось передать обращение')
    }
  }

  const loadStaff = () => {
    if (staff.length === 0) {
      cloudSupportStaff()
        .then((r) => setStaff(r.staff))
        .catch(() => {})
    }
  }

  const openTransfer = () => {
    if (!transferOpen) loadStaff()
    setTransferOpen((v) => !v)
  }

  /* передача неназначенного обращения прямо из «Обращений» */
  const transferUnassigned = async (m: ChatMessage, uid: string) => {
    try {
      await cloudRequestTransfer(m.req ?? '', uid, m.req ? undefined : m.seq)
      setTransferSeq(null)
      loadContacts()
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Не удалось передать обращение')
    }
  }

  const removeContact = async (uid: string) => {
    try {
      await cloudRemoveContact(uid)
      if (peer?.id === uid) setPeer(null)
      loadContacts()
    } catch {
      /* тихо */
    }
  }

  if (!company) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl border border-black/10 bg-white p-8 text-sm text-[#86868B]">
        Нет доступных компаний — обратитесь к администратору
      </div>
    )
  }

  const itemCls = (active: boolean) =>
    `w-full rounded-xl px-2.5 py-2 text-left transition-colors ${
      active ? 'bg-[#0071E3]/10' : 'hover:bg-black/5'
    }`

  return (
    <div className="flex h-full overflow-hidden rounded-2xl border border-black/10 bg-white">
      {/* список контактов */}
      <div className="flex w-36 shrink-0 flex-col border-r border-black/10 sm:w-44">
        <div className="flex items-center justify-between gap-1 border-b border-black/10 px-3 py-2.5">
          <span className="text-[11px] font-semibold tracking-wide text-[#86868B] uppercase">
            Контакты
          </span>
          {user.support && onToggleOnline && (
            <button
              type="button"
              onClick={onToggleOnline}
              title="Приём обращений и звонков техподдержки"
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                user.online
                  ? 'bg-green-100 text-green-700 hover:bg-green-200'
                  : 'bg-black/5 text-[#86868B] hover:bg-black/10'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  user.online ? 'bg-green-500 shadow-[0_0_4px_rgba(52,199,89,.9)]' : 'bg-black/30'
                }`}
              />
              Online
            </button>
          )}
        </div>
        <div className="flex-1 space-y-0.5 overflow-y-auto p-1.5">
          <button type="button" onClick={() => setPeer(null)} className={itemCls(!peer)}>
            <div className="flex items-center gap-1.5 text-[13px] font-medium">
              <Users className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
              <span className="truncate">Общий чат</span>
            </div>
            <div className="mt-0.5 truncate pl-5 text-[10px] text-[#86868B]">{company.name}</div>
          </button>
          {user.support && (
            <button
              type="button"
              onClick={() => setPeer(REQUESTS_PEER)}
              className={itemCls(peer?.id === '__requests__')}
            >
              <div className="flex items-center gap-1.5 text-[13px] font-medium">
                <Headset className="h-3.5 w-3.5 shrink-0 text-[#E8730C]" />
                <span className="truncate">Обращения</span>
              </div>
              <div className="mt-0.5 truncate pl-5 text-[10px] text-[#86868B]">
                Все заявки в техподдержку
              </div>
            </button>
          )}
          {contacts.map((c) => {
            const isTicket = c.id.startsWith('req:')
            const isRequestContact = !isTicket && c.companies?.includes('Обращение')
            return (
              <div key={c.id} className="group relative">
                <button
                  type="button"
                  onClick={() => setPeer(c)}
                  className={itemCls(peer?.id === c.id)}
                >
                  <div className="flex items-center gap-1.5 truncate text-[13px] font-medium">
                    {c.id === 'support' && (
                      <Headset className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
                    )}
                    <span className="truncate">{c.name}</span>
                    {isTicket && c.status === 'work' && (
                      <span className="shrink-0 rounded-full bg-[#0071E3]/10 px-1.5 text-[9px] font-semibold text-[#0071E3]">
                        в работе
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[10px] text-[#86868B]">
                    {c.position || c.companies?.join(', ') || c.login}
                  </div>
                </button>
                {isRequestContact && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      void removeContact(c.id)
                    }}
                    className="absolute top-1 right-1 hidden h-4 w-4 items-center justify-center rounded-full text-[#86868B] group-hover:flex hover:bg-red-50 hover:text-red-500"
                    title="Удалить контакт"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )
          })}
          {contacts.length === 0 && !user.support && (
            <div className="px-2.5 py-3 text-[11px] text-[#86868B]">Нет контактов</div>
          )}
        </div>
      </div>

      {/* чат */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* шапка */}
        <div className="flex items-center justify-between border-b border-black/10 px-4 py-2.5">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">
              {peer ? peer.name : `Общий чат · ${company.name}`}
            </div>
            <div className="truncate text-[11px] text-[#86868B]">
              {peer
                ? [peer.position, ...(peer.companies ?? [])].filter(Boolean).join(' · ')
                : `${contacts.length + 1} уч.`}
            </div>
          </div>
          <div className="flex shrink-0 gap-1.5">
            {peer?.id !== '__requests__' && (
              <>
                <button
                  type="button"
                  onClick={() => onStartCall('audio', company.id, company.name, apiTo || undefined)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0071E3]/10 text-[#0071E3] transition-colors hover:bg-[#0071E3]/20"
                  title="Аудиозвонок"
                >
                  <Mic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall('video', company.id, company.name, apiTo || undefined)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0071E3]/10 text-[#0071E3] transition-colors hover:bg-[#0071E3]/20"
                  title="Видеозвонок"
                >
                  <Video className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* панель статусов обращения — у назначенного сотрудника */}
        {isTicket && user.support && (
          <div className="relative flex items-center gap-1.5 border-b border-black/10 bg-[#FAFAFC] px-3 py-1.5">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                request?.status === 'done'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-[#0071E3]/10 text-[#0071E3]'
              }`}
            >
              {request?.status === 'done' ? 'Выполнено' : 'В работе'}
            </span>
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => void setStatus('work')}
              disabled={request?.status === 'work'}
              className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:bg-black/5 disabled:text-[#0071E3]"
            >
              В работе
            </button>
            <button
              type="button"
              onClick={() => void setStatus('done')}
              className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:bg-green-50 hover:text-green-700"
            >
              Выполнено
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={openTransfer}
                className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:bg-black/5"
              >
                Передать ▾
              </button>
              {transferOpen && (
                <div className="absolute top-full right-0 z-20 mt-1 w-56 overflow-hidden rounded-xl border border-black/10 bg-white shadow-xl">
                  <div className="border-b border-black/5 px-3 py-1.5 text-[10px] font-semibold text-[#86868B] uppercase">
                    Передать сотруднику
                  </div>
                  {staff.length === 0 && (
                    <div className="px-3 py-2 text-[11px] text-[#86868B]">
                      Нет других сотрудников ТП
                    </div>
                  )}
                  {staff.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => void transfer(s.id)}
                      className="flex w-full flex-col px-3 py-2 text-left hover:bg-black/5"
                    >
                      <span className="text-[12px] font-medium">{s.name}</span>
                      {s.position && (
                        <span className="text-[10px] text-[#86868B]">{s.position}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* сообщения */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-[#F5F5F7] px-4 py-4">
          {messages.length === 0 && (
            <div className="flex h-full items-center justify-center text-sm text-[#86868B]">
              Сообщений пока нет — напишите первым
            </div>
          )}
          {messages.map((m) => {
            const own = m.from === user.id
            /* обращение в «Обращениях»: красным — отправлено, пока все были офлайн/заняты */
            const unhandled = isRequests && user.support && !m.accepted_by && !!m.missed
            const isCall = m.kind === 'call'
            return (
              <div key={m.seq} className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    own
                      ? 'bg-[#0071E3] text-white'
                      : unhandled
                        ? 'border border-red-300 bg-red-50 text-[#1D1D1F]'
                        : 'bg-white text-[#1D1D1F]'
                  }`}
                >
                  {(!own || isRequests) && (
                    <div className="mb-0.5 text-[11px] font-medium text-[#0071E3]">
                      {m.req_num != null && (
                        <span className="mr-1 rounded bg-[#FF9F0A]/15 px-1.5 py-px font-semibold text-[#B07600]">
                          #{m.req_num}
                        </span>
                      )}
                      {m.from_name}
                      {m.from_company && (
                        <span className="font-normal text-[#86868B]"> · {m.from_company}</span>
                      )}
                      {!m.from_company && contacts.find((x) => x.id === m.from)?.position && (
                        <span className="font-normal text-[#86868B]">
                          {' '}
                          · {contacts.find((x) => x.id === m.from)?.position}
                        </span>
                      )}
                    </div>
                  )}
                  {isCall && (
                    <div className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-[#6E6E73]">
                      <Phone className="h-3.5 w-3.5" />
                      Звонок
                    </div>
                  )}
                  {m.file && m.file.mime?.startsWith('audio/') && (
                    <audio
                      controls
                      preload="metadata"
                      src={`/api/?action=cloud_file&id=${m.file.id}`}
                      className="mb-1 w-60 max-w-full"
                    />
                  )}
                  {m.file && m.file.mime?.startsWith('video/') && (
                    <video
                      controls
                      preload="metadata"
                      src={`/api/?action=cloud_file&id=${m.file.id}`}
                      className="mb-1 max-h-64 w-72 max-w-full rounded-xl bg-black"
                    />
                  )}
                  {m.file && !m.file.mime?.startsWith('audio/') && !m.file.mime?.startsWith('video/') && (
                    <a
                      href={`/api/?action=cloud_file&id=${m.file.id}`}
                      className={`mb-1 flex items-center gap-2 rounded-xl px-3 py-2 ${
                        own ? 'bg-white/15' : 'bg-[#F5F5F7]'
                      }`}
                    >
                      <Paperclip className="h-4 w-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium underline-offset-2 hover:underline">
                          {m.file.name}
                        </span>
                        <span className={`text-[11px] ${own ? 'text-white/70' : 'text-[#86868B]'}`}>
                          {fmtSize(m.file.size)}
                        </span>
                      </span>
                    </a>
                  )}
                  {m.text && <div className="break-words whitespace-pre-wrap">{m.text}</div>}
                  {isRequests && user.support && (
                    m.req_status === 'done' ? (
                      <div className="mt-1.5 rounded-lg bg-green-100 px-2 py-1 text-[11px] font-semibold text-green-800">
                        Выполнено
                        {(m.req_assignee_name ?? m.accepted_name)
                          ? `: ${m.req_assignee_name ?? m.accepted_name}`
                          : ''}
                      </div>
                    ) : m.accepted_by ? (
                      <div className="mt-1.5 rounded-lg bg-green-50 px-2 py-1 text-[11px] font-medium text-green-700">
                        Принято: {m.req_assignee_name ?? m.accepted_name ?? 'техподдержка'}
                      </div>
                    ) : (
                      <div className="relative mt-1.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void acceptRequest(m.seq)}
                          className="gloss-btn-primary rounded-lg px-3 py-1 text-[11px] font-medium"
                        >
                          Принять
                        </button>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              loadStaff()
                              setTransferSeq(transferSeq === m.seq ? null : m.seq)
                            }}
                            className="rounded-lg border border-black/10 bg-white px-3 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:bg-black/5"
                          >
                            Передать ▾
                          </button>
                          {transferSeq === m.seq && (
                            <div className="absolute bottom-full left-0 z-20 mb-1 w-56 overflow-hidden rounded-xl border border-black/10 bg-white shadow-xl">
                              <div className="border-b border-black/5 px-3 py-1.5 text-[10px] font-semibold text-[#86868B] uppercase">
                                Передать сотруднику
                              </div>
                              {staff.length === 0 && (
                                <div className="px-3 py-2 text-[11px] text-[#86868B]">
                                  Нет других сотрудников ТП
                                </div>
                              )}
                              {staff.map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => void transferUnassigned(m, s.id)}
                                  className="flex w-full flex-col px-3 py-2 text-left hover:bg-black/5"
                                >
                                  <span className="text-[12px] font-medium">{s.name}</span>
                                  {s.position && (
                                    <span className="text-[10px] text-[#86868B]">{s.position}</span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  )}
                  {own && isRequests && !m.accepted_by && !user.support && (
                    <div className="mt-1 text-[10px] text-white/70">Ожидает ответа техподдержки</div>
                  )}
                  <div
                    className={`mt-1 text-right text-[10px] ${
                      own ? 'text-white/60' : 'text-[#86868B]'
                    }`}
                  >
                    {fmtTime(m.ts)}
                  </div>
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>

        {/* ввод */}
        <div className="border-t border-black/10 p-3">
          {notice && (
            <div className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
              {notice}
              <button className="ml-2" onClick={() => setNotice('')}>
                ×
              </button>
            </div>
          )}
          {rec && (
            <div className="mb-2 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2">
              <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-500" />
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-red-700">
                {rec.kind === 'voice' ? 'Запись голосового сообщения' : 'Запись экрана'} ·{' '}
                {fmtDur(recSecs)}
              </span>
              <button
                type="button"
                onClick={() => stopRec(true)}
                className="flex items-center gap-1 rounded-lg bg-red-500 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-red-600"
              >
                <Square className="h-3 w-3 fill-current" />
                Стоп
              </button>
              <button
                type="button"
                onClick={() => stopRec(false)}
                className="flex h-6 w-6 items-center justify-center rounded-full text-red-400 transition-colors hover:bg-red-100"
                title="Отменить запись"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {draftFile && !rec && (
            <div className="mb-2 rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/5 px-3 py-2">
              <div className="flex items-center gap-2">
                {draftFile.type.startsWith('video/') ? (
                  <MonitorUp className="h-4 w-4 shrink-0 text-[#0071E3]" />
                ) : (
                  <Mic className="h-4 w-4 shrink-0 text-[#0071E3]" />
                )}
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#1D1D1F]">
                  {draftFile.type.startsWith('video/') ? 'Запись экрана' : 'Голосовое сообщение'} ·{' '}
                  {fmtSize(draftFile.size)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const f = draftFile
                    clearDraft()
                    void sendFile(f)
                  }}
                  className="gloss-btn-primary rounded-lg px-3 py-1 text-[11px] font-medium"
                >
                  Отправить
                </button>
                <button
                  type="button"
                  onClick={clearDraft}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#86868B] transition-colors hover:bg-black/5"
                  title="Удалить запись"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {draftUrl &&
                (draftFile.type.startsWith('video/') ? (
                  <video controls src={draftUrl} className="mt-2 max-h-44 w-full rounded-lg bg-black" />
                ) : (
                  <audio controls src={draftUrl} className="mt-2 w-full" />
                ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void sendFile(f)
              }}
            />
            <div className="relative">
              {attachOpen && (
                <>
                  <div className="fixed left-0 top-0 z-10 h-[125vh] w-[125vw]" onClick={() => setAttachOpen(false)} />
                  <div className="absolute bottom-full left-0 z-20 mb-2 w-60 overflow-hidden rounded-xl border border-black/10 bg-white shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setAttachOpen(false)
                        fileRef.current?.click()
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] font-medium text-[#1D1D1F] hover:bg-black/5"
                    >
                      <Paperclip className="h-4 w-4 text-[#0071E3]" />
                      Прикрепить файл
                    </button>
                    <button
                      type="button"
                      onClick={() => void startVoiceRec()}
                      className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] font-medium text-[#1D1D1F] hover:bg-black/5"
                    >
                      <Mic className="h-4 w-4 text-[#0071E3]" />
                      Голосовое сообщение
                    </button>
                    <button
                      type="button"
                      onClick={() => void startScreenRec()}
                      className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13px] font-medium text-[#1D1D1F] hover:bg-black/5"
                    >
                      <MonitorUp className="h-4 w-4 text-[#0071E3]" />
                      Запись экрана
                    </button>
                  </div>
                </>
              )}
              <button
                type="button"
                onClick={() => setAttachOpen((o) => !o)}
                disabled={rec !== null}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6E6E73] transition-colors hover:bg-black/5 disabled:opacity-40"
                title="Прикрепить"
              >
                <Paperclip className="h-5 w-5" />
              </button>
            </div>
            <input
              className={inputCls}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send()
                }
              }}
              placeholder={peer ? `Сообщение для ${peer.name}…` : 'Сообщение…'}
              disabled={sending}
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={sending || !text.trim()}
              className="gloss-btn-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-50"
              title="Отправить"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
