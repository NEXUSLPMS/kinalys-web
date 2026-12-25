import { useCallback } from 'react'
import { useAuth0 } from '@auth0/auth0-react'
import { API_BASE } from './config'

// Typed result instead of throwing, so every screen handles every outcome
// explicitly (no silent fallbacks — the lesson from the customer app's view-as).
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; message: string }

export async function apiRequest<T>(method: string, path: string, token: string, body?: unknown): Promise<ApiResult<T>> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'omit', // bearer token only — no cookies, so no CSRF surface
    })
  } catch {
    return { ok: false, status: 0, error: 'network_error', message: 'Could not reach the MCP service.' }
  }
  let data: any = null
  try { data = await res.json() } catch { /* non-JSON (e.g. Nginx error page) */ }
  if (res.ok) return { ok: true, data: data as T }
  return {
    ok: false,
    status: res.status,
    error: typeof data?.error === 'string' ? data.error : 'http_error',
    message: typeof data?.message === 'string' ? data.message : `Request failed (${res.status}).`,
  }
}

/** Back-compat for the Cycle 0 shell. */
export function apiGet<T>(path: string, token: string) {
  return apiRequest<T>('GET', path, token)
}

/** Authenticated API calls from components: gets a fresh token per call. */
export function useApi() {
  const { getAccessTokenSilently } = useAuth0()
  return useCallback(
    async <T,>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> => {
      let token: string | undefined
      try { token = await getAccessTokenSilently() } catch { token = undefined }
      if (!token) return { ok: false, status: 401, error: 'token_error', message: 'Your session has expired. Please sign in again.' }
      return apiRequest<T>(method, path, token, body)
    },
    [getAccessTokenSilently]
  )
}

// ── Shapes returned by apps/admin ──────────────────────────────
export interface MeResponse {
  admin: { email: string }
  service: string
}

export const PLANS = ['starter', 'growth', 'scale', 'enterprise'] as const
export type Plan = (typeof PLANS)[number]

export interface Tenant {
  id: string
  name: string
  slug: string
  plan: string
  status: 'active' | 'suspended' | string
  max_users: number
  primary_locale?: string
  timezone?: string
  created_at: string
  updated_at?: string
  user_count?: number
}

export interface TenantListResponse {
  tenants: Tenant[]
  operating_tenant_id: string | null
}

export interface TenantDetailResponse {
  tenant: Tenant
  users: { total: number; with_login: number; super_admins: number; hr_admins: number; last_login_at: string | null }
  settings: {
    lms_enabled: boolean
    pms_enabled: boolean
    gamification_enabled: boolean
    ai_coaching_enabled: boolean
    default_review_cycle: string
    module_mode: string
    default_methodology: string
    hris_connected: boolean
  } | null
  is_operating_tenant: boolean
}

export const PROVISIONABLE_ROLES = ['super_admin', 'hr_admin'] as const

export interface TenantUser {
  id: string
  full_name: string
  email: string
  role: string
  employment_status: string
  has_login: boolean
  last_login_at: string | null
  created_at: string
  invited?: boolean
  department_name?: string | null
  designation_name?: string | null
  manager_name?: string | null
}

export interface TenantUsersResponse {
  users: TenantUser[]
}

export interface ProvisionResponse {
  user: { id: string; full_name: string; email: string; role: string }
  invite: { sent: boolean; message?: string }
}

