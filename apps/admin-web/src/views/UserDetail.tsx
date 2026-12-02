import { useEffect, useState } from 'react'
import { useApi, type ApiResult, type UserDetailResponse } from '../api'
import { fmtDate, titleCase } from '../format'
import { ErrorBox, StatusBadge } from './ui'
import UserKpis from './UserKpis'

// One user, read-only (MCP Cycle 3, view 1). Who they are in the client's org,
// whether they can sign in (the same checks the API makes), and what failed
// for them recently. No free text. Every view is audited ('Viewed user').

const ROLE_LABEL: Record<string, string> = { super_admin: 'Super admin', hr_admin: 'HR admin' }
const roleLabel = (r: string | null) => (r ? ROLE_LABEL[r] ?? titleCase(r) : '—')

export default function UserDetail({ tenantId, userId }: { tenantId: string; userId: string }) {
  const api = useApi()
  const [res, setRes] = useState<ApiResult<UserDetailResponse> | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    setRes(null)
    api<UserDetailResponse>('GET', `/tenants/${tenantId}/users/${userId}`).then((r) => { if (!cancelled) setRes(r) })
    return () => { cancelled = true }
  }, [api, tenantId, userId])

  const back = <p><a href={`#/tenants/${tenantId}`}>← Tenant</a></p>
  if (!res) return <section className="mcp-page">{back}<p className="mcp-muted">Loading user…</p></section>
  if (!res.ok) return <section className="mcp-page">{back}<ErrorBox res={res} /></section>

  const { user: u, access, recent_errors } = res.data
  const copyId = async () => {
    try { await navigator.clipboard.writeText(u.id); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* clipboard unavailable */ }
  }
  const activityQ = new URLSearchParams({ tenant_id: tenantId, actor_id: u.id }).toString()

  return (
    <section className="mcp-page">
      {back}
      <div className="mcp-page-head">
        <h1>{u.full_name} <StatusBadge status={u.deleted_at ? 'removed' : u.employment_status ?? 'unknown'} /></h1>
        <a className="mcp-btn mcp-btn-ghost" href={`#/audit?${activityQ}`}>Activity</a>
      </div>

      <div className={access.can_sign_in ? 'mcp-success' : 'mcp-note'} role="status">
        {access.can_sign_in ? 'This user can sign in.' : 'This user cannot sign in right now:'}
      </div>
      <ul className="mcp-access">
        {access.checks.map((c) => (
          <li key={c.key}>{c.ok ? '✓' : '✗'} <strong>{c.label}.</strong> <span className="mcp-sub">{c.detail}</span></li>
        ))}
      </ul>

      <div className="mcp-grid">
        <div className="mcp-panel">
          <h2>In the organisation</h2>
          <dl className="mcp-dl">
            <dt>Role</dt><dd>{roleLabel(u.role)}</dd>
            <dt>Department</dt><dd>{u.department_name ?? <span className="mcp-muted">Not assigned</span>}</dd>
            <dt>Designation</dt><dd>{u.designation_name ?? <span className="mcp-muted">Not assigned</span>}</dd>
            <dt>Manager</dt><dd>{u.manager_id ? <a href={`#/tenants/${tenantId}/users/${u.manager_id}`}>{u.manager_name}</a> : <span className="mcp-muted">None</span>}{u.manager_role ? ` (${roleLabel(u.manager_role)})` : ''}</dd>
            <dt>Direct reports</dt><dd>{u.direct_reports}</dd>
            {u.exit_reason && <><dt>Exit</dt><dd>{titleCase(u.exit_reason)}{u.exit_date ? `, ${fmtDate(u.exit_date)}` : ''}</dd></>}
          </dl>
        </div>
        <div className="mcp-panel">
          <h2>Account</h2>
          <dl className="mcp-dl">
            <dt>Email</dt><dd>{u.email}</dd>
            <dt>Login linked</dt><dd>{u.has_login ? 'Yes' : 'No'}</dd>
            <dt>Last sign-in</dt><dd>{u.last_login_at ? fmtDate(u.last_login_at) : <span className="mcp-muted">Never</span>}</dd>
            {u.sessions_valid_after && <><dt>Sessions revoked</dt><dd>{fmtDate(u.sessions_valid_after)}</dd></>}
            <dt>Source</dt><dd>{u.hris_sync_source ? `HRIS (${u.hris_sync_source}), last sync ${fmtDate(u.hris_synced_at)}` : 'Added in Kinalys'}</dd>
            <dt>Created</dt><dd>{fmtDate(u.created_at)}</dd>
            <dt>User id</dt><dd><code className="mcp-sub">{u.id}</code> <button className="mcp-btn mcp-btn-ghost" type="button" onClick={copyId}>{copied ? 'Copied' : 'Copy'}</button></dd>
          </dl>
          <p className="mcp-sub">The user id is what the repro tools take (<code>--as</code> / <code>--login-as</code>).</p>
        </div>
      </div>

      <UserKpis tenantId={tenantId} userId={userId} />

      <div className="mcp-panel">
        <h2>Recent errors</h2>
        {recent_errors.length === 0 ? <p className="mcp-muted">No recorded errors for this user in the last 90 days.</p> : (
          <table className="mcp-table">
            <thead><tr><th>When</th><th>Ref</th><th>Request</th><th>Result</th></tr></thead>
            <tbody>
              {recent_errors.map((e) => (
                <tr key={e.ref}>
                  <td>{fmtDate(e.created_at)}</td>
                  <td><a href={`#/errors?ref=${e.ref}`}>{e.ref}</a></td>
                  <td><code>{e.method} {e.route}</code></td>
                  <td>{e.status} · {e.error_code}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
