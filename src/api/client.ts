import axios from 'axios'

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Kinalys API Client
// Connects the React frontend to the Fastify backend
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

// W-025: environment-driven. Literal kept only as a local-dev fallback so the
// app still runs with no .env. Auth0 values (index.tsx) deliberately have NO
// fallback — a wrong default there fails silently and confusingly.
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3000'

export const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Auth: the Auth0 bearer token is attached via setAuthToken (below), which sets
// it on apiClient.defaults — applied to every request automatically. The former
// demo-mode request interceptor that read kinalys_demo_user_id from localStorage
// and sent an X-Demo-User-Id header has been removed (A4 / W-002): it overrode the
// real-auth path. No request interceptor is needed.

// Tenant suspension (MCP Cycle 1): the API answers 403 tenant_suspended on ANY
// route once a tenant is suspended. Rather than every page failing its own way,
// signal the app once; App.tsx swaps the whole UI for the suspended screen.
export const TENANT_SUSPENDED_EVENT = 'kinalys:tenant-suspended'
// The user's own access was removed (HR set them departed/suspended): 403 access_revoked.
export const ACCESS_REVOKED_EVENT = 'kinalys:access-revoked'
// Their sessions were revoked (sign out everywhere): 401 token_revoked -> sign in again.
export const SESSION_REVOKED_EVENT = 'kinalys:session-revoked'

// Error references (MCP Cycle 3): a recorded failure carries `ref` (e.g.
// K7F2-9QXA). Append it to the message so every screen that shows the API's
// message also shows the ref the user can quote in a support ticket.
export function errorRef(error: any): string | null {
  const ref = error?.response?.data?.ref
  return typeof ref === 'string' && /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(ref) ? ref : null
}

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const ref = errorRef(error)
    const data = error?.response?.data
    if (ref && data && typeof data.message === 'string' && !data.message.includes(ref)) {
      data.message = `${data.message} (ref: ${ref})`
    }
    const code = error?.response?.data?.error
    if (error?.response?.status === 403 && code === 'tenant_suspended') {
      window.dispatchEvent(new CustomEvent(TENANT_SUSPENDED_EVENT))
    }
    if (error?.response?.status === 403 && code === 'access_revoked') {
      window.dispatchEvent(new CustomEvent(ACCESS_REVOKED_EVENT))
    }
    if (error?.response?.status === 401 && code === 'token_revoked') {
      window.dispatchEvent(new CustomEvent(SESSION_REVOKED_EVENT))
    }
    return Promise.reject(error)
  }
)

export function setAuthToken(token: string) {
  apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`
}

export function clearAuthToken() {
  delete apiClient.defaults.headers.common['Authorization']
}

// A4c / D87: read-only view-as. The session id is attached as X-View-As on the
// client defaults; the server validates it (active, unexpired, owned by the
// verified viewer) and resolves the caller as the target read-only.
export function setViewAsHeader(sessionId: string) {
  apiClient.defaults.headers.common['X-View-As'] = sessionId
}

export function clearViewAsHeader() {
  delete apiClient.defaults.headers.common['X-View-As']
}

export async function startViewAs(targetUserId: string) {
  const response = await apiClient.post('/auth/view-as', { target_user_id: targetUserId })
  return response.data
}

export async function endViewAs() {
  const response = await apiClient.post('/auth/view-as/end')
  return response.data
}

// â”€â”€ API functions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getMyProfile() {
  const response = await apiClient.get('/users/me')
  return response.data
}

export async function getTenants() {
  const response = await apiClient.get('/tenants')
  return response.data
}

export async function getDepartments() {
  const response = await apiClient.get('/departments')
  return response.data
}

export async function getDesignations() {
  const response = await apiClient.get('/designations')
  return response.data
}

export async function getTenantSettings() {
  const response = await apiClient.get('/tenant/settings')
  return response.data
}

export async function updateTenantSettings(settings: Record<string, any>) {
  const response = await apiClient.put('/tenant/settings', settings)
  return response.data
}

// Super admin only (server-enforced). Returns { timezone, changed }.
export async function setTenantTimezone(timezone: string): Promise<{ timezone: string; changed: boolean }> {
  const response = await apiClient.put('/tenant/timezone', { timezone })
  return response.data
}

// Personal timezones (W54). null = follow the organisation.
export async function setMyTimezone(timezone: string | null, source: 'prompt' | 'settings'): Promise<{ timeZone: string | null; changed: boolean }> {
  const response = await apiClient.put('/users/me/timezone', { timezone, source })
  return response.data
}

export async function declineTimezonePrompt(detected: string): Promise<{ declined: string; changed: boolean }> {
  const response = await apiClient.post('/users/me/timezone-prompt/decline', { detected })
  return response.data
}

export async function getStatus() {
  const response = await apiClient.get('/status')
  return response.data
}

export async function triggerHrisSync() {
  const response = await apiClient.post('/hris/sync')
  return response.data
}

export async function getHrisSyncHistory() {
  const response = await apiClient.get('/hris/sync/history')
  return response.data
}
export async function getBscPerspectives() {
  const response = await apiClient.get('/bsc/perspectives')
  return response.data
}

export async function updateBscPerspective(id: string, data: Record<string, any>) {
  const response = await apiClient.put(`/bsc/perspectives/${id}`, data)
  return response.data
}

export async function getBscMetrics(perspectiveId: string) {
  const response = await apiClient.get(`/bsc/perspectives/${perspectiveId}/metrics`)
  return response.data
}

export async function createBscMetric(perspectiveId: string, data: Record<string, any>) {
  const response = await apiClient.post(`/bsc/perspectives/${perspectiveId}/metrics`, data)
  return response.data
}

export async function deleteBscMetric(metricId: string) {
  const response = await apiClient.delete(`/bsc/metrics/${metricId}`)
  return response.data
}

export async function getReviewCycles() {
  const response = await apiClient.get('/review-cycles')
  return response.data
}

// Edit a DRAFT review cycle (until it starts). Send only the fields that change.
export async function updateCycle(id: string, data: Record<string, string | number>) {
  const response = await apiClient.put(`/review-cycles/${id}`, data)
  return response.data
}

export async function createCycle(data: {
  name: string
  cycle_type: string
  start_date: string
  end_date: string
  methodology: string
  proposal_cutoff_day?: number
  manager_approval_day?: number
  hr_approval_day?: number
  kpis_live_day?: number
}) {
  const response = await apiClient.post('/review-cycles', data)
  return response.data as { cycle: any }
}

export async function activateCycle(cycleId: string) {
  const response = await apiClient.post(`/review-cycles/${cycleId}/activate`)
  return response.data as { cycle: any; assigned: number; skipped: number }
}
export async function getOkrObjectives(year?: number, quarter?: number) {
  const params = new URLSearchParams()
  if (year) params.append('year', String(year))
  if (quarter) params.append('quarter', String(quarter))
  const response = await apiClient.get(`/okr/objectives?${params}`)
  return response.data
}

export async function createOkrObjective(data: Record<string, any>) {
  const response = await apiClient.post('/okr/objectives', data)
  return response.data
}

export async function updateOkrObjective(id: string, data: Record<string, any>) {
  const response = await apiClient.put(`/okr/objectives/${id}`, data)
  return response.data
}

export async function deleteOkrObjective(id: string) {
  const response = await apiClient.delete(`/okr/objectives/${id}`)
  return response.data
}

export async function getKeyResults(objectiveId: string) {
  const response = await apiClient.get(`/okr/objectives/${objectiveId}/key-results`)
  return response.data
}

export async function createKeyResult(objectiveId: string, data: Record<string, any>) {
  const response = await apiClient.post(`/okr/objectives/${objectiveId}/key-results`, data)
  return response.data
}

export async function updateKeyResult(id: string, data: Record<string, any>) {
  const response = await apiClient.put(`/okr/key-results/${id}`, data)
  return response.data
}

export async function getOkrSummary(year?: number, quarter?: number) {
  const params = new URLSearchParams()
  if (year) params.append('year', String(year))
  if (quarter) params.append('quarter', String(quarter))
  const response = await apiClient.get(`/okr/summary?${params}`)
  return response.data
}
export async function getTalentGrid(cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/talent/grid${params}`)
  return response.data
}

