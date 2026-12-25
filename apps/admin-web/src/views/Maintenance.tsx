import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useApi, type ApiResult, type MaintenanceKind, type MaintenanceListResponse, type MaintenanceWindow, type TenantListResponse } from '../api'
import { fmtDate } from '../format'
import { ErrorBox } from './ui'

// W53 — planned maintenance (PRD §16.5). Staff schedule a window here; every user of the
// affected tenants sees a banner from 72 hours before it, in their organisation's
// timezone. Scheduling less than 72 hours ahead is "short notice" and counts as downtime.
// Times here are entered and shown in IST. Every change is audited.

const KIND_LABEL: Record<MaintenanceKind, string> = {
  database: 'Database maintenance',
  server: 'Server maintenance',
  release: 'Platform update',
}
const STATE_LABEL: Record<MaintenanceWindow['state'], string> = {
  scheduled: 'Scheduled', in_progress: 'In progress', ended: 'Ended', cancelled: 'Cancelled',
}
const IST_MS = 330 * 60_000

/** An instant as a datetime-local value in IST ("2026-12-27T03:30"). */
export function toIstInput(iso: string): string {
  return new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 16)
}
/** A datetime-local value read as IST, as an ISO instant. */
export function fromIstInput(v: string): string {
  return new Date(`${v}:00+05:30`).toISOString()
}

/** Next Sunday 03:30 IST: the RDS weekly window. */
function nextRdsWindow(): { start: string; end: string } {
  const ist = new Date(Date.now() + IST_MS)
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 3, 30))
  let add = (7 - d.getUTCDay()) % 7
  if (add === 0 && ist.getTime() >= d.getTime()) add = 7
  d.setUTCDate(d.getUTCDate() + add)
  const s = d.toISOString().slice(0, 16)
  const e = new Date(d.getTime() + 30 * 60_000).toISOString().slice(0, 16)
  return { start: s, end: e }
}

function hoursUntil(v: string): number {
  return (new Date(fromIstInput(v)).getTime() - Date.now()) / 3_600_000
}

