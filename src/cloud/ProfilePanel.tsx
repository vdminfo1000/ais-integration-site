import { useRef, useState } from 'react'
import { Check, FileText, Paperclip, Trash2, UserCircle } from 'lucide-react'
import {
  cloudProfileFileDel,
  cloudProfileFileUrl,
  cloudProfileSave,
  cloudProfileUpload,
  type CloudUser,
  type ProfileFile,
} from './api'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

const fmtSize = (n: number) =>
  n > 1048576 ? `${(n / 1048576).toFixed(1)} МБ` : `${Math.max(1, Math.round(n / 1024))} КБ`

const fmtTs = (ts: number) => (ts ? new Date(ts * 1000).toLocaleDateString('ru-RU') : '')

const CATS: { id: string; title: string; hint: string }[] = [
  { id: 'ecp', title: 'ЭЦП', hint: 'файл сертификата электронной подписи' },
  { id: 'mcd', title: 'МЧД', hint: 'машиночитаемая доверенность' },
  { id: 'nostroy', title: 'НОСТРОЙ', hint: 'документы о членстве в НОСТРОЙ' },
  { id: 'nopriz', title: 'НОПРИЗ', hint: 'документы о членстве в НОПРИЗ' },
  { id: 'razryad', title: 'Разряды', hint: 'документы о профессиональных разрядах' },
]

export function ProfilePanel({ user, onSaved }: { user: CloudUser; onSaved?: () => void }) {
  const prof = user.profile ?? { fio: '', inn: '', snils: '', files: [] }
  const [fio, setFio] = useState(prof.fio || user.name)
  const [inn, setInn] = useState(prof.inn)
  const [snils, setSnils] = useState(prof.snils)
  const [files, setFiles] = useState<ProfileFile[]>(prof.files)
  const [saving, setSaving] = useState(false)
  const [okMsg, setOkMsg] = useState('')
  const [err, setErr] = useState('')
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({})

  const save = async () => {
    setSaving(true)
    setErr('')
    setOkMsg('')
    try {
      await cloudProfileSave({ fio, inn, snils })
      setOkMsg('Данные сохранены')
      onSaved?.()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не удалось сохранить')
    } finally {
      setSaving(false)
    }
  }

  const upload = async (cat: string, f: File | undefined) => {
    if (!f) return
    setErr('')
    try {
      const r = await cloudProfileUpload(cat, f)
      setFiles((l) => [...l, r.file])
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Не удалось загрузить')
    }
    const el = fileRefs.current[cat]
    if (el) el.value = ''
  }

  const del = async (fid: string) => {
    try {
      await cloudProfileFileDel(fid)
      setFiles((l) => l.filter((x) => x.id !== fid))
    } catch {
      setErr('Не удалось удалить файл')
    }
  }

  return (
    <div className="max-w-3xl">
      <h2 className="mb-6 flex items-center gap-2 text-xl font-semibold tracking-tight">
        <UserCircle className="h-6 w-6 text-[#0071E3]" />
        Профиль участника
      </h2>

      <div className="space-y-4">
        <div className="rounded-2xl border border-black/10 bg-white p-5">
          <div className="mb-3 text-xs font-semibold tracking-wide text-[#86868B] uppercase">
            Данные
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block sm:col-span-3">
              <span className="mb-1 block text-xs font-medium text-[#6E6E73]">ФИО</span>
              <input className={inputCls} value={fio} onChange={(e) => setFio(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[#6E6E73]">ИНН</span>
              <input
                className={inputCls}
                inputMode="numeric"
                value={inn}
                onChange={(e) => setInn(e.target.value.replace(/\D/g, '').slice(0, 12))}
                placeholder="12 цифр"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-[#6E6E73]">СНИЛС</span>
              <input
                className={inputCls}
                inputMode="numeric"
                value={snils}
                onChange={(e) => setSnils(e.target.value.replace(/\D/g, '').slice(0, 11))}
                placeholder="11 цифр без разделителей"
              />
            </label>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0062c4] disabled:opacity-50"
            >
              <Check className="h-4 w-4" /> {saving ? 'Сохранение…' : 'Сохранить'}
            </button>
            {okMsg && <span className="text-sm text-emerald-600">{okMsg}</span>}
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-5">
          <div className="mb-3 text-xs font-semibold tracking-wide text-[#86868B] uppercase">
            Документы
          </div>
          <div className="space-y-3">
            {CATS.map((c) => {
              const catFiles = files.filter((f) => f.cat === c.id)
              return (
                <div key={c.id} className="rounded-xl bg-[#F5F5F7] px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{c.title}</div>
                      <div className="truncate text-xs text-[#86868B]">{c.hint}</div>
                    </div>
                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-[#0071E3] shadow-sm transition-colors hover:bg-[#0071E3]/5">
                      <Paperclip className="h-3.5 w-3.5" />
                      Прикрепить
                      <input
                        ref={(el) => {
                          fileRefs.current[c.id] = el
                        }}
                        type="file"
                        className="hidden"
                        onChange={(e) => void upload(c.id, e.target.files?.[0])}
                      />
                    </label>
                  </div>
                  {catFiles.length > 0 && (
                    <div className="mt-2 flex flex-col gap-1">
                      {catFiles.map((f) => (
                        <div key={f.id} className="flex items-center gap-2 text-xs">
                          <a
                            href={cloudProfileFileUrl(f.id)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-w-0 items-center gap-1.5 text-[#0071E3] hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{f.name}</span>
                          </a>
                          <span className="shrink-0 text-black/35">
                            {fmtSize(f.size)} · {fmtTs(f.ts)}
                          </span>
                          <button
                            type="button"
                            title="Удалить"
                            onClick={() => void del(f.id)}
                            className="ml-auto inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-black/35 transition-colors hover:bg-black/5 hover:text-red-500"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {err && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-600">
          {err}
        </div>
      )}
    </div>
  )
}
