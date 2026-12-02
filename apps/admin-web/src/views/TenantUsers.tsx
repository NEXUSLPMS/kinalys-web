import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useApi, PROVISIONABLE_ROLES, type ApiResult, type Tenant, type TenantUser, type TenantUsersResponse, type ProvisionResponse, type InvitePendingResponse } from '../api'
import { fmtDate, titleCase } from '../format'
import { ErrorBox } from './ui'

type Fail = Extract<ApiResult<unknown>, { ok: false }>

const ROLE_LABEL: Record<string, string> = { super_admin: 'Super admin', hr_admin: 'HR admin' }
const roleLabel = (r: string) => ROLE_LABEL[r] ?? titleCase(r)

// Users of a tenant. "Add admin user" creates one super_admin / hr_admin;
// "Bulk upload" imports employees from the Kinalys template. Nobody at Kinalys
// sets a password: each user gets a "set your password" email (now or later).
export default function TenantUsers({ tenant, onChanged }: { tenant: Tenant; onChanged: () => void }) {
  const api = useApi()
  const [res, setRes] = useState<ApiResult<TenantUsersResponse> | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState('')

  const load = useCallback(async () => {
    setRes(await api<TenantUsersResponse>('GET', `/tenants/${tenant.id}/users`))
  }, [api, tenant.id])
  useEffect(() => { load() }, [load])

  const active = tenant.status === 'active'
  const count = res?.ok ? res.data.users.length : 0
  const atLimit = count >= tenant.max_users
  const pending = res?.ok ? res.data.users.filter((u) => u.has_login && !u.last_login_at && u.invited === false).length : 0
  const [inviting, setInviting] = useState(false)
  const [inviteProgress, setInviteProgress] = useState('')

  async function sendPending() {
    setInviting(true); setNotice(null)
    let sent = 0, failed = 0
    for (;;) {
      const r = await api<InvitePendingResponse>('POST', `/tenants/${tenant.id}/users/invite-pending`)
      if (!r.ok) { setNotice({ ok: false, text: `${r.message} (${r.error}). ${sent} invite(s) sent before the error.` }); break }
      sent += r.data.sent; failed += r.data.failed
      setInviteProgress(`${sent} sent`)
      // Stop when done, or when a round sends nothing (all remaining failed — don't loop on them).
      if (r.data.remaining === 0 || r.data.sent === 0) {
        setNotice(failed
          ? { ok: false, text: `${sent} invitation(s) sent; ${failed} could not be sent. Try again shortly.` }
          : { ok: true, text: `${sent} invitation(s) sent. Recorded in the audit log.` })
        break
      }
    }
    setInviting(false); setInviteProgress('')
    load()
  }

  return (
    <div className="mcp-panel">
      <div className="mcp-page-head">
        <h2>Users</h2>
        {!adding && (
          <div className="mcp-actions">
            <a className={`mcp-btn mcp-btn-ghost${!active ? ' mcp-disabled' : ''}`} href={active ? `#/tenants/${tenant.id}/import` : undefined}
              aria-disabled={!active}>Bulk upload</a>
            <button className="mcp-btn" onClick={() => { setAdding(true); setNotice(null) }} disabled={!active || atLimit || !res?.ok}>
              Add admin user
            </button>
          </div>
        )}
      </div>
      {!active && <p className="mcp-muted">This tenant is suspended — users cannot be added or invited until it is re-enabled.</p>}
      {active && atLimit && res?.ok && <p className="mcp-muted">At the user limit ({tenant.max_users}). Raise it under “Edit” to add more.</p>}
      {notice && <p className={notice.ok ? 'mcp-success' : 'mcp-note'} role="status">{notice.text}</p>}
      {res?.ok && active && pending > 0 && (
        <div className="mcp-note" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <span>{pending} user{pending === 1 ? ' has' : 's have'} a login but no invitation yet.</span>
          <button className="mcp-btn" onClick={sendPending} disabled={inviting}>
            {inviting ? `Sending… ${inviteProgress}` : `Send ${pending} pending invite${pending === 1 ? '' : 's'}`}
          </button>
        </div>
      )}

      {adding && (
        <AddAdminForm tenant={tenant}
          onCancel={() => setAdding(false)}
          onCreated={(r) => {
            setAdding(false)
            setNotice(r.invite.sent
              ? { ok: true, text: `${r.user.full_name} added. An email to set their password has been sent to ${r.user.email}.` }
              : { ok: false, text: `${r.user.full_name} added, but the invitation email could not be sent. Use “Resend invite”.` })
            load(); onChanged()
          }} />
      )}

      {!res && <p className="mcp-muted">Loading users…</p>}
      {res && !res.ok && <ErrorBox res={res} />}
      {res?.ok && res.data.users.length === 0 && !adding && (
        <p className="mcp-muted">No users yet. Add the client’s first super admin — they will set their own password and can then add everyone else.</p>
      )}
      {res?.ok && res.data.users.length > 10 && (
        <div className="mcp-form"><label>Find a user
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Name, email, department or manager" />
        </label></div>
      )}
      {res?.ok && res.data.users.length > 0 && (
        <table className="mcp-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Manager</th><th>Last active</th><th></th></tr></thead>
          <tbody>
            {res.data.users.filter((u) => matches(u, filter)).map((u) => (
              <UserRow key={u.id} tenantId={tenant.id} user={u} canInvite={active}
                onInvited={(ok, msg) => setNotice({ ok, text: msg })} />
            ))}
          </tbody>
        </table>
      )}
      {res?.ok && res.data.users.length >= 500 && <p className="mcp-sub">Showing the first 500 users.</p>}
    </div>
  )
}

