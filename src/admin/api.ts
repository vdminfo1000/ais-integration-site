import { DEFAULT_CONTENT, type SiteContent, type SiteSection } from '../data/content'
import { deepMerge } from '../data/ContentContext'

export interface AdminUser {
  id: string
  login: string
  role: 'admin' | 'editor'
  sections: string[]
}

let csrfToken = ''

export function getCsrf(): string {
  return csrfToken
}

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

export async function apiLogin(login: string, password: string) {
  const r = await request<{ user: AdminUser; csrf: string }>('login', {
    method: 'POST',
    body: JSON.stringify({ login, password }),
  })
  csrfToken = r.csrf
  return r.user
}

export async function apiMe(): Promise<AdminUser> {
  const r = await request<{ user: AdminUser; csrf: string }>('me')
  csrfToken = r.csrf
  return r.user
}

export async function apiLogout() {
  await request('logout', { method: 'POST' })
  csrfToken = ''
}

export async function apiGetContent(): Promise<SiteContent> {
  const res = await fetch('/api/?action=content', { credentials: 'same-origin' })
  const overrides = res.ok ? await res.json().catch(() => ({})) : {}
  return deepMerge(DEFAULT_CONTENT, overrides)
}

export async function apiSaveSection(section: SiteSection, data: unknown) {
  await request('save_section', {
    method: 'POST',
    body: JSON.stringify({ section, data }),
  })
}

export async function apiListUsers() {
  return request<{ users: AdminUser[]; allSections: string[] }>('users')
}

export interface UserPayload {
  id?: string
  login: string
  password?: string
  role: 'admin' | 'editor'
  sections: string[]
}

export async function apiSaveUser(payload: UserPayload) {
  await request('save_user', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function apiDeleteUser(id: string) {
  await request('delete_user', {
    method: 'POST',
    body: JSON.stringify({ id }),
  })
}

export async function apiChangePassword(current: string, next: string) {
  await request('change_password', {
    method: 'POST',
    body: JSON.stringify({ current, new: next }),
  })
}

/* ---------------- облачное рабочее пространство ---------------- */

export interface CloudCompany {
  id: string
  inn: string
  name: string
  roles: string[]
  areas?: string[]
  /* администратор облака (техподдержка) */
  admin?: boolean
}

export interface CloudUser {
  id: string
  login: string
  name: string
  position?: string
  areas: string[]
  companies: CloudCompany[]
}

export async function apiListCloudUsers() {
  return request<{
    users: CloudUser[]
    allAreas: string[]
    allRoles: string[]
    roleAreas: Record<string, string[]>
    companies: CloudCompany[]
  }>('cloud_users')
}

export interface CloudUserPayload {
  id?: string
  login: string
  name?: string
  position?: string
  password?: string
  areas: string[]
  companies: string[]
}

export async function apiSaveCloudUser(payload: CloudUserPayload) {
  await request('cloud_save_user', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function apiDeleteCloudUser(id: string) {
  await request('cloud_delete_user', {
    method: 'POST',
    body: JSON.stringify({ id }),
  })
}

export interface CloudCompanyPayload {
  id?: string
  inn: string
  name: string
  roles: string[]
  admin?: boolean
}

export async function apiSaveCloudCompany(payload: CloudCompanyPayload) {
  await request('cloud_save_company', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function apiDeleteCloudCompany(id: string) {
  await request('cloud_delete_company', {
    method: 'POST',
    body: JSON.stringify({ id }),
  })
}
