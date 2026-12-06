import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useApi, PLANS, type ApiResult, type Tenant, type TenantDetailResponse } from '../api'
import { fmtDate, timeZoneOptions, titleCase } from '../format'
import { ErrorBox, StatusBadge } from './ui'
import TenantUsers from './TenantUsers'
import ReproKit from './ReproKit'

type Fail = Extract<ApiResult<unknown>, { ok: false }>

export default function TenantDetail({ id }: { id: string }) {
  const api = useApi()
  const [res, setRes] = useState<ApiResult<TenantDetailResponse> | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setRes(await api<TenantDetailResponse>('GET', `/tenants/${id}`))
  }, [api, id])

  useEffect(() => { setRes(null); load() }, [load])

  if (!res) return <section className="mcp-page"><p className="mcp-muted">Loading tenant…</p></section>
  if (!res.ok) {
    return (
      <section className="mcp-page">
        <p><a href="#/tenants">← Tenants</a></p>
        <ErrorBox res={res} />
      </section>
    )
  }

  const { tenant, users, settings, is_operating_tenant } = res.data
  const done = (msg: string) => { setNotice(msg); load() }

  return (
    <section className="mcp-page">
      <p><a href="#/tenants">← Tenants</a></p>
      <div className="mcp-page-head">
        <h1>{tenant.name} <StatusBadge status={tenant.status} /></h1>
        <a className="mcp-btn mcp-btn-ghost" href={`#/audit?tenant_id=${tenant.id}`}>Activity</a>
        <a className="mcp-btn mcp-btn-ghost" href={`#/errors?tenant_id=${tenant.id}`}>Errors</a>
        <a className="mcp-btn mcp-btn-ghost" href={`#/tenants/${tenant.id}/cycles`}>Cycles &amp; flags</a>
        <a className="mcp-btn mcp-btn-ghost" href={`#/tenants/${tenant.id}/learning`}>Learning &amp; AI</a>
      </div>
      {is_operating_tenant && <p className="mcp-note">This is the Kinalys operating tenant. It cannot be suspended from MCP.</p>}
      {notice && <p className="mcp-success" role="status">{notice}</p>}

      <div className="mcp-grid">
        <div className="mcp-panel">
          <h2>Details</h2>
          <dl className="mcp-dl">
            <dt>Slug</dt><dd><code>{tenant.slug}</code></dd>
            <dt>Plan</dt><dd>{titleCase(tenant.plan)}</dd>
            <dt>User limit</dt><dd>{tenant.max_users}</dd>
            <dt>Timezone</dt><dd>{tenant.timezone || 'UTC'}</dd>
            <dt>Created</dt><dd>{fmtDate(tenant.created_at)}</dd>
            <dt>Last updated</dt><dd>{fmtDate(tenant.updated_at)}</dd>
            <dt>Tenant id</dt><dd><code className="mcp-sub">{tenant.id}</code></dd>
          </dl>
        </div>
        <div className="mcp-panel">
          <h2>User summary</h2>
          <dl className="mcp-dl">
            <dt>Total</dt><dd>{users.total} of {tenant.max_users}</dd>
            <dt>With a login</dt><dd>{users.with_login}</dd>
            <dt>Super admins</dt><dd>{users.super_admins}</dd>
            <dt>HR admins</dt><dd>{users.hr_admins}</dd>
            <dt>Last active</dt><dd>{fmtDate(users.last_login_at)}</dd>
          </dl>
        </div>
        <div className="mcp-panel">
          <h2>Settings</h2>
          {settings ? (
            <dl className="mcp-dl">
              <dt>Modules</dt><dd>{[settings.pms_enabled && 'PMS', settings.lms_enabled && 'LMS'].filter(Boolean).join(' + ') || 'None'} ({titleCase(settings.module_mode)})</dd>
              <dt>Methodology</dt><dd>{settings.default_methodology.toUpperCase()}</dd>
              <dt>Review cycle</dt><dd>{titleCase(settings.default_review_cycle)}</dd>
              <dt>AI coaching</dt><dd>{settings.ai_coaching_enabled ? 'On' : 'Off'}</dd>
              <dt>HRIS</dt><dd>{settings.hris_connected ? 'Connected' : 'Not connected'}</dd>
            </dl>
          ) : <p className="mcp-error">No settings row — this tenant was not created through MCP. Investigate before onboarding.</p>}
        </div>
      </div>

      <TenantUsers tenant={tenant} onChanged={load} />
      <ReproKit tenantId={tenant.id} />
      <EditPanel tenant={tenant} onSaved={() => done('Changes saved and recorded in the audit log.')} />
      <StatusPanel tenant={tenant} locked={is_operating_tenant}
        onChanged={(to) => done(to === 'suspended'
          ? 'Tenant suspended. Its users are blocked on their next request. Recorded in the audit log.'
          : 'Tenant re-enabled. Its users can sign in again. Recorded in the audit log.')} />
    </section>
  )
}