function UserRow({ tenantId, user, canInvite, onInvited }: { tenantId: string; user: TenantUser; canInvite: boolean; onInvited: (ok: boolean, msg: string) => void }) {
  const api = useApi()
  const [busy, setBusy] = useState(false)
  // Resend only makes sense for someone who has never signed in.
  const showResend = user.has_login && !user.last_login_at

  async function resend() {
    setBusy(true)
    const r = await api<{ invite: { sent: boolean } }>('POST', `/tenants/${tenantId}/users/${user.id}/invite`)
    setBusy(false)
    if (r.ok && r.data.invite.sent) onInvited(true, `Invitation re-sent to ${user.email}.`)
    else if (r.ok) onInvited(false, `The invitation to ${user.email} could not be sent. Try again shortly.`)
    else onInvited(false, `${r.message} (${r.error})`)
  }

  return (
    <tr>
      <td>
        <a href={`#/tenants/${tenantId}/users/${user.id}`}>{user.full_name}</a>
        {(user.designation_name || user.department_name) && (
          <div className="mcp-sub">{[user.designation_name, user.department_name].filter(Boolean).join(' · ')}</div>
        )}
      </td>
      <td>{user.email}</td>
      <td>{roleLabel(user.role)}</td>
      <td>{titleCase(user.employment_status ?? '')}</td>
      <td>{user.manager_name ?? <span className="mcp-sub">—</span>}</td>
      <td>{user.last_login_at ? fmtDate(user.last_login_at) : user.has_login ? <span className="mcp-sub">Not yet signed in</span> : <span className="mcp-sub">No login</span>}</td>
      <td className="num">
        {showResend && (
          <button className="mcp-btn mcp-btn-ghost" onClick={resend} disabled={busy || !canInvite}>{busy ? 'Sending…' : 'Resend invite'}</button>
        )}
      </td>
    </tr>
  )
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function AddAdminForm({ tenant, onCancel, onCreated }: { tenant: Tenant; onCancel: () => void; onCreated: (r: ProvisionResponse) => void }) {
  const api = useApi()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<(typeof PROVISIONABLE_ROLES)[number]>('super_admin')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<Fail | null>(null)

  const e = email.trim().toLowerCase()
  const valid = fullName.trim().length >= 2 && EMAIL_RE.test(e)

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (!valid || busy) return
    setBusy(true); setErr(null)
    const r = await api<ProvisionResponse>('POST', `/tenants/${tenant.id}/users`, { full_name: fullName.trim(), email: e, role })
    setBusy(false)
    if (r.ok) onCreated(r.data); else setErr(r)
  }

  return (
    <form className="mcp-form" onSubmit={submit} style={{ margin: '8px 0 16px' }}>
      <label>Full name<input value={fullName} onChange={(ev) => setFullName(ev.target.value)} maxLength={255} autoFocus /></label>
      <label>Work email<input type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} maxLength={320} autoComplete="off" /></label>
      <label>Role<select value={role} onChange={(ev) => setRole(ev.target.value as any)}>
        {PROVISIONABLE_ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
      </select></label>
      <p className="mcp-sub">
        They will receive an email from Kinalys to set their own password. No one at Kinalys sees or sets it.
        Recorded in the audit log for {tenant.name}.
      </p>
      {err && <ErrorBox res={err} />}
      <div className="mcp-actions">
        <button className="mcp-btn" type="submit" disabled={busy || !valid}>{busy ? 'Creating…' : 'Create and send invite'}</button>
        <button className="mcp-btn mcp-btn-ghost" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  )
}

function matches(u: TenantUser, q: string): boolean {
  const s = q.trim().toLowerCase()
  if (!s) return true
  return [u.full_name, u.email, u.department_name, u.designation_name, u.manager_name].some((v) => (v ?? '').toLowerCase().includes(s))
}