export async function getTalentAssessments(cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/talent/assessments${params}`)
  return response.data
}

export async function setTalentPotential(userId: string, data: Record<string, any>) {
  const response = await apiClient.post(`/talent/assessments/${userId}`, data)
  return response.data
}
export async function getManagedUsers(filters?: {
  search?: string
  department_id?: string
  role?: string
  employment_status?: string
}) {
  const params = new URLSearchParams()
  if (filters?.search) params.append('search', filters.search)
  if (filters?.department_id) params.append('department_id', filters.department_id)
  if (filters?.role) params.append('role', filters.role)
  if (filters?.employment_status) params.append('employment_status', filters.employment_status)
  const response = await apiClient.get(`/users/manage?${params}`)
  return response.data
}

// Who someone can report to (managers and above), and each department's head.
export async function getManagerOptions() {
  const response = await apiClient.get('/users/manager-options')
  return response.data as { can_move?: boolean; managers: { id: string; full_name: string; role: string; department_id: string | null; department_name: string | null }[]; heads: { department_id: string; head_user_id: string }[];
    processes?: { id: string; name: string }[]; team_process?: { manager_id: string; pkt_process_id: string }[]; dept_process?: { department_id: string; pkt_process_id: string }[] }
}

export async function updateManagedUser(id: string, data: Record<string, any>) {
  const response = await apiClient.put(`/users/${id}/manage`, data)
  return response.data
}

export async function getKpiTemplates(filters?: { designation_id?: string; department_id?: string; methodology?: string }) {
  const params = new URLSearchParams()
  if (filters?.designation_id) params.append('designation_id', filters.designation_id)
  if (filters?.department_id) params.append('department_id', filters.department_id)
  if (filters?.methodology) params.append('methodology', filters.methodology)
  const response = await apiClient.get('/kpi/templates?' + params.toString())
  return response.data
}

// KPI template bulk upload: commit=false checks every row and writes nothing;
// commit=true creates the valid rows and skips the rest.
export async function bulkKpiTemplates(rows: Array<Record<string, string | number>>, commit: boolean) {
  const response = await apiClient.post('/kpi/templates/bulk', { rows, commit })
  return response.data as { rows: Array<{ row: number; ok: boolean; errors: string[] }>; valid: number; invalid: number; created: number }
}

export async function createKpiTemplate(data: Record<string, any>) {
  const response = await apiClient.post('/kpi/templates', data)
  return response.data
}

export async function updateKpiTemplate(id: string, data: Record<string, any>) {
  const response = await apiClient.put(`/kpi/templates/${id}`, data)
  return response.data
}

export async function deleteKpiTemplate(id: string) {
  const response = await apiClient.delete(`/kpi/templates/${id}`)
  return response.data
}

export async function applyKpiTemplates(reviewCycleId: string, exceptionReason?: string) {
  const response = await apiClient.post('/kpi/templates/apply', exceptionReason ? { review_cycle_id: reviewCycleId, exception_reason: exceptionReason } : { review_cycle_id: reviewCycleId })
  return response.data
}

export async function getKpiAssignments(filters?: { user_id?: string; review_cycle_id?: string; status?: string }) {
  const params = new URLSearchParams()
  if (filters?.user_id) params.append('user_id', filters.user_id)
  if (filters?.review_cycle_id) params.append('review_cycle_id', filters.review_cycle_id)
  if (filters?.status) params.append('status', filters.status)
  const response = await apiClient.get(`/kpi/assignments?${params}`)
  return response.data
}

// The standard KPI library + the organisation's templates (narrowed to a person's
// designation/department when userId is given), for the propose form.
// The standard KPIs a person may be given (their department's KPI areas, within the
// organisation's industries), the organisation's templates, and with a cycle the
// KPIs they already have there (which count towards 3-5 KPIs and 100%).
export async function getKpiLibrary(userId?: string, cycleId?: string) {
  const params: Record<string, string> = {}
  if (userId) params.user_id = userId
  if (cycleId) params.review_cycle_id = cycleId
  const response = await apiClient.get('/kpi/library', { params })
  return response.data as {
    domains: Record<string, string>; industries?: Record<string, string>; library: any[]; organisation: any[]
    current?: { id: string; name: string; weight_pct: number; status: string }[]
    scope?: { department: string | null; areas: string[]; auto: boolean; org_industries: string[] }
    rules?: { min: number; max: number; total_weight: number }
  }
}

// OKR templates: objective + key results ("from X to Y") + a guardrail per key result.
export async function getOkrTemplates() {
  const response = await apiClient.get('/okr/templates')
  return response.data as {
    focus?: Record<string, string>
    templates: {
      id: string; library_key: string; domain: string; objective: string; focus?: string; tier?: string; stages?: string[]; industries?: string[]
      key_results: { title: string; kpi_key?: string; kpi_name?: string; metric_type: string; unit: string; direction: string }[]
      guardrails?: { key: string; name: string | null }[]; initiatives?: string[]
    }[]
  }
}

export async function proposeKpi(data: Record<string, any>) {
  const response = await apiClient.post('/kpi/assignments', data)
  return response.data
}

// W78: people moved to the caller's team with the KPI decision still open (any cycle).
export async function getKpiMoves() {
  const response = await apiClient.get('/kpi/moves')
  return response.data as { items: { move_id: string; user_id: string; full_name: string; moved_on: string; decide_by: string; review_cycle_id: string | null; cycle_name: string | null }[] }
}

// A new joiner's KPI decision (the joiner's manager, within 10 days of the hand-over).
// W78: the new manager decides for someone moved from another process or department.
export async function decideMoveKpis(moveId: string, choice: 'now' | 'next_quarter') {
  const response = await apiClient.post(`/kpi/moves/${moveId}/decision`, { choice })
  return response.data
}

export async function decideJoinerKpis(userId: string, choice: 'now' | 'next_quarter') {
  const response = await apiClient.post(`/kpi/joiners/${userId}/decision`, { choice })
  return response.data
}

export async function reviewKpi(id: string, action: string, reason?: string, exceptionReason?: string) {
  const body: Record<string, string> = { action }
  if (reason) body.reason = reason
  if (exceptionReason) body.exception_reason = exceptionReason
  const response = await apiClient.put(`/kpi/assignments/${id}/review`, body)
  return response.data
}

// The caller's KPI approval queue: proposals where the caller is the proposer's
// manager (HR: no manager above the proposer, or overdue items as an exception).
export async function getKpiApprovals() {
  const response = await apiClient.get('/kpi/approvals')
  return response.data as { items: any[]; sets?: { user_id: string; review_cycle_id: string; decided: { name: string; weight_pct: number; status: string }[] }[]; step: 'approval'; exception_allowed?: boolean }
}

// W73: how a manager's team review is scored (KPIs + PKT + learning hours).
export async function getReviewComposition(cycleId: string) {
  const response = await apiClient.get('/review-composition', { params: { cycle_id: cycleId } })
  return response.data as { cycle_id: string; cycle_name: string; mine: any; inherited: any; locked: boolean; can_set: boolean; applies?: boolean; reason: string | null;
    unlock?: { id: string; status: 'requested' | 'open' | 'rejected' | 'used'; decision_reason: string | null; decided_by_name: string | null } | null; can_request_unlock?: boolean }
}

export async function saveReviewComposition(data: { cycle_id: string; kpi_weight: number; pkt_weight: number; learning_weight: number;
  show_pkt: boolean; show_learning: boolean; learning_target: number | null; learning_minimum: number | null }) {
  const response = await apiClient.put('/review-composition', data)
  return response.data as { composition: any; locked_again?: boolean }
}

// 053: a manager asks HR to unlock a locked team review blend for one change.
export async function requestBlendUnlock(cycleId: string, reason: string) {
  const response = await apiClient.post('/review-composition/unlock-requests', { cycle_id: cycleId, reason })
  return response.data
}
export async function getBlendUnlocks() {
  const response = await apiClient.get('/review-composition/unlock-requests')
  return response.data as { items: any[]; can_decide: boolean }
}
export async function decideBlendUnlock(id: string, decision: 'approve' | 'reject', reason?: string) {
  const response = await apiClient.post(`/review-composition/unlock-requests/${id}/decide`, decision === 'reject' ? { decision, reason } : { decision })
  return response.data
}

// Approve or reject a person's whole KPI set for a cycle at once (14 Dec 2026).
export async function decideKpiSet(userId: string, cycleId: string, action: 'approve' | 'reject', reason?: string, exceptionReason?: string) {
  const body: Record<string, string> = { user_id: userId, review_cycle_id: cycleId, action }
  if (reason) body.reason = reason
  if (exceptionReason) body.exception_reason = exceptionReason
  const response = await apiClient.post('/kpi/approvals/set', body)
  return response.data
}
export async function getKbCategories() {
  const response = await apiClient.get('/kb/categories')
  return response.data
}

export async function getKbArticles(categorySlug: string) {
  const response = await apiClient.get(`/kb/categories/${categorySlug}/articles`)
  return response.data
}

export async function getKbArticle(slug: string) {
  const response = await apiClient.get(`/kb/articles/${slug}`)
  return response.data
}

export async function markArticleHelpful(slug: string, helpful: boolean) {
  const response = await apiClient.post(`/kb/articles/${slug}/helpful`, { helpful })
  return response.data
}

export async function getSupportTickets() {
  const response = await apiClient.get('/support/tickets')
  return response.data
}

export async function createSupportTicket(data: Record<string, any>) {
  const response = await apiClient.post('/support/tickets', data)
  return response.data
}

export async function updateSupportTicket(id: string, data: Record<string, any>) {
  const response = await apiClient.put(`/support/tickets/${id}`, data)
  return response.data
}

export async function getMyScorecard(cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/scorecard/me${params}`)
  return response.data
}

