import { useState } from 'react'
import { fieldLabel } from './fieldLabels'

export type Json = string | number | boolean | null | Json[] | { [k: string]: Json }

interface SectionEditorProps {
  sectionTitle: string
  data: Json
  onSave: (data: Json) => Promise<void>
}

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] outline-none transition-colors focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/20'

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

function StringListEditor({
  items,
  onChange,
}: {
  items: string[]
  onChange: (v: string[]) => void
}) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <input
            className={inputCls}
            value={item}
            onChange={(e) =>
              onChange(items.map((v, j) => (j === i ? e.target.value : v)))
            }
          />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="shrink-0 rounded-xl bg-red-50 px-3 text-sm text-red-600 transition-colors hover:bg-red-100"
            title="Удалить"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, ''])}
        className="rounded-xl bg-[#0071E3]/10 px-3.5 py-2 text-sm font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/20"
      >
        + Добавить
      </button>
    </div>
  )
}

function FieldEditor({
  fieldKey,
  value,
  onChange,
  depth,
}: {
  fieldKey: string
  value: Json
  onChange: (v: Json) => void
  depth: number
}) {
  const label = fieldLabel(fieldKey)

  if (typeof value === 'string') {
    const long = value.length > 60 || fieldKey === 'lead' || fieldKey === 'summary'
    return (
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">{label}</span>
        {long ? (
          <textarea
            className={`${inputCls} min-h-20 resize-y`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            className={inputCls}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </label>
    )
  }

  if (typeof value === 'number') {
    return (
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">{label}</span>
        <input
          type="number"
          className={inputCls}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </label>
    )
  }

  if (typeof value === 'boolean') {
    return (
      <label className="flex items-center gap-2.5">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[#0071E3]"
          checked={value}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="text-xs font-medium text-[#6E6E73]">{label}</span>
      </label>
    )
  }

  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === 'string')) {
      return (
        <div>
          <span className="mb-1.5 block text-xs font-medium text-[#6E6E73]">{label}</span>
          <StringListEditor
            items={value as string[]}
            onChange={(v) => onChange(v)}
          />
        </div>
      )
    }
    return (
      <div>
        <span className="mb-2 block text-xs font-semibold text-[#1D1D1F]">
          {label} <span className="font-normal text-[#86868B]">({value.length})</span>
        </span>
        <div className="space-y-3">
          {value.map((item, i) => (
            <div
              key={i}
              className="rounded-2xl border border-black/10 bg-[#FAFAFC] p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#86868B]">
                  Элемент {i + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onChange(value.filter((_, j) => j !== i))}
                  className="rounded-lg bg-red-50 px-2.5 py-1 text-xs text-red-600 transition-colors hover:bg-red-100"
                >
                  Удалить
                </button>
              </div>
              <FieldEditor
                fieldKey={fieldKey}
                value={item}
                onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))}
                depth={depth + 1}
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              onChange([...value, clone(value[0] ?? {})])
            }
            className="rounded-xl bg-[#0071E3]/10 px-3.5 py-2 text-sm font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/20"
          >
            + Добавить элемент
          </button>
        </div>
      </div>
    )
  }

  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
    const wrapCls =
      depth === 0
        ? 'space-y-5'
        : 'grid gap-4 sm:grid-cols-2'
    return (
      <div className={wrapCls}>
        {entries.map(([k, v]) => {
          const isComplex = typeof v === 'object' && v !== null
          return (
            <div key={k} className={isComplex ? 'sm:col-span-2' : ''}>
              <FieldEditor
                fieldKey={k}
                value={v}
                onChange={(nv) => onChange({ ...value, [k]: nv })}
                depth={depth + 1}
              />
            </div>
          )
        })}
      </div>
    )
  }

  return null
}

export function SectionEditor({ sectionTitle, data, onSave }: SectionEditorProps) {
  const [draft, setDraft] = useState<Json>(() => clone(data))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const handleSave = async () => {
    setSaving(true)
    setMessage(null)
    try {
      await onSave(draft)
      setMessage({ ok: true, text: 'Сохранено. Изменения уже на сайте.' })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Ошибка сохранения' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{sectionTitle}</h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDraft(clone(data))}
            className="rounded-xl px-4 py-2 text-sm text-[#6E6E73] transition-colors hover:bg-black/5"
          >
            Сбросить
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="gloss-btn-primary rounded-xl px-6 py-2.5 text-sm font-medium disabled:opacity-50"
          >
            {saving ? 'Сохранение…' : 'Сохранить'}
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`mb-5 rounded-xl px-4 py-3 text-sm ${
            message.ok
              ? 'bg-green-50 text-green-700'
              : 'bg-red-50 text-red-600'
          }`}
        >
          {message.text}
        </div>
      )}

      <FieldEditor
        fieldKey=""
        value={draft}
        onChange={setDraft}
        depth={0}
      />
    </div>
  )
}