function EditPanel({ tenant, onSaved }: { tenant: Tenant; onSaved: () => void }) {
  const api = useApi()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(tenant.name)
  const [plan, setPlan] = useState(tenant.plan)
  const [maxUsers, setMaxUsers] = useState(String(tenant.max_users))
  const [timezone, setTimezone] = useState(tenant.timezone || 'UTC')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<Fail | null>(null)

  useEffect(() => { setName(tenant.name); setPlan(tenant.plan); setMaxUsers(String(tenant.max_users)); setTimezone(tenant.timezone || 'UTC') }, [tenant])

  const max = Number(maxUsers)
  const changes: Record<string, unknown> = {}
  if (name.trim() !== tenant.name) changes.name = name.trim()
  if (plan !== tenant.plan) changes.plan = plan
  if (max !== tenant.max_users) changes.max_users = max
  if (timezone !== (tenant.timezone || 'UTC')) changes.timezone = timezone
  const invalid = name.trim().length < 2 || !Number.isInteger(max) || max < 1 || max > 100000

  async function save(e: FormEvent) {
    e.preventDefault()
    if (invalid || Object.keys(changes).length === 0 || busy) return
    setBusy(true); setErr(null)
    const r = await api('PATCH', `/tenants/${tenant.id}`, changes)
    setBusy(false)
    if (r.ok) { setOpen(false); onSaved() } else setErr(r)
  }

  if (!open) return <div className="mcp-panel"><button className="mcp-btn mcp-btn-ghost" onClick={() => setOpen(true)}>Edit name, plan, user limit or timezone</button></div>
  return (
    <form className="mcp-panel mcp-form" onSubmit={save}>
      <h2>Edit tenant</h2>
      <label>Organisation name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} /></label>
      <label>Plan<select value={plan} onChange={(e) => setPlan(e.target.value)}>
        {[...new Set([...PLANS, tenant.plan])].map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}
      </select></label>
      <label>User limit<input type="number" min={1} max={100000} step={1} value={maxUsers} onChange={(e) => setMaxUsers(e.target.value)} /></label>
      <label>Timezone<select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
        {timeZoneOptions(tenant.timezone).map((z) => <option key={z} value={z}>{z}</option>)}
      </select></label>
      <p className="mcp-sub">The client's dates (today, deadlines, quarters) follow this zone. The console always shows IST.</p>
      {err && <ErrorBox res={err} />}
      <div className="mcp-actions">
        <button className="mcp-btn" type="submit" disabled={busy || invalid || Object.keys(changes).length === 0}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button className="mcp-btn mcp-btn-ghost" type="button" onClick={() => { setOpen(false); setErr(null) }}>Cancel</button>
      </div>
    </form>
  )
}

function StatusPanel({ tenant, locked, onChanged }: { tenant: Tenant; locked: boolean; onChanged: (to: 'suspended' | 'active') => void }) {
  const api = useApi()
  const suspending = tenant.status === 'active'
  const [reason, setReason] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<Fail | null>(null)

  useEffect(() => { setReason(''); setConfirm(''); setErr(null) }, [tenant.status])

  if (suspending && locked) return null

  const reasonOk = reason.trim().length >= 10 && reason.trim().length <= 500
  const confirmOk = !suspending || confirm === tenant.slug

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!reasonOk || !confirmOk || busy) return
    setBusy(true); setErr(null)
    const r = await api('POST', `/tenants/${tenant.id}/${suspending ? 'suspend' : 'enable'}`, { reason: reason.trim() })
    setBusy(false)
    if (r.ok) onChanged(suspending ? 'suspended' : 'active'); else setErr(r)
  }

  return (
    <form className={`mcp-panel mcp-form ${suspending ? 'mcp-danger' : ''}`} onSubmit={submit}>
      <h2>{suspending ? 'Suspend tenant' : 'Re-enable tenant'}</h2>
      <p className="mcp-muted">
        {suspending
          ? 'Every user of this tenant is blocked on their next request and sees a "suspended" screen. Their data is untouched. You can re-enable at any time.'
          : 'Users regain access on their next request. Nothing else changes.'}
      </p>
      <label>Reason <span className="mcp-sub">(10–500 characters, recorded in the audit log)</span>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
      </label>
      {suspending && (
        <label>Type the slug <code>{tenant.slug}</code> to confirm
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </label>
      )}
      {err && <ErrorBox res={err} />}
      <div className="mcp-actions">
        <button className={`mcp-btn ${suspending ? 'mcp-btn-danger' : ''}`} type="submit" disabled={busy || !reasonOk || !confirmOk}>
          {busy ? 'Working…' : suspending ? 'Suspend tenant' : 'Re-enable tenant'}
        </button>
      </div>
    </form>
  )
}
