export interface CloudCompany {
  id: string
  inn: string
  name: string
  roles: string[]
  /* разделы, реально доступные пользователю в этой среде */
  areas: string[]
}

export interface CloudUser {
  id: string
  login: string
  name: string
  position?: string
  areas: string[]
  companies: CloudCompany[]
  /* сотрудник компании-администратора облака (техподдержка) */
  support?: boolean
  /* кнопка Online активна — принимает обращения и звонки */
  online?: boolean
  /* данные профиля участника */
  profile?: {
    fio: string
    inn: string
    snils: string
    files: ProfileFile[]
  }
}

export interface ProfileFile {
  id: string
  cat: string
  name: string
  size: number
  ts: number
}

export interface SupportMember {
  id: string
  login: string
  name: string
  position?: string
  /* разделы, доступные пользователю в среде выбранной компании */
  areas: string[]
}

/* ---------------- объекты / проекты (админ облака) ---------------- */

export interface ProjectMember {
  company_id: string
  company_name: string
  role: string
  role_title?: string
  /* явный набор вкладок объекта; null — по роли */
  areas?: string[] | null
}

export interface ProjectIntegration {
  platform: string
  url: string
  login: string
  token: string
  enabled: boolean
}

export interface CloudProject {
  id: string
  num: number
  name: string
  address: string
  description: string
  stage: string
  companies: ProjectMember[]
  integrations: ProjectIntegration[]
  created: number
  updated: number
  /* для пользователя-участника: роль его компании и инструменты среды объекта */
  my_role?: string
  my_role_title?: string
  my_areas?: string[]
}

export async function cloudProjects(companyId = '') {
  return request<{
    projects: CloudProject[]
    stages: Record<string, string>
    project_roles?: Record<string, string>
    role_areas?: Record<string, string[]>
    common_areas?: string[]
  }>('cloud_projects' + (companyId ? `&company_id=${encodeURIComponent(companyId)}` : ''))
}

export async function cloudProjectSave(p: {
  id?: string
  name: string
  address: string
  description: string
  stage: string
}) {
  return request<{ ok: boolean; project: CloudProject }>('cloud_project_save', {
    method: 'POST',
    body: JSON.stringify(p),
  })
}

export async function cloudProjectDelete(id: string) {
  await request('cloud_project_delete', { method: 'POST', body: JSON.stringify({ id }) })
}