export async function updateKpiActual(id: string, actualValue: number) {
  const response = await apiClient.put(`/scorecard/kpi/${id}/actual`, { actual_value: actualValue })
  return response.data
}

export async function getTeamScorecards(cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/scorecard/team${params}`)
  return response.data
}

export async function getUserScorecard(userId: string, cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/scorecard/user/${userId}${params}`)
  return response.data
}

export async function getOneOnOneSessions(status?: string) {
  const params = status ? `?status=${status}` : ''
  const response = await apiClient.get(`/oneonone/sessions${params}`)
  return response.data
}

export async function createOneOnOneSession(data: Record<string, any>) {
  const response = await apiClient.post('/oneonone/sessions', data)
  return response.data
}

export async function getSessionEntries(sessionId: string) {
  const response = await apiClient.get(`/oneonone/sessions/${sessionId}/entries`)
  return response.data
}

export async function saveSessionEntry(sessionId: string, data: Record<string, any>) {
  const response = await apiClient.put(`/oneonone/sessions/${sessionId}/entries`, data)
  return response.data
}

export async function signOffSession(sessionId: string) {
  const response = await apiClient.post(`/oneonone/sessions/${sessionId}/signoff`)
  return response.data
}

export async function getOneOnOneTeam() {
  const response = await apiClient.get('/oneonone/team')
  return response.data
}

