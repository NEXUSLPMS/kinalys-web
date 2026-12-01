import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useApi, useDownload, type ApiResult, type AuditCatalog, type AuditEntry, type AuditPage, type TenantListResponse } from '../api'
import { navigate } from '../router'
import { ErrorBox } from './ui'

// Audit log viewer (Cycle 2). Read-only. Filters live in the address
// (#/audit?tenant_id=…&category=…) so a tenant's "Activity" link and a
// browser refresh land on the same view. Reading the log is itself audited.

type Filters = {
  tenant_id?: string; category?: string; action?: string; who?: string; actor_type?: string
  entity_id?: string; from?: string; to?: string; include_reads?: string
}
const KEYS: (keyof Filters)[] = ['tenant_id', 'category', 'action', 'who', 'actor_type', 'entity_id', 'from', 'to', 'include_reads']

/** YYYY-MM-DD (IST calendar day) → ISO instant at 00:00 IST; `endOfDay` = next day 00:00 IST. */
function istDay(d: string, endOfDay = false) {
  const t = new Date(`${d}T00:00:00+05:30`)
  if (endOfDay) t.setUTCDate(t.getUTCDate() + 1)
  return t.toISOString()
}

function toQuery(f: Filters, extra: Record<string, string> = {}) {
  const p = new URLSearchParams()
  for (const k of KEYS) {
    const v = f[k]
    if (!v) continue
    if (k === 'from') p.set('from', istDay(v))
    else if (k === 'to') p.set('to', istDay(v, true))
    else p.set(k, v)
  }
  for (const [k, v] of Object.entries(extra)) p.set(k, v)
  return p.toString()
}

