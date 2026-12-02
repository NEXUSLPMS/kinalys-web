import { useEffect, useState, type FormEvent } from 'react'
import { useApi, type ApiErrorListResponse, type ApiErrorRow, type ApiResult } from '../api'
import { navigate } from '../router'
import { ErrorBox } from './ui'

// Error reference lookup (MCP Cycle 3, step 1). A customer quotes the ref shown
// in their error message ("ref: K7F2-9QXA"); staff paste it here. Also lists a
// tenant's recent errors (#/errors?tenant_id=…). Read-only; every lookup is audited.

const fmtIst = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Audit trail for the same user, 15 minutes either side of the failure. */
function activityLink(e: ApiErrorRow): string | null {
  if (!e.tenant_id) return null
  const t = new Date(e.created_at).getTime()
  const q = new URLSearchParams({
    tenant_id: e.tenant_id,
    ...(e.user_id ? { actor_id: e.user_id } : {}),
    from: new Date(t - 15 * 60_000).toISOString(),
    to: new Date(t + 15 * 60_000).toISOString(),
  })
  return `#/audit?${q.toString()}`
}

function Detail({ e }: { e: ApiErrorRow }) {
  const link = activityLink(e)
  return (
    <div className="mcp-panel">
      <dl className="mcp-dl">
        <dt>Reference</dt><dd><strong>{e.ref}</strong></dd>
        <dt>When (IST)</dt><dd>{fmtIst(e.created_at)}</dd>
        <dt>Tenant</dt><dd>{e.tenant_id ? <a href={`#/tenants/${e.tenant_id}`}>{e.tenant_name ?? e.tenant_id}</a> : 'Not signed in / unknown'}</dd>
        <dt>User</dt><dd>{e.user_email ? `${e.user_email}${e.user_role ? ` (${e.user_role})` : ''}` : e.user_id ?? '—'}</dd>
        {e.view_as_user_id && <><dt>Viewing as</dt><dd>{e.view_as_email ?? e.view_as_user_id} (read-only view-as)</dd></>}
        <dt>Request</dt><dd><code>{e.method} {e.route}</code></dd>
        <dt>Result</dt><dd>{e.status} · <code>{e.error_code}</code></dd>
        <dt>Detail</dt><dd>{e.detail ? <code>{e.detail}</code> : <span className="mcp-muted">None recorded</span>}</dd>
      </dl>
      {link && <p><a href={link}>What else did this user do around then? →</a></p>}
    </div>
  )
}

export default function ErrorLookup({ query }: { query: Record<string, string> }) {
  const api = useApi()
  const [input, setInput] = useState(query.ref ?? '')
  const [one, setOne] = useState<ApiResult<ApiErrorRow> | null>(null)
  const [list, setList] = useState<ApiResult<ApiErrorListResponse> | null>(null)

  useEffect(() => {
    let cancelled = false
    setOne(null); setList(null)
    if (query.ref) {
      setInput(query.ref)
      api<ApiErrorRow>('GET', `/errors/${encodeURIComponent(query.ref)}`).then((r) => { if (!cancelled) setOne(r) })
    } else if (query.tenant_id) {
      api<ApiErrorListResponse>('GET', `/errors?tenant_id=${encodeURIComponent(query.tenant_id)}&limit=50`).then((r) => { if (!cancelled) setList(r) })
    }
    return () => { cancelled = true }
  }, [api, query.ref, query.tenant_id])

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    const v = input.trim()
    if (v) navigate(`/errors?ref=${encodeURIComponent(v)}`)
  }

  return (
    <section className="mcp-page">
      <div className="mcp-page-head"><h1>Error lookup</h1></div>
      <form className="mcp-form" onSubmit={submit}>
        <label>
          Reference from the customer's error message
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. K7F2-9QXA" autoFocus maxLength={12} />
        </label>
        <div><button className="mcp-btn" type="submit" disabled={!input.trim()}>Look up</button></div>
      </form>
      <p className="mcp-muted">References are kept for 90 days. Every lookup is recorded in the audit log.</p>

      {query.ref && !one && <p className="mcp-muted">Looking up {query.ref}…</p>}
      {one && !one.ok && <ErrorBox res={one} />}
      {one && one.ok && <Detail e={one.data} />}

      {query.tenant_id && (
        <>
          <h2>Recent errors for this tenant</h2>
          {!list && <p className="mcp-muted">Loading…</p>}
          {list && !list.ok && <ErrorBox res={list} />}
          {list && list.ok && list.data.errors.length === 0 && <p className="mcp-muted">No recorded errors in the last 90 days.</p>}
          {list && list.ok && list.data.errors.length > 0 && (
            <table className="mcp-table">
              <thead><tr><th>When (IST)</th><th>Ref</th><th>User</th><th>Request</th><th>Result</th></tr></thead>
              <tbody>
                {list.data.errors.map((e) => (
                  <tr key={e.ref} className="mcp-row-link" onClick={() => navigate(`/errors?ref=${e.ref}`)}>
                    <td>{fmtIst(e.created_at)}</td>
                    <td><a href={`#/errors?ref=${e.ref}`} onClick={(ev) => ev.stopPropagation()}>{e.ref}</a></td>
                    <td>{e.user_email ?? '—'}</td>
                    <td><code>{e.method} {e.route}</code></td>
                    <td>{e.status} · {e.error_code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  )
}