export async function getCopcScorecard(cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/copc/scorecard${params}`)
  return response.data
}

export async function getCopcTeam(cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/copc/team${params}`)
  return response.data
}

export async function getSixSigmaData() {
  return { history: [] }
}

export async function saveSixSigmaData(data: Record<string, any>) {
  return { success: true }
}

export async function getLmsCourses(filters?: { search?: string; category?: string; difficulty?: string }) {
  const params = new URLSearchParams()
  if (filters?.search) params.append('search', filters.search)
  if (filters?.category) params.append('category', filters.category)
  if (filters?.difficulty) params.append('difficulty', filters.difficulty)
  const response = await apiClient.get(`/lms/courses?${params}`)
  return response.data
}

export async function getMyLearning() {
  const response = await apiClient.get('/lms/my-learning')
  return response.data
}

export async function enrollCourse(courseId: string) {
  const response = await apiClient.post(`/lms/courses/${courseId}/enroll`)
  return response.data
}

// W4 certificates: the data the PDF is drawn from (own certificates only).
export interface CertificateDocument {
  certificate_number: string
  verify_code: string
  verify_url: string
  holder_name: string
  course_title: string
  duration_hours: number | null
  organisation: string
  issued_on: string
  valid_until: string | null
  logo: { mime: 'image/png' | 'image/jpeg'; data: string } | null
}
export async function getCertificateDocument(id: string) {
  const response = await apiClient.get(`/lms/certifications/${id}/document`)
  return response.data as CertificateDocument
}

// Public certificate check (no login): what the verify page shows.
export interface CertificateCheck {
  status: 'valid' | 'expired'
  holder_name: string
  course_title: string
  organisation: string
  issued_on: string
  valid_until: string | null
}
export async function verifyCertificate(code: string): Promise<CertificateCheck | null> {
  const r = await fetch(`${API_URL}/public/certificates/${encodeURIComponent(code)}`, { headers: { Accept: 'application/json' } })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`verify_failed_${r.status}`)
  return r.json()
}

// The organisation's logo (W4): super admin / HR admin.
export async function getTenantLogo(): Promise<Blob | null> {
  try {
    const response = await apiClient.get('/tenant/logo', { responseType: 'blob' })
    return response.data as Blob
  } catch (e: any) {
    if (e?.response?.status === 404) return null
    throw e
  }
}
export async function uploadTenantLogo(file: File) {
  const form = new FormData()
  form.append('file', file)
  const response = await apiClient.put('/tenant/logo', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  return response.data as { ok: true; mime: string; bytes: number }
}
export async function deleteTenantLogo() {
  const response = await apiClient.delete('/tenant/logo')
  return response.data as { ok: true }
}

export async function getLmsCertifications() {
  const response = await apiClient.get('/lms/certifications')
  return response.data
}

export async function getLmsStats() {
  const response = await apiClient.get('/lms/stats')
  return response.data
}

export async function getDashboardStats() {
  const response = await apiClient.get('/dashboard/stats')
  return response.data

}

export async function getCourseSections(courseId: string) {
  const response = await apiClient.get(`/lms/courses/${courseId}/sections`)
  return response.data
}

// SCORM (W1): launch a module (4-hour content link + saved state), save the
// player's state, upload a package (HR admins; .zip up to 500 MB).
export async function launchScormSection(enrollmentId: string, sectionId: string) {
  const response = await apiClient.post(`/lms/enrollments/${enrollmentId}/sections/${sectionId}/scorm/launch`)
  return response.data
}

export async function saveScormRuntime(enrollmentId: string, sectionId: string, body: Record<string, unknown>) {
  const response = await apiClient.put(`/lms/enrollments/${enrollmentId}/sections/${sectionId}/scorm/runtime`, body)
  return response.data as { ok: boolean; section_completed: boolean; course: { progress_pct: number; completed: boolean } | null }
}

export async function uploadScormPackage(courseId: string, file: File, onProgress?: (pct: number) => void) {
  const form = new FormData()
  form.append('file', file)
  const response = await apiClient.post(`/lms/courses/${courseId}/scorm`, form, {
    // The client defaults to JSON; with that header Axios turns FormData into a
    // JSON body. multipart/form-data keeps the file as a stream and the browser
    // adds the boundary.
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 30 * 60 * 1000,
    onUploadProgress: (e) => { if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100)) },
  })
  return response.data
}

// Course Studio (W1, W2): the learning team (L&D / T&D) and named trainers author
// courses as drafts out of blocks, then send them for approval (W2). The API
// enforces membership and who approves.
export type StudioStatus = 'draft' | 'in_review' | 'published' | 'retired'
export interface StudioCourse {
  id: string
  title: string
  description: string | null
  category: string | null
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  duration_hours: number
  is_mandatory: boolean
  status: StudioStatus
  thumbnail_emoji?: string | null
  version_no?: number
  version_of?: string | null
  open_version_id?: string | null
  review_stage?: 'manager' | 'ld_head' | null
  review_approver_name?: string | null
  review_since?: string | null
  returned_reason?: string | null
  returned_by_name?: string | null
  returned_at?: string | null
  created_by_name?: string | null
  section_count?: number
  package_count?: number
  enrollment_count?: number
  updated_at?: string
  published_at?: string | null
}
export type StudioCourseInput = Partial<Pick<StudioCourse, 'title' | 'description' | 'category' | 'difficulty' | 'duration_hours' | 'is_mandatory' | 'thumbnail_emoji'>>

