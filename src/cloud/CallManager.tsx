import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react'
import { cloudSignal, cloudSignals, type CloudUser, type Signal } from './api'

export interface CallHandle {
  startCall: (
    mode: 'audio' | 'video',
    companyId: string,
    companyName: string,
    toUserId?: string,
  ) => void
}

export type Phase = 'idle' | 'incoming' | 'active'

interface RemotePeer {
  userId: string
  name: string
  stream: MediaStream | null
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
}

const rand = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

export const CallManager = forwardRef<
  CallHandle,
  {
    user: CloudUser
    onIncoming?: (caller: string | null) => void
    onPhaseChange?: (phase: Phase) => void
    portalEl?: HTMLElement | null
    compact?: boolean
  }
>(function CallManager({ user, onIncoming, onPhaseChange, portalEl, compact }, ref) {
    const [phase, setPhase] = useState<Phase>('idle')
    const [mode, setMode] = useState<'audio' | 'video'>('video')
    const [callId, setCallId] = useState('')
    const [companyId, setCompanyId] = useState('')
    const [companyName, setCompanyName] = useState('')
    const [callerName, setCallerName] = useState('')
    const [remotes, setRemotes] = useState<RemotePeer[]>([])
    const [micOn, setMicOn] = useState(true)
    const [camOn, setCamOn] = useState(true)
    const [sharing, setSharing] = useState(false)
    const [expanded, setExpanded] = useState(false)
    const [error, setError] = useState('')

    const lastSeq = useRef(0)
    const peers = useRef(new Map<string, { pc: RTCPeerConnection; name: string }>())
    const localStream = useRef<MediaStream | null>(null)
    const screenTrack = useRef<MediaStreamTrack | null>(null)
    const callIdRef = useRef('')
    const companyIdRef = useRef('')
    const phaseRef = useRef<Phase>('idle')
    const callerIdRef = useRef('')
    const localVideoRef = useRef<HTMLVideoElement>(null)
    const seenCalls = useRef(new Set<string>())
    const supportTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

    phaseRef.current = phase
    callIdRef.current = callId
    companyIdRef.current = companyId

    /* ---------- WebRTC helpers ---------- */

    const setRemoteStream = useCallback((userId: string, name: string, stream: MediaStream | null) => {
      setRemotes((prev) => {
        const i = prev.findIndex((r) => r.userId === userId)
        if (i >= 0) {
          const next = [...prev]
          next[i] = { userId, name, stream }
          return next
        }
        return [...prev, { userId, name, stream }]
      })
    }, [])

    const removePeer = useCallback((userId: string) => {
      const p = peers.current.get(userId)
      if (p) {
        p.pc.close()
        peers.current.delete(userId)
      }
      setRemotes((prev) => prev.filter((r) => r.userId !== userId))
    }, [])

    const createPeer = useCallback(
      (userId: string, name: string): RTCPeerConnection => {
        let existing = peers.current.get(userId)
        if (existing) return existing.pc
        const pc = new RTCPeerConnection(RTC_CONFIG)
        peers.current.set(userId, { pc, name })
        pc.onicecandidate = (e) => {
          if (e.candidate) {
            void cloudSignal(
              companyIdRef.current,
              'ice',
              { call_id: callIdRef.current, candidate: e.candidate.toJSON() },
              userId,
            ).catch(() => {})
          }
        }
        pc.ontrack = (e) => {
          setRemoteStream(userId, name, e.streams[0] ?? null)
        }
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
            removePeer(userId)
          }
        }
        pc.onnegotiationneeded = () => {
          /* re-offer для треков, добавленных в ходе звонка (экран в аудиозвонке) */
          if (!pc.remoteDescription || pc.signalingState !== 'stable') return
          void (async () => {
            try {
              const offer = await pc.createOffer()
              await pc.setLocalDescription(offer)
              await cloudSignal(
                companyIdRef.current,
                'offer',
                { call_id: callIdRef.current, sdp: offer.sdp },
                userId,
              )
            } catch {
              /* ignore */
            }
          })()
        }
        if (localStream.current) {
          for (const t of localStream.current.getTracks()) pc.addTrack(t, localStream.current)
        }
        return pc
      },
      [removePeer, setRemoteStream],
    )

    const sendOffer = useCallback(
      async (userId: string, name: string) => {
        try {
          const pc = createPeer(userId, name)
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          await cloudSignal(
            companyIdRef.current,
            'offer',
            { call_id: callIdRef.current, sdp: offer.sdp },
            userId,
          )
        } catch {
          /* peer уйдёт по таймауту */
        }
      },
      [createPeer],
    )

    /* ---------- lifecycle ---------- */

    const endCall = useCallback(
      async (notify: boolean) => {
        if (notify && callIdRef.current && companyIdRef.current) {
          await cloudSignal(companyIdRef.current, 'call-end', {
            call_id: callIdRef.current,
          }).catch(() => {})
        }
        if (supportTimer.current) {
          clearTimeout(supportTimer.current)
          supportTimer.current = null
        }
        for (const [uid] of peers.current) removePeer(uid)
        peers.current.clear()
        localStream.current?.getTracks().forEach((t) => t.stop())
        localStream.current = null
        screenTrack.current?.stop()
        screenTrack.current = null
        setRemotes([])
        setPhase('idle')
        setCallId('')
        setSharing(false)
        setExpanded(false)
        setMicOn(true)
        setCamOn(true)
      },
      [removePeer],
    )

    const acquireMedia = useCallback(async (m: 'audio' | 'video') => {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: m === 'video',
      })
      localStream.current = stream
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream
      }
      return stream
    }, [])

    const startCall = useCallback(
      async (m: 'audio' | 'video', cid: string, cname: string, to?: string) => {
        if (phaseRef.current !== 'idle') return
        setError('')
        try {
          await acquireMedia(m)
        } catch {
          setError('Нет доступа к микрофону/камере')
          return
        }
        const id = rand()
        setCallId(id)
        setCompanyId(cid)
        setCompanyName(cname)
        setMode(m)
        setPhase('active')
        setRemotes([])
        await cloudSignal(cid, 'call-start', { call_id: id, mode: m }, to).catch(() => {})
        /* звонок в техподдержку: если никто не ответил за 45 сек — завершаем */
        if (to === 'support') {
          supportTimer.current = setTimeout(() => {
            if (peers.current.size === 0 && phaseRef.current === 'active') {
              setError('Техподдержка сейчас не в сети — обращение записано в чат «Техподдержка»')
              void endCall(false)
            }
          }, 45000)
        }
      },
      [acquireMedia],
    )

    useImperativeHandle(ref, () => ({ startCall }), [startCall])

    const acceptCall = useCallback(
      async (call_id: string, cid: string, cname: string, m: 'audio' | 'video') => {
        setError('')
        try {
          await acquireMedia(m)
        } catch {
          setError('Нет доступа к микрофону/камере')
          setPhase('idle')
          return
        }
        setCallId(call_id)
        setCompanyId(cid)
        setCompanyName(cname)
        setMode(m)
        setPhase('active')
        setRemotes([])
        /* сообщаем участникам — они пришлют offer (личный звонок — только звонившему) */
        await cloudSignal(cid, 'call-join', { call_id }, callerIdRef.current || undefined).catch(
          () => {},
        )
      },
      [acquireMedia],
    )

    /* ---------- signal pump ---------- */

    const handleSignal = useCallback(
      async (sig: Signal) => {
        const p = (sig.payload ?? {}) as Record<string, unknown>
        const cid = String(p.call_id ?? '')
        if (sig.from === user.id) return

        switch (sig.kind) {
          case 'call-start': {
            if (phaseRef.current !== 'idle' || seenCalls.current.has(cid)) return
            if (sig.to && sig.to !== user.id) return
            seenCalls.current.add(cid)
            callerIdRef.current = sig.from
            setCallId(cid)
            setCompanyId(sig.company_id)
            setCallerName(sig.from_name)
            setMode((p.mode as 'audio' | 'video') ?? 'video')
            const comp = user.companies.find((c) => c.id === sig.company_id)
            setCompanyName(comp?.name ?? (user.support ? 'Техподдержка' : ''))
            setPhase('incoming')
            break
          }
          case 'call-join': {
            /* я уже в звонке → отправляю offer новому участнику */
            if (phaseRef.current !== 'active' || cid !== callIdRef.current) return
            await sendOffer(sig.from, sig.from_name)
            break
          }
          case 'offer': {
            if (phaseRef.current !== 'active' || cid !== callIdRef.current || sig.to !== user.id)
              return
            const pc = createPeer(sig.from, sig.from_name)
            try {
              await pc.setRemoteDescription({ type: 'offer', sdp: String(p.sdp ?? '') })
              const answer = await pc.createAnswer()
              await pc.setLocalDescription(answer)
              await cloudSignal(
                sig.company_id,
                'answer',
                { call_id: cid, sdp: answer.sdp },
                sig.from,
              )
            } catch {
              /* ignore broken offer */
            }
            break
          }
          case 'answer': {
            if (cid !== callIdRef.current || sig.to !== user.id) return
            const pc = peers.current.get(sig.from)?.pc
            if (pc && pc.signalingState === 'have-local-offer') {
              await pc
                .setRemoteDescription({ type: 'answer', sdp: String(p.sdp ?? '') })
                .catch(() => {})
            }
            break
          }
          case 'ice': {
            if (cid !== callIdRef.current || sig.to !== user.id) return
            const pc = peers.current.get(sig.from)?.pc
            if (pc && p.candidate) {
              await pc.addIceCandidate(p.candidate as RTCIceCandidateInit).catch(() => {})
            }
            break
          }
          case 'call-leave': {
            if (cid !== callIdRef.current) return
            removePeer(sig.from)
            break
          }
          case 'call-end': {
            if (cid !== callIdRef.current) return
            await endCall(false)
            break
          }
        }
      },
      [user, createPeer, sendOffer, removePeer, endCall],
    )

    useEffect(() => {
      let stop = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const pump = async () => {
        if (stop) return
        try {
          const r = await cloudSignals(lastSeq.current)
          if (stop) return
          for (const s of r.signals) {
            if (s.seq > lastSeq.current) lastSeq.current = s.seq
            await handleSignal(s)
          }
        } catch {
          /* сеть/API недоступны — повторим */
        }
        if (!stop) timer = setTimeout(pump, 2000)
      }
      void pump()
      return () => {
        stop = true
        if (timer !== undefined) clearTimeout(timer)
      }
    }, [handleSignal])

    /* авто-отклонение входящего через 40 сек */
    useEffect(() => {
      if (phase !== 'incoming') return
      const t = setTimeout(() => setPhase('idle'), 40000)
      return () => clearTimeout(t)
    }, [phase])

    /* уведомляем родителя о входящем звонке (мигание кнопки мессенджера);
       колбэки — в ref'ах, чтобы effect не перезапускался от инлайн-функций */
    const cbRef = useRef({ onIncoming, onPhaseChange })
    cbRef.current = { onIncoming, onPhaseChange }
    useEffect(() => {
      cbRef.current.onIncoming?.(phase === 'incoming' ? callerName : null)
    }, [phase, callerName])
    useEffect(() => {
      cbRef.current.onPhaseChange?.(phase)
    }, [phase])

    /* ---------- media controls ---------- */

    const toggleMic = () => {
      const t = localStream.current?.getAudioTracks()[0]
      if (t) {
        t.enabled = !t.enabled
        setMicOn(t.enabled)
      }
    }

    const toggleCam = () => {
      const t = localStream.current?.getVideoTracks()[0]
      if (t) {
        t.enabled = !t.enabled
        setCamOn(t.enabled)
      }
    }

    const toggleShare = async () => {
      if (sharing) {
        /* вернуть камеру */
        const cam = localStream.current?.getVideoTracks()[0]
        if (cam) {
          for (const { pc } of peers.current.values()) {
            const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
            if (sender) await sender.replaceTrack(cam).catch(() => {})
          }
          if (localVideoRef.current) localVideoRef.current.srcObject = localStream.current
        }
        screenTrack.current?.stop()
        screenTrack.current = null
        setSharing(false)
        return
      }
      try {
        const disp = await navigator.mediaDevices.getDisplayMedia({ video: true })
        const track = disp.getVideoTracks()[0]
        if (!track) return
        screenTrack.current = track
        track.onended = () => void toggleShare()
        for (const { pc } of peers.current.values()) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
          if (sender) await sender.replaceTrack(track).catch(() => {})
          else pc.addTrack(track, localStream.current ?? disp)
        }
        /* показываем экран в локальном превью */
        const preview = new MediaStream([track])
        if (localVideoRef.current) localVideoRef.current.srcObject = preview
        setSharing(true)
      } catch {
        /* пользователь отменил выбор экрана */
      }
    }

    /* ---------- render ---------- */

    if (phase === 'idle' && !error) return null

    /* встроен в окно мессенджера или развёрнут на весь экран */
    const embedded = !expanded && !!portalEl
    const frame = embedded
      ? 'absolute inset-0 z-30'
      : 'fixed left-0 top-0 z-50 h-[125vh] w-[125vw]'

    const expandBtn = (dark: boolean) =>
      portalEl ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
            dark
              ? 'bg-white/15 text-white hover:bg-white/25'
              : 'bg-black/5 text-[#6E6E73] hover:bg-black/10'
          }`}
          aria-label={expanded ? 'Свернуть в окно' : 'На весь экран'}
        >
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      ) : null

    /* компактная полоса — окно мессенджера свёрнуто, звонок сворачивается с ним */
    if (compact && !expanded && portalEl && phase !== 'idle') {
      const bar = (
        <div className="absolute inset-0 z-30 flex items-center justify-between gap-2 border-t border-black/10 bg-[#0B1524] px-3">
          <div className="flex min-w-0 items-center gap-2">
            <Phone className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#34C759]" />
            <span className="truncate text-xs font-medium text-white">
              {phase === 'incoming'
                ? `Входящий: ${callerName}`
                : `${mode === 'video' ? 'Видео' : 'Аудио'} · ${companyName}`}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {phase === 'incoming' ? (
              <>
                <button
                  type="button"
                  onClick={() => setPhase('idle')}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-red-500 text-white"
                  aria-label="Отклонить"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => acceptCall(callId, companyId, companyName, mode)}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-green-500 text-white"
                  aria-label="Принять"
                >
                  <Phone className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMic}
                  className={`flex h-7 w-7 items-center justify-center rounded-full ${
                    micOn ? 'bg-white/15 text-white' : 'bg-red-500 text-white'
                  }`}
                  aria-label="Микрофон"
                >
                  {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void endCall(true)}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-red-500 text-white"
                  aria-label="Завершить"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              aria-label="На весь экран"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
          {/* звук собеседников продолжает играть в свёрнутом окне */}
          {remotes.map((r) => (
            <RemoteAudio key={r.userId} stream={r.stream} />
          ))}
        </div>
      )
      return (
        <>
          {error && (
            <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-red-600 px-5 py-3 text-sm text-white shadow-xl">
              {error}
              <button className="ml-3 underline" onClick={() => setError('')}>
                ×
              </button>
            </div>
          )}
          {createPortal(bar, portalEl)}
        </>
      )
    }

    const callUI = (
      <>
        {phase === 'incoming' && (
          <div
            className={`${frame} flex items-center justify-center bg-black/40 backdrop-blur-sm`}
          >
            <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl">
              <div className="mx-auto flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-[#0071E3]/10">
                <Phone className="h-7 w-7 text-[#0071E3]" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">Входящий звонок</h3>
              <p className="mt-1 text-sm text-[#6E6E73]">
                {callerName}
                {companyName ? ` · ${companyName}` : ''}
              </p>
              <p className="mt-0.5 text-xs text-[#86868B]">
                {mode === 'video' ? 'Видеозвонок' : 'Аудиозвонок'}
              </p>
              <div className="mt-6 flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => setPhase('idle')}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500 text-white transition-transform hover:scale-105"
                  aria-label="Отклонить"
                >
                  <PhoneOff className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => acceptCall(callId, companyId, companyName, mode)}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-green-500 text-white transition-transform hover:scale-105"
                  aria-label="Принять"
                >
                  <Phone className="h-5 w-5" />
                </button>
              </div>
              {expandBtn(false) && (
                <div className="mt-4 flex justify-center">{expandBtn(false)}</div>
              )}
            </div>
          </div>
        )}

        {phase === 'active' && (
          <div className={`${frame} flex flex-col bg-[#0B1524]`}>
            <div className="flex items-center justify-between px-4 py-2.5 text-white">
              <div className="text-sm font-medium">
                {mode === 'video' ? 'Видеозвонок' : 'Аудиозвонок'}
                {companyName ? ` · ${companyName}` : ''}
              </div>
              <div className="flex items-center gap-2">
                <div className="text-xs text-white/50">
                  {remotes.filter((r) => r.stream).length} участн.
                </div>
                {expandBtn(true)}
              </div>
            </div>

            <div className="relative flex-1 overflow-hidden p-3">
              <div className="grid h-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {remotes.length === 0 && (
                  <div className="col-span-full flex items-center justify-center text-sm text-white/60">
                    Ожидание участников…
                  </div>
                )}
                {remotes.map((r) => (
                  <RemoteVideo key={r.userId} name={r.name} stream={r.stream} />
                ))}
              </div>
              {/* локальное превью */}
              {mode === 'video' && (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`absolute rounded-xl border border-white/20 object-cover shadow-xl ${
                    embedded ? 'right-2 bottom-2 h-20 w-28' : 'right-6 bottom-6 h-32 w-44'
                  }`}
                />
              )}
            </div>

            <div className="flex items-center justify-center gap-3 pb-4">
              <button
                type="button"
                onClick={toggleMic}
                className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                  micOn ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-red-500 text-white'
                }`}
                aria-label="Микрофон"
              >
                {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
              </button>
              {mode === 'video' && (
                <button
                  type="button"
                  onClick={toggleCam}
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                    camOn ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-red-500 text-white'
                  }`}
                  aria-label="Камера"
                >
                  {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => void toggleShare()}
                className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                  sharing ? 'bg-[#0071E3] text-white' : 'bg-white/15 text-white hover:bg-white/25'
                }`}
                aria-label="Демонстрация экрана"
              >
                <MonitorUp className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => void endCall(true)}
                className="flex h-11 w-13 items-center justify-center rounded-full bg-red-500 text-white transition-transform hover:scale-105"
                aria-label="Завершить"
              >
                <PhoneOff className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </>
    )

    return (
      <>
        {error && (
          <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-red-600 px-5 py-3 text-sm text-white shadow-xl">
            {error}
            <button className="ml-3 underline" onClick={() => setError('')}>
              ×
            </button>
          </div>
        )}
        {embedded ? createPortal(callUI, portalEl) : callUI}
      </>
    )
  },
)

function RemoteAudio({ stream }: { stream: MediaStream | null }) {
  const ref = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream
  }, [stream])
  return <audio ref={ref} autoPlay className="hidden" />
}

function RemoteVideo({ name, stream }: { name: string; stream: MediaStream | null }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream
  }, [stream])
  return (
    <div className="relative overflow-hidden rounded-xl bg-black/40">
      {stream ? (
        <video ref={ref} autoPlay playsInline className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full min-h-32 items-center justify-center text-sm text-white/60">
          Подключение…
        </div>
      )}
      <div className="absolute bottom-2 left-2 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
        {name}
      </div>
    </div>
  )
}
