import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { DEFAULT_CONTENT, type SiteContent } from './content'

type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue }

function isPlainObject(v: unknown): v is Record<string, JsonValue> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Объекты сливаются рекурсивно, массивы и примитивы заменяются целиком. */
export function deepMerge<T>(base: T, override: unknown): T {
  if (Array.isArray(override)) return override as T
  if (isPlainObject(override) && isPlainObject(base)) {
    const out: Record<string, JsonValue> = { ...(base as Record<string, JsonValue>) }
    for (const [k, v] of Object.entries(override)) {
      out[k] = k in out ? deepMerge(out[k], v) : v
    }
    return out as T
  }
  return (override === undefined ? base : override) as T
}

const ContentContext = createContext<SiteContent>(DEFAULT_CONTENT)

export function useContent(): SiteContent {
  return useContext(ContentContext)
}

export function ContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<SiteContent>(DEFAULT_CONTENT)

  useEffect(() => {
    let cancelled = false
    fetch('/api/?action=content', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((overrides) => {
        if (!cancelled && isPlainObject(overrides)) {
          setContent(deepMerge(DEFAULT_CONTENT, overrides))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    document.title = content.meta.title
    const metaDesc = document.querySelector('meta[name="description"]')
    if (metaDesc) metaDesc.setAttribute('content', content.meta.description)
  }, [content.meta.title, content.meta.description])

  return (
    <ContentContext.Provider value={content}>
      {children}
    </ContentContext.Provider>
  )
}