export async function cloudProjectMember(
  project: string,
  companyId: string,
  role: string,
  areas?: string[] | null,
) {
  const body: Record<string, unknown> = { project, company_id: companyId, role }
  if (areas !== undefined) body.areas = areas
  return request<{ ok: boolean; project: CloudProject }>('cloud_project_member', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function cloudProjectIntegrations(
  project: string,
  integrations: ProjectIntegration[],
) {
  return request<{ ok: boolean; project: CloudProject }>('cloud_project_integrations', {
    method: 'POST',
    body: JSON.stringify({ project, integrations }),
  })
}

export async function cloudSupportCompanies() {
  return request<{ companies: CloudCompany[] }>('cloud_support_companies')
}

export async function cloudSupportUsers(companyId: string) {
  return request<{ users: SupportMember[] }>(
    `cloud_support_users&company_id=${encodeURIComponent(companyId)}`,
  )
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

/* ---------------- профиль участника ---------------- */

export async function cloudProfileSave(p: { fio: string; inn: string; snils: string }) {
  return request<{ ok: boolean }>('cloud_profile_save', {
    method: 'POST',
    body: JSON.stringify(p),
  })
}

export async function cloudProfileUpload(cat: string, file: File) {
  const fd = new FormData()
  fd.append('cat', cat)
  fd.append('file', file)
  const res = await fetch('/api/?action=cloud_profile_upload', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
    body: fd,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError(res.status, (data as { error?: string }).error ?? 'Ошибка загрузки')
  }
  return data as { ok: boolean; file: ProfileFile }
}

export async function cloudProfileFileDel(fid: string) {
  return request<{ ok: boolean }>('cloud_profile_file_del', {
    method: 'POST',
    body: JSON.stringify({ fid }),
  })
}

export function cloudProfileFileUrl(fid: string) {
  return `/api/?action=cloud_profile_file&fid=${encodeURIComponent(fid)}`
}

/* ---------------- мессенджер ---------------- */

export interface CloudMember {
  id: string
  login: string
  name: string
  position?: string
  companies?: string[]
  /* для контактов-обращений: статус тикета */
  status?: string
}

export interface SupportRequest {
  id: string
  num: number
  status: string
  from_name: string
  company_name: string
  assignee: string | null
}

export interface ChatMessage {
  seq: number
  company_id: string
  to?: string
  from: string
  from_name: string
  from_company?: string
  kind?: string
  text: string
  ts: number
  file?: { id: string; name: string; size: number; mime?: string }
  /* обращение в техподдержку */
  missed?: boolean
  accepted_by?: string | null
  accepted_name?: string | null
  /* тикет обращения */
  req?: string | null
  req_num?: number
  req_status?: string
  req_assignee_name?: string | null
}

export interface Signal {
  seq: number
  company_id: string
  from: string
  from_name: string
  to: string | null
  kind: string
  payload: Record<string, unknown> | null
  ts: number
}

/* ---------------- исполнительные схемы ---------------- */

export interface SchemeListItem {
  id: string
  name: string
  fileName?: string | null
  project_id?: string | null
  updated: number
  size?: number
}

export interface SchemeDoc {
  name: string
  fileName?: string | null
  dxf: string
  stamps: { fields: Record<string, string | undefined> }[]
  volumes: { id: string; name: string; unit: string; qty: string }[]
  materials: { id: string; name: string; unit: string; qty: string }[]
}

export async function cloudSchemes(companyId: string, projectId = '') {
  return request<{ schemes: SchemeListItem[] }>(
    `cloud_schemes&company_id=${encodeURIComponent(companyId)}` +
      (projectId ? `&project_id=${encodeURIComponent(projectId)}` : ''),
  )
}

export async function cloudSchemeGet(id: string) {
  return request<{ scheme: SchemeDoc }>(`cloud_scheme_get&id=${encodeURIComponent(id)}`)
}

export async function cloudMembers(companyId = '') {
  return request<{ members: CloudMember[]; me: string }>(
    `cloud_members&company_id=${encodeURIComponent(companyId)}`,
  )
}

export async function cloudMessages(companyId: string, after: number, to = '') {
  return request<{ messages: ChatMessage[]; now: number; full?: boolean; request?: SupportRequest }>(
    `cloud_msgs&company_id=${encodeURIComponent(companyId)}&after=${after}` +
      (to ? `&to=${encodeURIComponent(to)}` : ''),
  )
}

/* ---------------- техподдержка ---------------- */

export async function cloudSupportOnline(on: boolean) {
  return request<{ ok: boolean; online: boolean }>('cloud_support_online', {
    method: 'POST',
    body: JSON.stringify({ on }),
  })
}

export async function cloudSupportAccept(seq: number) {
  return request<{ ok: boolean; contact: string }>('cloud_support_accept', {
    method: 'POST',
    body: JSON.stringify({ seq }),
  })
}

export async function cloudSupportStaff() {
  return request<{ staff: { id: string; name: string; position?: string }[] }>(
    'cloud_support_staff',
  )
}

export async function cloudRequestStatus(req: string, status: 'work' | 'done') {
  return request<{ ok: boolean; request: SupportRequest }>('cloud_request_status', {
    method: 'POST',
    body: JSON.stringify({ req, status }),
  })
}

export async function cloudRequestTransfer(req: string, uid: string, seq?: number) {
  await request('cloud_request_transfer', {
    method: 'POST',
    body: JSON.stringify({ req, uid, seq }),
  })
}

export async function cloudRemoveContact(uid: string) {
  await request('cloud_remove_contact', {
    method: 'POST',
    body: JSON.stringify({ uid }),
  })
}

export async function cloudSendText(companyId: string, text: string, to = '') {
  await request('cloud_send', {
    method: 'POST',
    body: JSON.stringify({ company_id: companyId, text, to: to || undefined }),
  })
}

export async function cloudSendFile(companyId: string, text: string, file: File, to = '') {
  const fd = new FormData()
  fd.append('company_id', companyId)
  fd.append('text', text)
  if (to) fd.append('to', to)
  fd.append('file', file)
  const res = await fetch('/api/?action=cloud_send', {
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

export async function cloudSignal(
  companyId: string,
  kind: string,
  payload: Record<string, unknown> | null,
  to?: string,
) {
  await request('cloud_signal', {
    method: 'POST',
    body: JSON.stringify({ company_id: companyId, kind, payload, to: to ?? null }),
  })
}

export async function cloudSignals(after: number) {
  return request<{ signals: Signal[]; now: number }>(`cloud_signals&after=${after}`)
}

/* ---------------- файловое хранилище: Файлы и Документы ---------------- */

export interface FsItem {
  id: string
  kind: 'folder' | 'file'
  parent: string
  name: string
  size: number
  mime: string
  doc_type: string
  status: string
  doc_date: string
  /* документация объекта: выдан в производство работ, номер изменения */
  vpr: boolean
  izm: string
  by: string
  ts: number
}

export type FsSection = 'files' | 'documents' | 'documentation'

export async function cloudFsList(
  companyId: string,
  section: FsSection,
  projectId = '',
  stage = '',
) {
  return request<{ items: FsItem[]; doc_statuses: string[] }>(
    `cloud_fs&company_id=${encodeURIComponent(companyId)}&section=${section}` +
      (projectId ? `&project_id=${encodeURIComponent(projectId)}` : '') +
      (stage ? `&stage=${encodeURIComponent(stage)}` : ''),
  )
}

export async function cloudFsMkdir(
  companyId: string,
  section: FsSection,
  parent: string,
  name: string,
  projectId = '',
  stage = '',
) {
  return request<{ ok: boolean; item: FsItem }>('cloud_fs_mkdir', {
    method: 'POST',
    body: JSON.stringify({
      company_id: companyId,
      section,
      parent,
      name,
      project_id: projectId,
      stage,
    }),
  })
}

export async function cloudFsUpload(
  companyId: string,
  section: FsSection,
  parent: string,
  file: File,
  meta: { name?: string; doc_type?: string; status?: string; doc_date?: string; vpr?: boolean; izm?: string } = {},
  projectId = '',
  stage = '',
) {
  const fd = new FormData()
  fd.append('company_id', companyId)
  fd.append('section', section)
  fd.append('parent', parent)
  if (projectId) fd.append('project_id', projectId)
  if (stage) fd.append('stage', stage)
  if (meta.name) fd.append('name', meta.name)
  if (meta.doc_type) fd.append('doc_type', meta.doc_type)
  if (meta.status) fd.append('status', meta.status)
  if (meta.doc_date) fd.append('doc_date', meta.doc_date)
  if (meta.vpr) fd.append('vpr', '1')
  if (meta.izm) fd.append('izm', meta.izm)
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
  return data as { ok: boolean; item: FsItem }
}

export async function cloudFsUpdate(
  id: string,
  patch: { name?: string; doc_type?: string; status?: string; doc_date?: string; vpr?: boolean; izm?: string },
) {
  return request<{ ok: boolean; item: FsItem }>('cloud_fs_update', {
    method: 'POST',
    body: JSON.stringify({ id, ...patch }),
  })
}

export async function cloudFsDelete(id: string) {
  await request('cloud_fs_delete', { method: 'POST', body: JSON.stringify({ id }) })
}

export function cloudFsFileUrl(id: string): string {
  return `/api/?action=cloud_fs_file&id=${encodeURIComponent(id)}`
}

/* ---------------- данные объекта: ВОР, ВОМ, журналы, склад ---------------- */

export type ObjKind =
  | 'vor'
  | 'vom'
  | 'journal'
  | 'stock'
  | 'acts'
  | 'ird'
  | 'sc'
  | 'an'
  | 'otb'
  | 'dc'
  | 'perm'
  | 'mach'
  | 'skud_emp'
  | 'skud_veh'
  | 'skud_cam'
  | 'skud_waste'
  | 'dev_model'
  | 'dev_norm'
  | 'dev_coll'
  | 'genplan'

export interface ObjRecord {
  id: string
  kind: string
  name: string
  unit: string
  qty: string
  note: string
  journal: string
  date: string
  text: string
  supplier: string
  doc_section: string
  state: string
  by: string
  ts: number
  files: { id: string; name: string; size: number }[]
}

export type ObjFields = Partial<
  Omit<ObjRecord, 'id' | 'kind' | 'by' | 'ts' | 'files'>
>

export async function cloudObjList(companyId: string, projectId: string, kind: ObjKind) {
  return request<{ items: ObjRecord[] }>(
    `cloud_obj_list&company_id=${encodeURIComponent(companyId)}` +
      `&project_id=${encodeURIComponent(projectId)}&kind=${kind}`,
  )
}

export async function cloudObjSave(
  companyId: string,
  projectId: string,
  kind: ObjKind,
  fields: ObjFields,
  id = '',
  files: File[] = [],
) {
  if (files.length > 0) {
    const fd = new FormData()
    fd.append('company_id', companyId)
    fd.append('project_id', projectId)
    fd.append('kind', kind)
    if (id) fd.append('id', id)
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined && v !== null && v !== '') fd.append(k, String(v))
    }
    for (const f of files) fd.append('files[]', f)
    const res = await fetch('/api/?action=cloud_obj_save', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-CSRF-Token': csrfToken },
      body: fd,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new ApiError(res.status, (data as { error?: string }).error ?? 'Ошибка сохранения')
    }
    return data as { ok: boolean; item: ObjRecord }
  }
  return request<{ ok: boolean; item: ObjRecord }>('cloud_obj_save', {
    method: 'POST',
    body: JSON.stringify({ company_id: companyId, project_id: projectId, kind, id, ...fields }),
  })
}

export async function cloudObjDelete(id: string) {
  await request('cloud_obj_delete', { method: 'POST', body: JSON.stringify({ id }) })
}

export function cloudObjFileUrl(id: string, fid: string): string {
  return `/api/?action=cloud_obj_file&id=${encodeURIComponent(id)}&fid=${encodeURIComponent(fid)}`
}

/* кадастровый участок через прокси ПКК Росреестра */
export interface CadastreFeature {
  geometry?: {
    type: string
    coordinates: number[][][] | number[][][][]
  }
  properties?: {
    attrs?: Record<string, unknown>
    [k: string]: unknown
  }
  attrs?: Record<string, unknown>
}

export async function cloudCadastre(num: string) {
  return request<{ features: CadastreFeature[] }>(
    `cloud_cadastre&num=${encodeURIComponent(num)}`,
  )
}
