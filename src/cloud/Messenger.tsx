import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, Paperclip, Send, Video } from 'lucide-react'
import {
  cloudMembers,
  cloudMessages,
  cloudSendFile,
  cloudSendText,
  type ChatMessage,
  type CloudCompany,
  type CloudMember,
  type CloudUser,
} from './api'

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

export function Messenger({
  user,
  company,
  onStartCall,
}: {
  user: CloudUser
  company: CloudCompany | null
  onStartCall: (mode: 'audio' | 'video', companyId: string, companyName: string) => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [members, setMembers] = useState<CloudMember[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const afterRef = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const companyId = company?.id ?? ''

  const scrollDown = useCallback(() => {
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ block: 'end' }))
  }, [])

  /* загрузка участников */
  useEffect(() => {
    if (!companyId) return
    cloudMembers(companyId)
      .then((r) => setMembers(r.members))
      .catch(() => {})
  }, [companyId])

  /* polling сообщений */
  useEffect(() => {
    if (!companyId) {
      setMessages([])
      return
    }
    let stop = false
    afterRef.current = 0
    setMessages([])

    const pump = async () => {
      try {
        const r = await cloudMessages(companyId, afterRef.current)
        if (r.messages.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.seq))
            const fresh = r.messages.filter((m) => !seen.has(m.seq))
            return fresh.length ? [...prev, ...fresh] : prev
          })
          afterRef.current = Math.max(...r.messages.map((m) => m.seq))
          scrollDown()
        }
      } catch {
        /* повторим */
      }
      if (!stop) setTimeout(pump, 3000)
    }
    void pump()
    return () => {
      stop = true
    }
  }, [companyId, scrollDown])

  const send = async () => {
    const t = text.trim()
    if (!t || !companyId) return
    setSending(true)
    try {
      await cloudSendText(companyId, t)
      setText('')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Не удалось отправить')
    } finally {
      setSending(false)
    }
  }

  const sendFile = async (f: File) => {
    if (!companyId) return
    setSending(true)
    try {
      await cloudSendFile(companyId, text.trim(), f)
      setText('')
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Не удалось загрузить файл')
    } finally {
      setSending(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  if (!company) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl border border-black/10 bg-white p-8 text-sm text-[#86868B]">
        Нет доступных компаний — обратитесь к администратору
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-black/10 bg-white">
      {/* шапка */}
      <div className="flex items-center justify-between border-b border-black/10 px-5 py-3">
        <div>
          <div className="text-sm font-semibold">Мессенджер · {company.name}</div>
          <div className="text-xs text-[#86868B]">
            {members.map((m) => (m.position ? `${m.name} (${m.position})` : m.name)).join(', ')}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onStartCall('audio', company.id, company.name)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0071E3]/10 text-[#0071E3] transition-colors hover:bg-[#0071E3]/20"
            title="Аудиозвонок"
          >
            <Mic className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onStartCall('video', company.id, company.name)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0071E3]/10 text-[#0071E3] transition-colors hover:bg-[#0071E3]/20"
            title="Видеозвонок"
          >
            <Video className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* сообщения */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-[#F5F5F7] px-4 py-4">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center text-sm text-[#86868B]">
            Сообщений пока нет — напишите первым
          </div>
        )}
        {messages.map((m) => {
          const own = m.from === user.id
          return (
            <div key={m.seq} className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                  own ? 'bg-[#0071E3] text-white' : 'bg-white text-[#1D1D1F]'
                }`}
              >
                {!own && (
                  <div className="mb-0.5 text-[11px] font-medium text-[#0071E3]">
                    {m.from_name}
                    {members.find((x) => x.id === m.from)?.position && (
                      <span className="font-normal text-[#86868B]">
                        {' '}
                        · {members.find((x) => x.id === m.from)?.position}
                      </span>
                    )}
                  </div>
                )}
                {m.file && (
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
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6E6E73] transition-colors hover:bg-black/5"
            title="Прикрепить файл"
          >
            <Paperclip className="h-5 w-5" />
          </button>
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
            placeholder="Сообщение…"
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
  )
}