// One block of a course.
export interface CourseBlock {
  id: string
  title: string
  content: string
  section_order: number
  section_type: 'text' | 'video' | 'file' | 'scorm'
  duration_minutes?: number | null
  scorm_package_id?: string | null
  file_name?: string | null
  file_mime?: string | null
  file_bytes?: number | null
}
export interface CourseReviewStep {
  submission: number
  step: number
  stage: 'manager' | 'ld_head'
  status: 'pending' | 'approved' | 'returned' | 'withdrawn' | 'superseded'
  reason: string | null
  created_at?: string
  decided_at: string | null
  approver_name: string | null
}

export async function getStudioCategories() {
  const response = await apiClient.get('/lms/studio/categories')
  return response.data as { categories: string[] }
}

export async function getStudioCourses() {
  const response = await apiClient.get('/lms/studio/courses')
  return response.data as { courses: StudioCourse[] }
}

export async function createStudioCourse(body: StudioCourseInput & { title: string; is_mandatory: boolean }) {
  const response = await apiClient.post('/lms/studio/courses', body)
  return response.data as { course: StudioCourse }
}

export async function updateStudioCourse(id: string, body: StudioCourseInput) {
  const response = await apiClient.put(`/lms/studio/courses/${id}`, body)
  return response.data as { course: StudioCourse }
}

// Send a draft for approval; published at once only where nobody else must approve.
export async function submitStudioCourse(id: string) {
  const response = await apiClient.post(`/lms/studio/courses/${id}/submit`)
  return response.data as { course: StudioCourse; published: boolean }
}

export async function withdrawStudioCourse(id: string) {
  const response = await apiClient.post(`/lms/studio/courses/${id}/withdraw`)
  return response.data as { ok: true }
}

export async function newStudioVersion(id: string) {
  const response = await apiClient.post(`/lms/studio/courses/${id}/versions`)
  return response.data as { course: StudioCourse }
}

export async function getStudioBlocks(courseId: string) {
  const response = await apiClient.get(`/lms/studio/courses/${courseId}/sections`)
  return response.data as { course: StudioCourse; sections: CourseBlock[]; reviews: CourseReviewStep[] }
}

export async function addStudioBlock(courseId: string, body: { section_type: 'text' | 'video'; title: string; content: string; duration_minutes?: number | null }) {
  const response = await apiClient.post(`/lms/studio/courses/${courseId}/sections`, body)
  return response.data as { section: CourseBlock }
}

export async function updateStudioBlock(courseId: string, sectionId: string, body: { title?: string; content?: string; duration_minutes?: number | null }) {
  const response = await apiClient.put(`/lms/studio/courses/${courseId}/sections/${sectionId}`, body)
  return response.data as { section: CourseBlock }
}

export async function removeStudioBlock(courseId: string, sectionId: string) {
  const response = await apiClient.delete(`/lms/studio/courses/${courseId}/sections/${sectionId}`)
  return response.data
}

export async function reorderStudioBlocks(courseId: string, ids: string[]) {
  const response = await apiClient.put(`/lms/studio/courses/${courseId}/sections/order`, { ids })
  return response.data
}

export async function uploadStudioFile(courseId: string, file: File, onProgress?: (pct: number) => void) {
  const form = new FormData()
  form.append('file', file)
  const response = await apiClient.post(`/lms/studio/courses/${courseId}/sections/file`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 10 * 60 * 1000,
    onUploadProgress: (e) => { if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100)) },
  })
  return response.data as { section: CourseBlock }
}

// A file block's file, fetched with the user's token (an <a href> would not carry it).
export async function getBlockFile(courseId: string, sectionId: string) {
  const response = await apiClient.get(`/lms/courses/${courseId}/sections/${sectionId}/file`, { responseType: 'blob', timeout: 10 * 60 * 1000 })
  return response.data as Blob
}

// Course approvals (W2): what is waiting for me, wherever I sit in the organisation.
export interface CourseReviewItem {
  id: string
  course_id: string
  stage: 'manager' | 'ld_head'
  step: number
  title: string
  version_no: number
  thumbnail_emoji: string | null
  author_name: string | null
  section_count: number
  waiting_days: number
  created_at: string
}
export async function getCourseReviews() {
  const response = await apiClient.get('/lms/course-reviews')
  return response.data as { reviews: CourseReviewItem[] }
}
export async function getCourseReview(id: string) {
  const response = await apiClient.get(`/lms/course-reviews/${id}`)
  return response.data as {
    review: { id: string; course_id: string; stage: 'manager' | 'ld_head'; step: number; author_name: string | null; created_at: string }
    course: StudioCourse & { version_of?: string | null }
    sections: CourseBlock[]
    history: CourseReviewStep[]
  }
}
export async function approveCourseReview(id: string) {
  const response = await apiClient.post(`/lms/course-reviews/${id}/approve`)
  return response.data as { published: boolean; next_approver_id: string | null }
}
export async function returnCourseReview(id: string, reason: string) {
  const response = await apiClient.post(`/lms/course-reviews/${id}/return`, { reason })
  return response.data as { ok: true }
}

// Learning team: play a SCORM module before publishing. Nothing is saved.
export async function previewScormSection(courseId: string, sectionId: string) {
  const response = await apiClient.post(`/lms/studio/courses/${courseId}/sections/${sectionId}/scorm/preview`)
  return response.data
}

// Organisation > Learning team: mark a department as the L&D / T&D team.
export async function setDepartmentLearningTeam(departmentId: string, isLearningTeam: boolean) {
  const response = await apiClient.put(`/departments/${departmentId}/learning-team`, { is_learning_team: isLearningTeam })
  return response.data
}

