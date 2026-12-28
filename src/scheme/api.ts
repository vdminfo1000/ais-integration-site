import type { SchemeMeta, SchemePayload } from './types'

let csrfToken = ''

async function request<T>(action: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api/?action=${action}`, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      'X-CSRF-Token': csrfToken,
      ...(options.headers ?? {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError(res.status, (data as { error?: string }).error ?? 'Ошибка запроса')
  }
  return data as T
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface CloudUserInfo {
  id: string
  login: string
  name: string
  companies: { id: string; name: string; roles: string[] }[]
  support?: boolean
}

export async function cloudMe(): Promise<CloudUserInfo> {
  const r = await request<{ user: CloudUserInfo; csrf: string }>('cloud_me')
  csrfToken = r.csrf
  return r.user
}

/* ---------------- локальное хранилище (режим разработки) ---------------- */

const LS_KEY = 'ais_schemes_local'

interface LocalStore {
  schemes: (SchemePayload & { id: string; updated: number })[]
}

function lsRead(): LocalStore {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) return JSON.parse(raw) as LocalStore
  } catch { /* noop */ }
  return { schemes: [] }
}

function lsWrite(s: LocalStore) {
  localStorage.setItem(LS_KEY, JSON.stringify(s))
}

/* ---------------- общий интерфейс ---------------- */

export interface SchemeStore {
  mode: 'cloud' | 'local'
  list(): Promise<SchemeMeta[]>
  load(id: string): Promise<SchemePayload>
  save(p: SchemePayload & { id?: string }): Promise<string>
  remove(id: string): Promise<void>
}

export function localStore(): SchemeStore {
  return {
    mode: 'local',
    async list() {
      return lsRead().schemes
        .map((s) => ({ id: s.id, name: s.name, fileName: s.fileName, updated: s.updated, size: s.dxf.length }))
        .sort((a, b) => b.updated - a.updated)
    },
    async load(id) {
      const s = lsRead().schemes.find((x) => x.id === id)
      if (!s) throw new Error('Схема не найдена')
      return { name: s.name, fileName: s.fileName, dxf: s.dxf, stamps: s.stamps ?? [], volumes: s.volumes ?? [], materials: s.materials ?? [] }
    },
    async save(p) {
      const s = lsRead()
      const id = p.id || Math.random().toString(36).slice(2, 10)
      const idx = s.schemes.findIndex((x) => x.id === id)
      const rec = { ...p, id, updated: Date.now() }
      if (idx >= 0) s.schemes[idx] = rec
      else s.schemes.push(rec)
      lsWrite(s)
      return id
    },
    async remove(id) {
      const s = lsRead()
      s.schemes = s.schemes.filter((x) => x.id !== id)
      lsWrite(s)
    },
  }
}

export function cloudStore(companyId: string): SchemeStore {
  return {
    mode: 'cloud',
    async list() {
      const r = await request<{ schemes: SchemeMeta[] }>(
        `cloud_schemes&company_id=${encodeURIComponent(companyId)}`,
      )
      return r.schemes
    },
    async load(id) {
      const r = await request<{ scheme: SchemePayload }>(
        `cloud_scheme_get&id=${encodeURIComponent(id)}`,
      )
      return r.scheme
    },
    async save(p) {
      const r = await request<{ id: string }>('cloud_scheme_save', {
        method: 'POST',
        body: JSON.stringify({ company_id: companyId, ...p }),
      })
      return r.id
    },
    async remove(id) {
      await request('cloud_scheme_delete', {
        method: 'POST',
        body: JSON.stringify({ id }),
      })
    },
  }
}

/* ---------------- объекты и файловое хранилище ---------------- */

export interface ProjectRef {
  id: string
  num: number
  name: string
  stage?: string
}

export async function cloudProjects(companyId: string) {
  return request<{ projects: ProjectRef[] }>(
    `cloud_projects&company_id=${encodeURIComponent(companyId)}`,
  )
}

/* загрузка файла в раздел «Файлы» среды компании */
export async function cloudFsUpload(companyId: string, file: File, name: string) {
  const fd = new FormData()
  fd.append('company_id', companyId)
  fd.append('section', 'files')
  fd.append('parent', '')
  fd.append('name', name)
  fd.append('file', file)
  const res = await fetch('/api/?action=cloud_fs_upload', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
    body: fd,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError(res.status, (data as { error?: string }).error ?? 'Ошибка загрузки')
  }
}
