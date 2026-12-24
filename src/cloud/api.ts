export interface CloudCompany {
  id: string
  inn: string
  name: string
}

export interface CloudUser {
  id: string
  login: string
  name: string
  areas: string[]
  companies: CloudCompany[]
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

export async function cloudLogin(login: string, password: string) {
  const r = await request<{ user: CloudUser; csrf: string }>('cloud_login', {
    method: 'POST',
    body: JSON.stringify({ login, password }),
  })
  csrfToken = r.csrf
  return r.user
}

export async function cloudMe(): Promise<CloudUser> {
  const r = await request<{ user: CloudUser; csrf: string }>('cloud_me')
  csrfToken = r.csrf
  return r.user
}

export async function cloudLogout() {
  await request('cloud_logout', { method: 'POST' })
  csrfToken = ''
}

export async function cloudChangePassword(current: string, next: string) {
  await request('cloud_password', {
    method: 'POST',
    body: JSON.stringify({ current, new: next }),
  })
}