const fmtIst = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export default function AuditLog({ query }: { query: Record<string, string> }) {
  const api = useApi()
  const download = useDownload()
  const filters: Filters = useMemo(() => Object.fromEntries(KEYS.filter((k) => query[k]).map((k) => [k, query[k]])), [query])
  const [draft, setDraft] = useState<Filters>(filters)
  const [catalog, setCatalog] = useState<AuditCatalog | null>(null)
  const [tenants, setTenants] = useState<{ id: string; name: string }[]>([])
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [next, setNext] = useState<AuditPage['next']>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'more'>('loading')
  const [err, setErr] = useState<Extract<ApiResult<unknown>, { ok: false }> | null>(null)
  const [open, setOpen] = useState<AuditEntry | null>(null)
  const [exporting, setExporting] = useState(false)

  useEffect(() => { setDraft(filters) }, [filters])
  useEffect(() => {
    api<AuditCatalog>('GET', '/audit/catalog').then((r) => r.ok && setCatalog(r.data))
    api<TenantListResponse>('GET', '/tenants').then((r) => r.ok && setTenants(r.data.tenants.map((t) => ({ id: t.id, name: t.name }))))
  }, [api])

  const load = useCallback(async (cursor?: AuditPage['next']) => {
    setErr(null); setState(cursor ? 'more' : 'loading')
    const qs = toQuery(filters, { limit: '50', ...(cursor ? { before_ts: cursor.before_ts, before_id: cursor.before_id } : {}) })
    const r = await api<AuditPage>('GET', `/audit?${qs}`)
    if (r.ok) {
      setEntries((prev) => (cursor ? [...prev, ...r.data.entries] : r.data.entries))
      setNext(r.data.next)
    } else setErr(r)
    setState('ready')
  }, [api, filters])
  useEffect(() => { setOpen(null); load() }, [load])

  function apply(ev?: FormEvent) {
    ev?.preventDefault()
    const p = new URLSearchParams()
    for (const k of KEYS) if (draft[k]) p.set(k, String(draft[k]))
    navigate(`/audit${p.toString() ? `?${p}` : ''}`)
  }
  const set = (k: keyof Filters, v: string) => setDraft((d) => ({ ...d, [k]: v || undefined, ...(k === 'category' ? { action: undefined } : {}) }))

  async function exportCsv() {
    setExporting(true)
    const r = await download(`/audit/export.csv?${toQuery(filters)}`, `kinalys-audit-${new Date().toISOString().slice(0, 10)}.csv`)
    setExporting(false)
    if (!r.ok) setErr(r)
  }

  const actionOptions = (catalog?.actions ?? []).filter((a) => !draft.category || a.category === draft.category)
  const tenantName = tenants.find((t) => t.id === filters.tenant_id)?.name

  return (
    <section className="mcp-page">
      <div className="mcp-page-head">
        <h1>Audit log{tenantName ? ` — ${tenantName}` : ''}</h1>
        <button className="mcp-btn mcp-btn-ghost" onClick={exportCsv} disabled={exporting || state === 'loading'}>{exporting ? 'Exporting…' : 'Export CSV'}</button>
      </div>
      <p className="mcp-muted" style={{ marginTop: 0 }}>Every change across all tenants, newest first. Viewing and exporting are recorded too. Times in IST.</p>

      <form className="mcp-panel mcp-filters" onSubmit={apply}>
        <label>Tenant
          <select value={draft.tenant_id ?? ''} onChange={(e) => set('tenant_id', e.target.value)}>
            <option value="">All tenants</option>
            {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>Category
          <select value={draft.category ?? ''} onChange={(e) => set('category', e.target.value)}>
            <option value="">All (except console reads)</option>
            {(catalog?.categories ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>Action
          <select value={draft.action ?? ''} onChange={(e) => set('action', e.target.value)}>
            <option value="">Any</option>
            {actionOptions.map((a) => <option key={a.action} value={a.action}>{a.label}</option>)}
          </select>
        </label>
        <label>Who
          <input value={draft.who ?? ''} onChange={(e) => set('who', e.target.value)} placeholder="Name or email" maxLength={120} />
        </label>
        <label>Actor
          <select value={draft.actor_type ?? ''} onChange={(e) => set('actor_type', e.target.value)}>
            <option value="">Anyone</option><option value="user">Customer users</option><option value="platform_admin">Kinalys staff</option><option value="system">System</option>
          </select>
        </label>
        <label>From<input type="date" value={draft.from ?? ''} onChange={(e) => set('from', e.target.value)} /></label>
        <label>To<input type="date" value={draft.to ?? ''} onChange={(e) => set('to', e.target.value)} /></label>
        <label className="mcp-check"><input type="checkbox" checked={draft.include_reads === 'true'} onChange={(e) => set('include_reads', e.target.checked ? 'true' : '')} /> Include console reads</label>
        <div className="mcp-actions">
          <button className="mcp-btn" type="submit">Apply</button>
          {Object.keys(filters).length > 0 && <button className="mcp-btn mcp-btn-ghost" type="button" onClick={() => navigate('/audit')}>Clear</button>}
        </div>
        {filters.entity_id && <p className="mcp-sub" style={{ width: '100%', margin: 0 }}>Showing the history of one item ({filters.entity_id.slice(0, 8)}…).</p>}
      </form>

      {err && <ErrorBox res={err} />}
      {state === 'loading' && <p className="mcp-muted">Loading…</p>}
      {state !== 'loading' && !err && entries.length === 0 && <p className="mcp-muted">No entries match these filters.</p>}

      {entries.length > 0 && (
        <div className="mcp-panel" style={{ padding: 0 }}>
          <table className="mcp-table mcp-table-click">
            <thead><tr><th>When (IST)</th><th>Tenant</th><th>Who</th><th>What</th><th>On</th><th>From</th></tr></thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} onClick={() => setOpen(e)} className={open?.id === e.id ? 'mcp-row-open' : ''} tabIndex={0}
                  onKeyDown={(k) => { if (k.key === 'Enter') setOpen(e) }}>
                  <td className="mcp-nowrap">{fmtIst(e.created_at)}</td>
                  <td>{e.tenant_name ?? <span className="mcp-sub">Platform</span>}</td>
                  <td><Who e={e} /></td>
                  <td>{e.label}<div className="mcp-sub">{e.category}</div></td>
                  <td className="mcp-sub">{e.entity_type ?? '—'}{e.entity_id ? ` · ${e.entity_id.slice(0, 8)}` : ''}</td>
                  <td className="mcp-sub mcp-nowrap">{e.ip_address ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {next && (
        <div className="mcp-actions" style={{ justifyContent: 'center', marginTop: 12 }}>
          <button className="mcp-btn mcp-btn-ghost" onClick={() => load(next)} disabled={state === 'more'}>{state === 'more' ? 'Loading…' : 'Load more'}</button>
        </div>
      )}

      {open && <Detail e={open} onClose={() => setOpen(null)} onHistory={(id) => navigate(`/audit?entity_id=${id}&include_reads=true`)} />}
    </section>
  )
}

function Who({ e }: { e: AuditEntry }) {
  if (e.actor_type === 'system') return <span className="mcp-sub">System</span>
  if (e.actor_type === 'platform_admin') return <span><span className="mcp-badge">Kinalys staff</span> {e.actor_name ?? e.actor_email ?? '—'}</span>
  return <span>{e.actor_name ?? '—'}{e.actor_role && <div className="mcp-sub">{e.actor_role.replace(/_/g, ' ')}</div>}</span>
}

function fmtVal(v: unknown) {
  if (v === undefined) return <span className="mcp-sub">—</span>
  if (v === null) return <span className="mcp-sub">empty</span>
  if (typeof v === 'object') return <code>{JSON.stringify(v)}</code>
  return String(v)
}

function Detail({ e, onClose, onHistory }: { e: AuditEntry; onClose: () => void; onHistory: (id: string) => void }) {
  const before = e.before_state ?? {}
  const after = e.after_state ?? {}
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
  const [raw, setRaw] = useState(false)
  return (
    <aside className="mcp-drawer" role="dialog" aria-label="Audit entry">
      <div className="mcp-page-head">
        <h2 style={{ margin: 0 }}>{e.label}</h2>
        <button className="mcp-btn mcp-btn-ghost" onClick={onClose} aria-label="Close">Close</button>
      </div>
      <dl className="mcp-dl">
        <dt>When</dt><dd>{fmtIst(e.created_at)} IST</dd>
        <dt>Tenant</dt><dd>{e.tenant_name ?? 'Platform'}</dd>
        <dt>Who</dt><dd><Who e={e} />{e.actor_email && <div className="mcp-sub">{e.actor_email}</div>}</dd>
        <dt>Action</dt><dd><code>{e.action}</code></dd>
        <dt>On</dt><dd>{e.entity_type ?? '—'}{e.entity_id && <div className="mcp-sub"><code>{e.entity_id}</code></div>}</dd>
        <dt>From</dt><dd>{e.ip_address ?? '—'}</dd>
      </dl>
      <h3>Details</h3>
      {keys.length === 0 ? <p className="mcp-muted">No details recorded for this event.</p> : (
        <table className="mcp-table mcp-diff">
          <colgroup><col className="mcp-diff-field" /><col /><col /></colgroup>
          <thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
          <tbody>
            {keys.map((k) => {
              const changed = JSON.stringify((before as any)[k]) !== JSON.stringify((after as any)[k])
              return (
                <tr key={k} className={changed && k in before ? 'mcp-row-changed' : ''}>
                  <td><code>{k}</code></td><td>{fmtVal((before as any)[k])}</td><td>{fmtVal((after as any)[k])}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <div className="mcp-actions" style={{ marginTop: 12 }}>
        {e.entity_id && <button className="mcp-btn mcp-btn-ghost" onClick={() => onHistory(e.entity_id!)}>History of this item</button>}
        <button className="mcp-btn mcp-btn-ghost" onClick={() => setRaw((x) => !x)}>{raw ? 'Hide' : 'Show'} raw</button>
      </div>
      {raw && <pre className="mcp-raw">{JSON.stringify({ before_state: e.before_state, after_state: e.after_state }, null, 2)}</pre>}
    </aside>
  )
}