/** Authenticated file download (e.g. the import template) — saves via a temporary link. */
export function useDownload() {
  const { getAccessTokenSilently } = useAuth0()
  return useCallback(async (path: string, filename: string): Promise<ApiResult<null>> => {
    let token: string | undefined
    try { token = await getAccessTokenSilently() } catch { token = undefined }
    if (!token) return { ok: false, status: 401, error: 'token_error', message: 'Your session has expired. Please sign in again.' }
    let res: Response
    try {
      res = await fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${token}` }, credentials: 'omit' })
    } catch {
      return { ok: false, status: 0, error: 'network_error', message: 'Could not reach the MCP service.' }
    }
    if (!res.ok) {
      let data: any = null
      try { data = await res.json() } catch { /* non-JSON */ }
      return {
        ok: false, status: res.status,
        error: typeof data?.error === 'string' ? data.error : 'http_error',
        message: typeof data?.message === 'string' ? data.message : `Download failed (${res.status}).`,
      }
    }
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url; a.download = filename
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return { ok: true, data: null }
  }, [getAccessTokenSilently])
}

// ── Bulk upload ────────────────────────────────────────────────
export interface ImportRow {
  row_number: number
  full_name: string
  email: string
  role: string
  department: string
  designation: string
  manager_email: string | null
  employee_id: string | null
  employment_status: string
}
export interface PreviewRow extends ImportRow { status: 'ready' | 'exists' | 'error'; errors: string[] }
export interface ImportPreview {
  filename: string
  summary: { total: number; ready: number; exists: number; errors: number }
  limit: { current: number; max: number; after: number }
  new_departments: string[]
  new_designations: string[]
  rows: PreviewRow[]
  can_import: boolean
  blockers: string[]
  warnings?: string[]
  batch_size: number
}
export type ImportOutcome = 'created' | 'skipped_exists' | 'failed' | 'not_processed'
export interface ImportRowResult { row_number: number; email: string; outcome: ImportOutcome; error?: string; message?: string; invite?: { sent: boolean } }
export interface ImportCommitResponse { results: ImportRowResult[]; stopped: { error: string; message: string } | null }
export interface InvitePendingResponse { sent: number; failed: number; remaining: number }

// ── Audit log (Cycle 2) ────────────────────────────────────────
export interface AuditEntry {
  id: string
  created_at: string
  tenant_id: string | null
  tenant_name: string | null
  tenant_slug: string | null
  actor_type: 'user' | 'platform_admin' | 'system'
  actor_id: string | null
  actor_name: string | null
  actor_email: string | null
  actor_role: string | null
  action: string
  label: string
  category: string
  entity_type: string | null
  entity_id: string | null
  before_state: Record<string, unknown> | null
  after_state: Record<string, unknown> | null
  ip_address: string | null
}
export interface AuditPage { entries: AuditEntry[]; next: { before_ts: string; before_id: string } | null }
export interface AuditCatalog { categories: string[]; actions: { action: string; label: string; category: string }[] }

/** One recorded API failure (apps/admin GET /errors/:ref, migration 031). */
export interface ApiErrorRow {
  ref: string
  created_at: string
  method: string
  route: string
  status: number
  error_code: string
  detail: string | null
  tenant_id: string | null
  tenant_name: string | null
  user_id: string | null
  user_email: string | null
  user_role: string | null
  view_as_user_id: string | null
  view_as_email: string | null
}
export interface ApiErrorListResponse { errors: ApiErrorRow[] }

/** apps/admin GET /tenants/:id/users/:userId (Cycle 3, view 1). No free text. */
export interface UserDetailResponse {
  user: {
    id: string; full_name: string; email: string; role: string; employment_status: string | null
    exit_reason: string | null; exit_date: string | null; preferred_locale: string | null
    hris_sync_source: string | null; hris_synced_at: string | null
    created_at: string; updated_at: string | null; deleted_at: string | null
    last_login_at: string | null; sessions_valid_after: string | null; has_login: boolean
    department_id: string | null; department_name: string | null
    designation_id: string | null; designation_name: string | null
    manager_id: string | null; manager_name: string | null; manager_role: string | null
    direct_reports: number
  }
  access: { can_sign_in: boolean; checks: Array<{ key: string; ok: boolean; label: string; detail: string }> }
  recent_errors: Array<{ ref: string; created_at: string; method: string; route: string; status: number; error_code: string }>
}

/** apps/admin GET /tenants/:id/users/:userId/kpis (Cycle 3, view 2). Stored scores only; no free text. */
export interface UserKpisResponse {
  cycles: Array<{ id: string; name: string; cycle_type: string | null; status: string; is_current: boolean; start_date: string | null; end_date: string | null; user_kpi_count: number }>
  cycle: { id: string; name: string; status: string; is_current: boolean; start_date: string | null; end_date: string | null; methodology: string | null } | null
  kpis: Array<{
    id: string; name: string; metric_type: string | null; source: string; status: string
    weight_pct: number | null; target_value: number | null; actual_value: number | null; score: number | null; rag_status: string | null
    rag_green_threshold: number | null; rag_amber_threshold: number | null; unit: string | null; direction: string | null; template_missing: boolean
    live_at: string | null; updated_at: string | null
  }>
  diagnostics: { by_status: Record<string, number>; live_count: number; live_weight_total: number; notes: string[] }
  scorecard: { methodology: string | null; overall_score: number | null; lms_bonus_pct: number | null; final_score: number | null; rag_status: string | null; is_published: boolean; published_at: string | null; updated_at: string | null } | null
  scorecard_kpis: Array<{ kpi_name: string; kpi_category: string | null; target_value: number | null; actual_value: number | null; weight_pct: number | null; score: number | null; rag_status: string | null; data_source: string | null }>
}

/** apps/admin GET /tenants/:id/cycles (Cycle 3, view 3). Counts and dates only. */
export interface TenantCyclesResponse {
  timezone: string | null; today: string; active_employees: number; kpi_eligible: number; notes: string[]
  cycles: Array<{
    id: string; name: string; cycle_type: string | null; methodology: string | null; status: string; is_current: boolean
    start_date: string; end_date: string; proposal_cutoff_day: number; manager_approval_day: number; hr_approval_day: number; kpis_live_day: number
    created_at: string; updated_at: string; kpi_by_status: Record<string, number>; users_with_kpis: number; users_weight_off: number
    scorecards: number; scorecards_unpublished: number; eligible_without_kpis: number; okr_only: number; notes: string[]
  }>
}

/** apps/admin GET /tenants/:id/flags (Cycle 3, view 3). No comments, responses or form data. */
export interface FlagRow {
  id: string; flag_type: string; status: string; final_outcome: string | null
  created_at: string; updated_at: string; hr_confirmed_at: string | null; employee_acknowledged_at: string | null; final_outcome_at: string | null
  pip_start_date: string | null; pip_end_date: string | null; pip_duration_days: number | null
  employee_id: string; employee_name: string | null; employee_status: string | null; employee_deleted: boolean; flagged_by_name: string | null
  checkins: number; last_checkin_date: string | null; last_checkin_status: string | null; notes: string[]
}
export interface TenantFlagsResponse { today: string; by_status: Record<string, number>; open: FlagRow[]; recent: FlagRow[] }

/** apps/admin GET /tenants/:id/learning (Cycle 3, view 4). Counts only; course titles are the client's catalogue. */
export interface TenantLearningResponse {
  today: string; lms_enabled: boolean | null; courses_available: number; enrollments_by_status: Record<string, number>
  overdue: number; breach_triggered_open: number; breach_triggered_stale: number; completed_30d: number
  certificates_active: number; certificates_expiring_30d: number; certificates_expired: number; pkt_tests_30d: number
  notes: string[]
  courses: Array<{ id: string; title: string; category: string | null; is_mandatory: boolean | null; is_system: boolean; enrolled: number; completed: number; overdue: number }>
}

/** apps/admin GET /tenants/:id/ai-usage (Cycle 3, view 4). Tokens and call counts only; never prompts or replies. */
export interface TenantAiUsageResponse {
  ai_coaching_enabled: boolean | null; month_key: string; tokens_used: number; limit: number; remaining: number; pct_used: number
  coach_calls: number; briefs_generated: number; briefs_failed: number
  months: Array<{ month_key: string; tokens_used: number }>
  notes: string[]; recommendations_note: string
}

// W53 planned maintenance (apps/admin /maintenance)
export type MaintenanceKind = 'database' | 'server' | 'release'
export interface MaintenanceWindow {
  id: string
  starts_at: string
  ends_at: string
  kind: MaintenanceKind
  tenant_ids: string[] | null
  tenants?: { id: string; name: string }[]
  status: 'scheduled' | 'cancelled'
  state: 'scheduled' | 'in_progress' | 'ended' | 'cancelled'
  short_notice: boolean
  note: string | null
  created_at: string
  created_by_email?: string
}
export interface MaintenanceListResponse { windows: MaintenanceWindow[]; notice_hours: number }