export default function Maintenance() {
  const api = useApi()
  const [res, setRes] = useState<ApiResult<MaintenanceListResponse> | null>(null)
  const [tenants, setTenants] = useState<TenantListResponse['tenants']>([])
  const [action, setAction] = useState<ApiResult<unknown> | null>(null)
  const [busy, setBusy] = useState(false)
  const rds = nextRdsWindow()
  const [start, setStart] = useState(rds.start)
  const [end, setEnd] = useState(rds.end)
  const [kind, setKind] = useState<MaintenanceKind>('database')
  const [all, setAll] = useState(true)
  const [picked, setPicked] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [editing, setEditing] = useState<{ id: string; start: string; end: string; running: boolean } | null>(null)

  const load = useCallback(() => {
    api<MaintenanceListResponse>('GET', '/maintenance').then(setRes)
  }, [api])
  useEffect(() => {
    load()
    api<TenantListResponse>('GET', '/tenants').then((r) => { if (r.ok) setTenants(r.data.tenants) })
  }, [api, load])

  const lead = start ? hoursUntil(start) : 0
  const canSchedule = !busy && start && end && (all || picked.length > 0)

  const schedule = async (ev: FormEvent) => {
    ev.preventDefault()
    setBusy(true)
    const r = await api('POST', '/maintenance', {
      starts_at: fromIstInput(start), ends_at: fromIstInput(end), kind,
      tenant_ids: all ? null : picked, note: note.trim() || null,
    })
    setAction(r); setBusy(false)
    if (r.ok) { setNote(''); load() }
  }

  const saveEdit = async () => {
    if (!editing) return
    setBusy(true)
    const body = editing.running ? { ends_at: fromIstInput(editing.end) } : { starts_at: fromIstInput(editing.start), ends_at: fromIstInput(editing.end) }
    const r = await api('PATCH', `/maintenance/${editing.id}`, body)
    setAction(r); setBusy(false)
    if (r.ok) { setEditing(null); load() }
  }
  const endNow = async (w: MaintenanceWindow) => {
    setBusy(true)
    const r = await api('PATCH', `/maintenance/${w.id}`, { ends_at: new Date().toISOString() })
    setAction(r); setBusy(false)
    if (r.ok) load()
  }
  const cancel = async (w: MaintenanceWindow) => {
    if (!window.confirm(`Cancel ${KIND_LABEL[w.kind].toLowerCase()} on ${fmtDate(w.starts_at)}? Customers stop seeing the banner.`)) return
    setBusy(true)
    const r = await api('POST', `/maintenance/${w.id}/cancel`)
    setAction(r); setBusy(false)
    if (r.ok) load()
  }

  return (
    <section className="mcp-page">
      <div className="mcp-page-head"><h1>Planned maintenance</h1></div>

      <div className="mcp-panel">
        <p><strong>Before any downtime:</strong> schedule the work in AWS for the window, then add it here the same day.
          Customers see a banner from 72 hours before the start, in their organisation&rsquo;s timezone.</p>
        <p className="mcp-muted">RDS weekly window: Sunday 03:30&ndash;04:00 IST. Check the RDS console for pending maintenance each week;
          add a window here only when something is actually scheduled. For server downtime, switch on the Nginx maintenance page
          (<code>sudo kinalys-maintenance on</code>) at the start and off at the end.</p>
      </div>

      <form className="mcp-panel mcp-form" onSubmit={schedule}>
        <h3>Schedule a window (times in IST)</h3>
        <label>Starts<input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
        <label>Ends<input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required /></label>
        <label>Type
          <select value={kind} onChange={(e) => setKind(e.target.value as MaintenanceKind)}>
            {(Object.keys(KIND_LABEL) as MaintenanceKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </label>
        <label className="mcp-radio"><input type="radio" checked={all} onChange={() => setAll(true)} /> Every tenant</label>
        <label className="mcp-radio"><input type="radio" checked={!all} onChange={() => setAll(false)} /> Only these tenants</label>
        {!all && (
          <div>
            {tenants.map((t) => (
              <label key={t.id} className="mcp-radio">
                <input type="checkbox" checked={picked.includes(t.id)}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, t.id] : picked.filter((x) => x !== t.id))} /> {t.name}
              </label>
            ))}
          </div>
        )}
        <label>Staff note (optional; never shown to customers)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. RDS engine patch 18.5" />
        </label>
        {start && lead > 0 && lead < 72 && (
          <p className="mcp-error">Short notice: this starts in under 72 hours, so customers are told it is unplanned and it counts as downtime.</p>
        )}
        <div><button className="mcp-btn" type="submit" disabled={!canSchedule}>Schedule</button></div>
      </form>

      {action && !action.ok && <ErrorBox res={action} />}

      {!res && <p className="mcp-muted">Loading&hellip;</p>}
      {res && !res.ok && <ErrorBox res={res} />}
      {res && res.ok && res.data.windows.length === 0 && <p className="mcp-muted">No maintenance scheduled or in the last 30 days.</p>}
      {res && res.ok && res.data.windows.length > 0 && (
        <table className="mcp-table">
          <thead><tr><th>When (IST)</th><th>Type</th><th>Tenants</th><th>State</th><th>Note</th><th /></tr></thead>
          <tbody>
            {res.data.windows.map((w) => {
              const isEditing = editing?.id === w.id
              return (
                <tr key={w.id}>
                  <td>
                    {isEditing ? (
                      <div className="mcp-form">
                        {!editing!.running && <input type="datetime-local" value={editing!.start} onChange={(e) => setEditing({ ...editing!, start: e.target.value })} />}
                        <input type="datetime-local" value={editing!.end} onChange={(e) => setEditing({ ...editing!, end: e.target.value })} />
                      </div>
                    ) : (<>{fmtDate(w.starts_at)}<div className="mcp-sub">to {fmtDate(w.ends_at)}</div></>)}
                  </td>
                  <td>{KIND_LABEL[w.kind]}{w.short_notice && <div className="mcp-sub">Short notice</div>}</td>
                  <td>{w.tenant_ids ? (w.tenants ?? []).map((t) => t.name).join(', ') : 'Every tenant'}</td>
                  <td>{STATE_LABEL[w.state]}</td>
                  <td className="mcp-sub">{w.note ?? ''}{w.created_by_email ? <div>by {w.created_by_email}</div> : null}</td>
                  <td>
                    {isEditing ? (<>
                      <button className="mcp-btn" disabled={busy} onClick={saveEdit}>Save</button>{' '}
                      <button className="mcp-btn mcp-btn-ghost" onClick={() => setEditing(null)}>Back</button>
                    </>) : w.state === 'scheduled' ? (<>
                      <button className="mcp-btn mcp-btn-ghost" onClick={() => setEditing({ id: w.id, start: toIstInput(w.starts_at), end: toIstInput(w.ends_at), running: false })}>Change</button>{' '}
                      <button className="mcp-btn mcp-btn-ghost" disabled={busy} onClick={() => cancel(w)}>Cancel</button>
                    </>) : w.state === 'in_progress' ? (<>
                      <button className="mcp-btn mcp-btn-ghost" onClick={() => setEditing({ id: w.id, start: toIstInput(w.starts_at), end: toIstInput(w.ends_at), running: true })}>Extend</button>{' '}
                      <button className="mcp-btn mcp-btn-ghost" disabled={busy} onClick={() => endNow(w)}>End now</button>
                    </>) : null}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