export async function completeCourseSection(enrollmentId: string, sectionId: string) {
  const response = await apiClient.post(`/lms/enrollments/${enrollmentId}/sections/${sectionId}/complete`)
  return response.data
}

export async function getCompetencyFrameworks() {
  const response = await apiClient.get('/competency/frameworks')
  return response.data
}

export async function getFrameworkCompetencies(code: string) {
  const response = await apiClient.get(`/competency/frameworks/${code}/competencies`)
  return response.data
}

export async function getCompetencySettings() {
  const response = await apiClient.get('/competency/settings')
  return response.data
}

export async function updateCompetencySettings(data: Record<string, any>) {
  const response = await apiClient.put('/competency/settings', data)
  return response.data
}

export async function getMyCompetencyAssessments(cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/competency/assessments/me${params}`)
  return response.data
}

export async function getUserCompetencyAssessments(userId: string, cycleId?: string) {
  const params = cycleId ? `?cycle_id=${cycleId}` : ''
  const response = await apiClient.get(`/competency/assessments/user/${userId}${params}`)
  return response.data
}

export async function saveCompetencyAssessment(userId: string, data: Record<string, any>) {
  const response = await apiClient.put(`/competency/assessments/user/${userId}`, data)
  return response.data
}

export async function getMyTalentPosition() {
  const response = await apiClient.get('/talent/my-position')
  return response.data
}

// The bell (W48): the caller's own notifications, newest first.
export async function getMyNotifications(): Promise<{ items: { id: string; kind: string; title: string; body: string; created_at: string; read: boolean }[]; unread_count: number }> {
  const response = await apiClient.get('/notifications')
  return response.data
}

export async function markNotificationRead(id: string) {
  const response = await apiClient.put(`/notifications/${id}/read`)
  return response.data
}

export async function markAllNotificationsRead() {
  const response = await apiClient.put('/notifications/read-all')
  return response.data
}

// -- Assessment engine (W3): processes, banks, schedules, tests, course assessments --
export type PktBank = { process_id?: string; course_id?: string; bank?: 'general' | 'process' | 'course' | 'all' }

export async function getPktQuestions(bank: PktBank = {}) {
  const params = new URLSearchParams()
  Object.entries(bank).forEach(([k, v]) => { if (v) params.append(k, String(v)) })
  const response = await apiClient.get(`/pkt/questions${params.toString() ? `?${params.toString()}` : ''}`)
  return response.data
}

export async function createPktQuestion(data: Record<string, any>) {
  const response = await apiClient.post('/pkt/questions', data)
  return response.data
}

// W74 bulk upload: commit=false checks every row and writes nothing; commit=true adds
// the valid rows to the bank (a process, a course, or neither = the general bank).
export async function bulkPktQuestions(bank: { process_id?: string | null; course_id?: string | null }, rows: any[], commit: boolean) {
  const response = await apiClient.post('/pkt/questions/bulk', { commit, process_id: bank.process_id ?? null, course_id: bank.course_id ?? null, rows })
  return response.data as { rows: { sheet: string; row: number; ok: boolean; errors: string[] }[]; valid: number; invalid: number; created: number; by_type: Record<string, number> }
}

export async function deletePktQuestion(id: string) {
  const response = await apiClient.delete(`/pkt/questions/${id}`)
  return response.data
}

export async function startPracticeTest(count?: number, topic?: string) {
  const response = await apiClient.post('/pkt/practice', { ...(count ? { count } : {}), ...(topic ? { topic } : {}) })
  return response.data
}

export async function openPktTest(testId: string) {
  const response = await apiClient.get(`/pkt/tests/${testId}`)
  return response.data
}

// One answer per question: selected_option (MCQ), blanks (fill in), or matches (matching; left = index).
export type PktAnswer = { question_id: string; selected_option?: string; blanks?: string[]; matches?: { left: number; right: string }[] }
export async function submitPktTest(data: { test_id: string; answers: PktAnswer[]; time_taken_seconds: number }) {
  const response = await apiClient.post('/pkt/submit', data)
  return response.data
}

export async function getMyPkt() {
  const response = await apiClient.get('/pkt/my')
  return response.data
}

export async function getPktHistory() {
  const response = await apiClient.get('/pkt/history')
  return response.data
}

export async function getPktStats() {
  const response = await apiClient.get('/pkt/stats')
  return response.data
}

export async function getPktProcesses() {
  const response = await apiClient.get('/pkt/processes')
  return response.data
}

export async function createPktProcess(data: { name: string; description?: string | null }) {
  const response = await apiClient.post('/pkt/processes', data)
  return response.data
}

export async function updatePktProcess(id: string, data: { name?: string; description?: string | null; is_active?: boolean }) {
  const response = await apiClient.put(`/pkt/processes/${id}`, data)
  return response.data
}

export async function getPktProcessMembers() {
  const response = await apiClient.get('/pkt/process-members')
  return response.data
}

export async function setPktProcessMembers(processId: string | null, userIds: string[]) {
  const response = await apiClient.put('/pkt/process-members', { process_id: processId, user_ids: userIds })
  return response.data
}

export async function getPktSchedules() {
  const response = await apiClient.get('/pkt/schedules')
  return response.data
}

export async function savePktSchedule(processId: string, data: { day_of_month: number; question_count: number; pass_mark_pct: number; window_days: number; is_active: boolean }) {
  const response = await apiClient.put(`/pkt/processes/${processId}/schedule`, data)
  return response.data
}

export async function getPktRuns() {
  const response = await apiClient.get('/pkt/runs')
  return response.data
}

export async function getPktRunResults(scheduleId: string, runDate: string) {
  const response = await apiClient.get(`/pkt/runs/${scheduleId}/${runDate}`)
  return response.data
}

export async function getCourseAssessmentConfig(courseId: string) {
  const response = await apiClient.get(`/lms/studio/courses/${courseId}/assessment`)
  return response.data
}

export async function saveCourseAssessmentConfig(courseId: string, data: { question_count: number; pass_mark_pct: number; max_attempts: number; is_active: boolean }) {
  const response = await apiClient.put(`/lms/studio/courses/${courseId}/assessment`, data)
  return response.data
}

export async function getEnrollmentAssessment(enrollmentId: string) {
  const response = await apiClient.get(`/lms/enrollments/${enrollmentId}/assessment`)
  return response.data
}

export async function startEnrollmentAssessment(enrollmentId: string) {
  const response = await apiClient.post(`/lms/enrollments/${enrollmentId}/assessment/start`)
  return response.data
}

export async function resetEnrollmentAssessment(enrollmentId: string, attempts?: number) {
  const response = await apiClient.post(`/lms/enrollments/${enrollmentId}/assessment/reset`, attempts ? { attempts } : {})
  return response.data
}

export async function getLockedAssessments() {
  const response = await apiClient.get('/lms/assessments/locked')
  return response.data
}

export async function getCOPCReport() {
  const response = await apiClient.get('/scorecard/copc-report')
  return response.data
}
export async function getSixSigmaReport() {
  const response = await apiClient.get('/scorecard/sixsigma-report')
  return response.data
}
export async function logKpiWarningAcknowledged(data: { kpi_count: number; employee_name: string; manager_name: string; cycle_name: string }) {
  const response = await apiClient.post('/kpi/warning-acknowledged', data)
  return response.data
}
export async function getHrAdmins() {
  const response = await apiClient.get('/users/hr-admins')
  return response.data
}
export async function getPredictiveTeam() {
  const response = await apiClient.get('/predictive/team')
  return response.data
}

export async function getPredictiveMe() {
  const response = await apiClient.get('/predictive/me')
  return response.data
}
export async function submitEmployeeFlag(data: { employee_id: string; flag_type: 'pip' | 'release'; manager_comment: string; performance_snapshot: any; pip_start_date?: string; pip_end_date?: string; pip_form_data?: any }) {
  const response = await apiClient.post('/flags', data)
  return response.data
}

export async function getMyPip() {
  const response = await apiClient.get('/flags/my-pip')
  return response.data
}

export async function acknowledgePip(flagId: string, employeeResponse?: string) {
  const response = await apiClient.put(`/flags/${flagId}/acknowledge`, { employee_response: employeeResponse })
  return response.data
}

export async function getActivePips() {
  const response = await apiClient.get('/flags/active-pips')
  return response.data
}

export async function getPipCheckins(flagId: string) {
  const response = await apiClient.get(`/flags/pip-checkins/${flagId}`)
  return response.data
}

export async function logPipCheckin(data: { flag_id: string; status: string; notes: string; kpi_updates?: Record<string, any> }) {
  const response = await apiClient.post('/flags/pip-checkins', data)
  return response.data
}

export async function closePip(flagId: string, data: { outcome: string; outcome_notes: string }) {
  const response = await apiClient.put(`/flags/${flagId}/close`, data)
  return response.data
}

export async function getEmployeeFlags(employeeId: string) {
  const response = await apiClient.get(`/flags/employee/${employeeId}`)
  return response.data
}

export async function getPendingFlags() {
  const response = await apiClient.get('/flags/pending')
  return response.data
}

export async function getFlagCounts() {
  const response = await apiClient.get('/flags/counts')
  return response.data
}

export async function getClosedFlags() {
  const response = await apiClient.get('/flags/closed')
  return response.data
}

export async function getFlagsReport(params?: { type?: string[]; outcome?: string[]; name?: string }): Promise<string> {
  const qs = new URLSearchParams()
  if (params?.type && params.type.length > 0) qs.set('type', params.type.join(','))
  if (params?.outcome && params.outcome.length > 0) qs.set('outcome', params.outcome.join(','))
  if (params?.name && params.name.trim()) qs.set('name', params.name.trim())
  const query = qs.toString()
  const response = await apiClient.get(`/flags/report${query ? '?' + query : ''}`, { responseType: 'text' })
  return response.data
}

export async function confirmFlagConversation(flagId: string, hrComment: string) {
  const response = await apiClient.put(`/flags/${flagId}/confirm`, { hr_comment: hrComment })
  return response.data
}
export async function delegateFlag(flagId: string, data: { delegate_to: string; due_date: string; delegation_notes: string }) {
  const response = await apiClient.post(`/flags/${flagId}/delegate`, data)
  return response.data
}

export async function getHrExecutives() {
  const response = await apiClient.get('/flags/hr-executives')
  return response.data
}
export async function getMyRecommendations() {
  const response = await apiClient.get('/recommendations/my')
  return response.data
}

export async function getTeamMemberRecommendations(userId: string) {
  const response = await apiClient.get(`/recommendations/team/${userId}`)
  return response.data
}

// W19: approving an "extended" outcome restarts the PIP to new_end_date (YYYY-MM-DD).
export async function confirmPipClosure(flagId: string, data: { approved: boolean; hr_notes: string; new_end_date?: string }) {
  const response = await apiClient.put(`/flags/${flagId}/confirm-closure`, data)
  return response.data
}

// ─── Privacy Acknowledgement ──────────────────────────────────────────
// Add these two functions to the END of src/api/client.ts
// (after line 604, after confirmPipClosure)

export async function getPrivacyStatus() {
  const { data } = await apiClient.get('/privacy/status')
  return data as {
    needs_acknowledgement: boolean
    current_version: string
    organization_name: string
    acknowledgement_text: string
    acknowledged_at: string | null
  }
}

export async function acknowledgePrivacy(version: string) {
const { data } = await apiClient.post('/privacy/acknowledge', { acknowledgement_version: version })
return data as {
success: boolean
was_new: boolean
acknowledgement_id: string
acknowledged_at: string
version: string
}
}

export async function softDeleteUser(
  userId: string,
  data: { exit_reason: string; exit_date?: string; notes: string }
) {
  const { data: res } = await apiClient.delete(`/users/${userId}`, { data })
  return res as {
    success: boolean
    message: string
    target_id: string
    was_already_departed: boolean
    departure_event: {
      departure_event_id: string
      was_created: boolean
      billing_year: number
      idempotency_key: string
    }
  }
}

export async function listDepartures(filters?: {
  brief_status?: string
  trigger_source?: string
  from?: string
  to?: string
  limit?: number
}) {
  const params = new URLSearchParams()
  if (filters?.brief_status) params.set('brief_status', filters.brief_status)
  if (filters?.trigger_source) params.set('trigger_source', filters.trigger_source)
  if (filters?.from) params.set('from', filters.from)
  if (filters?.to) params.set('to', filters.to)
  if (filters?.limit) params.set('limit', String(filters.limit))
  const qs = params.toString()
  const { data } = await apiClient.get(`/departures${qs ? `?${qs}` : ''}`)
  return data as {
    departures: any[]
    count: number
    summary: {
      by_billing_year: Record<string, number>
      by_trigger_source: Record<string, number>
      by_brief_status: Record<string, number>
    }
    filters_applied: Record<string, any>
  }
}

export async function getDeparture(id: string) {
  const { data } = await apiClient.get(`/departures/${id}`)
  return data as { departure: any }
}

export async function generateBrief(departureId: string) {
  const { data } = await apiClient.post(`/departures/${departureId}/generate-brief`, {})
  return data as {
    success: boolean
    brief_id: string
    tokens_input: number
    tokens_output: number
    duration_ms: number
  }
}

export async function getBrief(departureId: string) {
  const { data } = await apiClient.get(`/briefs/${departureId}`)
  return data as { brief: any }
}

// Append this to the END of src/api/client.ts (after getBrief)

export async function suggestBriefsForUser(userId: string) {
  const { data } = await apiClient.get(`/briefs/suggest-for-user/${userId}`)
  return data as {
    suggestions: Array<{
      departure_event_id: string
      employee_id: string
      executive_summary: string
      generated_at: string
      departed_at: string
      employee_name: string
      employee_role: string
    }>
    count: number
    department_id?: string
    reason?: string
  }
}

// Append this to the END of src/api/client.ts (after the last existing function)

export async function getMyAdaptiveAssignments() {
  const { data } = await apiClient.get('/adaptive-learning/my-assignments')
  return data as {
    assignments: Array<{
      enrollment_id: string
      course_id: string
      status: string
      progress_pct: number
      assigned_reason: string
      enrolled_at: string
      due_date: string | null
      course_title: string
      course_description: string | null
      course_category: string | null
      course_difficulty: string | null
      duration_hours: number
      thumbnail_emoji: string | null
      instructor: string | null
      source_kpi_name: string | null
      source_kpi_rag: string | null
      assigned_by_name: string | null
    }>
    total_count: number
    counts_by_reason: Record<string, number>
  }
}
// -- Org Setup Wizard + Organisation settings (W6) --
export async function getBands() {
  const response = await apiClient.get('/org-setup/bands')
  return response.data as { cycle_id: string | null; default: { green: number; amber: number }; departments: Record<string, { green: number; amber: number }> }
}

export async function getOrgSetup() {
  const response = await apiClient.get('/org-setup')
  return response.data
}

export async function saveOrgSettings(data: Record<string, any>) {
  const response = await apiClient.put('/org-setup/settings', data)
  return response.data
}

export async function setOrgSetupProgress(step: string, done: boolean) {
  const response = await apiClient.put('/org-setup/progress', { step, done })
  return response.data
}

// The KPI areas a department name suggests (pre-fills the department form).
export async function suggestKpiAreas(name: string) {
  const response = await apiClient.get('/org-setup/kpi-areas/suggest', { params: { name } })
  return response.data as { areas: string[] }
}

export async function createDepartment(data: Record<string, any>) {
  const response = await apiClient.post('/org-setup/departments', data)
  return response.data
}

export async function updateDepartment(id: string, data: Record<string, any>) {
  const response = await apiClient.put(`/org-setup/departments/${id}`, data)
  return response.data
}

export async function createDesignation(data: Record<string, any>) {
  const response = await apiClient.post('/org-setup/designations', data)
  return response.data
}

export async function updateDesignation(id: string, data: Record<string, any>) {
  const response = await apiClient.put(`/org-setup/designations/${id}`, data)
  return response.data
}

export async function proposeDepartmentBands(departmentId: string, green: number, amber: number, reason: string) {
  const response = await apiClient.post(`/org-setup/departments/${departmentId}/band-proposals`, { band_green_min: green, band_amber_min: amber, reason })
  return response.data
}

export async function getBandProposals() {
  const response = await apiClient.get('/org-setup/band-proposals')
  return response.data as { to_decide: any[]; mine: any[] }
}

export async function decideBandProposal(id: string, decision: 'approve' | 'reject', reason?: string) {
  const response = await apiClient.post(`/org-setup/band-proposals/${id}/decide`, decision === 'reject' ? { decision, reason } : { decision })
  return response.data
}

export async function withdrawBandProposal(id: string) {
  const response = await apiClient.post(`/org-setup/band-proposals/${id}/withdraw`)
  return response.data
}

// -- Per-employee reopen of a closed review cycle (W7) --
export async function getReopenOptions() {
  const response = await apiClient.get('/reopen-requests/options')
  return response.data as { cycles: Array<{ id: string; name: string }>; reports: Array<{ id: string; full_name: string }> }
}

export async function getReopenRequests() {
  const response = await apiClient.get('/reopen-requests')
  return response.data as { items: any[]; can_decide: boolean }
}

export async function requestReopen(cycleId: string, employeeId: string, reasonCategory: string, reason: string) {
  const response = await apiClient.post(`/review-cycles/${cycleId}/reopen-requests`, { employee_id: employeeId, reason_category: reasonCategory, reason })
  return response.data
}

export async function decideReopen(id: string, decision: 'approve' | 'reject', reason?: string) {
  const response = await apiClient.post(`/reopen-requests/${id}/decide`, decision === 'reject' ? { decision, reason } : { decision })
  return response.data
}

// W53 planned maintenance: windows affecting the caller's organisation (banner).
export interface MaintenanceNotice {
  id: string
  starts_at: string
  ends_at: string
  kind: 'database' | 'server' | 'release'
  short_notice: boolean
  in_progress: boolean
}
export async function getUpcomingMaintenance(): Promise<MaintenanceNotice[]> {
  const response = await apiClient.get('/maintenance/upcoming')
  return response.data?.windows ?? []
}
