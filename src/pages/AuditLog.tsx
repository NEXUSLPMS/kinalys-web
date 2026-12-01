import { useCallback, useEffect, useState } from 'react'
import { apiClient } from '../api/client'

// MCP Cycle 2 (part C): the organisation's Audit Log. HR admins + super admins.
// Read-only. Server scopes everything to the caller's own tenant and never returns
// IP addresses, Kinalys console reads, or the identity of Kinalys staff
// (shown as "Kinalys support"). Labels + categories come from the server catalogue.
// Times are shown in IST. Export CSV uses the same filters (and is itself audited).

interface AuditEntry {
  id: string
  created_at: string
  actor_type: 'user' | 'platform_admin' | 'system'
  actor_id: string | null
  actor_name: string | null
  actor_email: string | null
  actor_role: string | null
  action: string
  label: string
  category: string
  entity_type: string
  entity_id: string | null
  before_state: Record<string, unknown> | null
  after_state: Record<string, unknown> | null
}
interface Cursor { before_ts: string; before_id: string }
interface Filters { category: string; who: string; from: string; to: string; entity_id: string }

const EMPTY: Filters = { category: '', who: '', from: '', to: '', entity_id: '' }
const LABEL_STYLE = { fontSize: '10px', fontWeight: 700, letterSpacing: '1px', color: 'var(--k-text-muted)', marginBottom: '6px' } as const
const INPUT_STYLE = { padding: '7px 10px', fontSize: '13px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)' } as const

const fmtWhen = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) + ' IST'

// A picked date is an IST calendar day: [00:00 IST, next 00:00 IST)
const istStart = (d: string) => `${d}T00:00:00+05:30`
const istNextDay = (d: string) => {
  const t = new Date(`${d}T00:00:00+05:30`)
  t.setUTCDate(t.getUTCDate() + 1)
  return t.toISOString()
}

function toParams(f: Filters): Record<string, string> {
  const p: Record<string, string> = {}
  if (f.category) p.category = f.category
  if (f.who.trim()) p.who = f.who.trim()
  if (f.from) p.from = istStart(f.from)
  if (f.to) p.to = istNextDay(f.to)
  if (f.entity_id) p.entity_id = f.entity_id
  return p
}

const show = (v: unknown) => (v === null || v === undefined ? '\u2014' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const prettyKey = (k: string) => k.replace(/_/g, ' ')

function ChangeTable({ before, after }: { before: Record<string, unknown> | null; after: Record<string, unknown> | null }) {
  const keys = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]))
  if (keys.length === 0) return <div style={{ color: 'var(--k-text-muted)', fontSize: '12px' }}>No field details were recorded for this event.</div>
  const hasBefore = !!before && Object.keys(before).length > 0
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
      <thead>
        <tr style={{ textAlign: 'left', color: 'var(--k-text-muted)' }}>
          <th style={{ padding: '6px 8px', fontWeight: 600 }}>Field</th>
          {hasBefore && <th style={{ padding: '6px 8px', fontWeight: 600 }}>Before</th>}
          <th style={{ padding: '6px 8px', fontWeight: 600 }}>{hasBefore ? 'After' : 'Value'}</th>
        </tr>
      </thead>
      <tbody>
        {keys.map(k => {
          const b = before?.[k]
          const a = after?.[k]
          const changed = hasBefore && JSON.stringify(b) !== JSON.stringify(a)
          return (
            <tr key={k} style={{ borderTop: '1px solid var(--k-border-default)', background: changed ? 'var(--k-warning-bg)' : undefined }}>
              <td style={{ padding: '6px 8px', color: 'var(--k-text-secondary)' }}>{prettyKey(k)}</td>
              {hasBefore && <td style={{ padding: '6px 8px', color: 'var(--k-text-primary)', wordBreak: 'break-word' }}>{show(b)}</td>}
              <td style={{ padding: '6px 8px', color: 'var(--k-text-primary)', wordBreak: 'break-word', fontWeight: changed ? 600 : 400 }}>{show(a)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export default function AuditLog() {
  const [categories, setCategories] = useState<string[]>([])
  const [draft, setDraft] = useState<Filters>(EMPTY)
  const [applied, setApplied] = useState<Filters>(EMPTY)
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [next, setNext] = useState<Cursor | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [historyOf, setHistoryOf] = useState<string | null>(null)

  useEffect(() => {
    apiClient.get('/audit-log/catalog')
      .then(r => setCategories((r.data?.categories ?? []).filter((c: string) => c !== 'Other')))
      .catch(() => { /* filters still work without the list */ })
  }, [])

  const load = useCallback(async (f: Filters, cursor: Cursor | null) => {
    const params: Record<string, string> = { ...toParams(f), limit: '50' }
    if (cursor) Object.assign(params, cursor)
    const r = await apiClient.get('/audit-log', { params })
    return r.data as { entries: AuditEntry[]; next: Cursor | null }
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setExpandedId(null)
    load(applied, null)
      .then(d => { if (!cancelled) { setEntries(d.entries); setNext(d.next) } })
      .catch((e: any) => {
        if (cancelled) return
        setError(e?.response?.status === 403 ? 'Only HR admins can view the audit log.' : 'Could not load the audit log. Please try again.')
        setEntries([]); setNext(null)
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [applied, load])

  async function loadMore() {
    if (!next) return
    setLoadingMore(true)
    try {
      const d = await load(applied, next)
      setEntries(prev => [...prev, ...d.entries])
      setNext(d.next)
    } catch {
      setError('Could not load more entries. Please try again.')
    } finally {
      setLoadingMore(false)
    }
  }

  async function exportCsv() {
    setExporting(true)
    try {
      const r = await apiClient.get('/audit-log/export.csv', { params: toParams(applied), responseType: 'blob' })
      const url = URL.createObjectURL(r.data)
      const a = document.createElement('a')
      a.href = url
      a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
      if (r.headers?.['x-audit-truncated'] === 'true') setError('The export was limited to the newest 10,000 events. Narrow the filters to export the rest.')
    } catch {
      setError('Could not export. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  const apply = () => { setHistoryOf(null); setApplied({ ...draft, entity_id: '' }) }
  const clearAll = () => { setDraft(EMPTY); setHistoryOf(null); setApplied(EMPTY) }
  const showHistory = (e: AuditEntry) => {
    if (!e.entity_id) return
    setHistoryOf(`${e.entity_type}`)
    setApplied({ ...EMPTY, entity_id: e.entity_id })
  }

  return (
    <div className="k-page">
      <div className="k-page-title">Audit Log</div>
      <div className="k-page-sub">Who changed what in your organisation, and when &middot; Read-only &middot; Times in IST</div>

      <div className="k-card" style={{ padding: '14px 18px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-end' }}>
        <div>
          <div style={LABEL_STYLE}>CATEGORY</div>
          <select value={draft.category} onChange={e => setDraft({ ...draft, category: e.target.value })} style={INPUT_STYLE} aria-label="Category">
            <option value="">All</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div style={{ flex: 1, minWidth: '180px' }}>
          <div style={LABEL_STYLE}>WHO</div>
          <input value={draft.who} onChange={e => setDraft({ ...draft, who: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') apply() }}
            placeholder="Name or email..." aria-label="Who" style={{ ...INPUT_STYLE, width: '100%', boxSizing: 'border-box' }} />
        </div>
        <div>
          <div style={LABEL_STYLE}>FROM</div>
          <input type="date" value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })} style={INPUT_STYLE} aria-label="From" />
        </div>
        <div>
          <div style={LABEL_STYLE}>TO</div>
          <input type="date" value={draft.to} onChange={e => setDraft({ ...draft, to: e.target.value })} style={INPUT_STYLE} aria-label="To" />
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={apply} className="k-btn k-btn-primary">Apply</button>
          <button type="button" onClick={clearAll} className="k-btn k-btn-ghost">Clear</button>
          <button type="button" onClick={exportCsv} disabled={exporting} className="k-btn k-btn-secondary">{exporting ? 'Exporting...' : 'Export CSV'}</button>
        </div>
      </div>

      {historyOf && (
        <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginBottom: '10px' }}>
          Showing the history of one {prettyKey(historyOf)}. <button type="button" onClick={clearAll} style={{ background: 'none', border: 'none', color: 'var(--k-brand-primary)', cursor: 'pointer', fontSize: '12px', padding: 0 }}>Back to all events</button>
        </div>
      )}

      {error && (
        <div style={{ background: 'var(--k-danger-bg)', border: '1px solid var(--k-danger-border)', borderRadius: 'var(--k-radius-md)', padding: '8px 12px', fontSize: '12px', color: 'var(--k-danger-text)', marginBottom: '10px' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ color: 'var(--k-text-muted)', fontSize: '14px', padding: '40px 0' }}>Loading audit log...</div>
      ) : entries.length === 0 && !error ? (
        <div className="k-card" style={{ padding: '32px', textAlign: 'center', color: 'var(--k-text-muted)', fontSize: '13px' }}>
          No events match these filters.
        </div>
      ) : (
        <>
          {entries.map(e => {
            const open = expandedId === e.id
            const staff = e.actor_type === 'platform_admin'
            return (
              <div key={e.id} className="k-card" style={{ padding: 0, marginBottom: '8px', overflow: 'hidden' }}>
                <div role="button" tabIndex={0} aria-expanded={open}
                  onClick={() => setExpandedId(open ? null : e.id)}
                  onKeyDown={k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); setExpandedId(open ? null : e.id) } }}
                  style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', cursor: 'pointer' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', minWidth: 0 }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{e.label}</span>
                    <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.5px', padding: '2px 8px', borderRadius: 'var(--k-radius-sm)', background: 'var(--k-brand-faint)', color: 'var(--k-brand-dark)' }}>{e.category}</span>
                    <span style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                      by {e.actor_name || 'Unknown user'}
                      {staff && <span style={{ marginLeft: '6px', fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: 'var(--k-radius-sm)', background: 'var(--k-ai-bg)', color: 'var(--k-ai-text)' }}>KINALYS</span>}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexShrink: 0 }}>
                    <span style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>{fmtWhen(e.created_at)}</span>
                    <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{open ? '\u2212' : '+'}</span>
                  </div>
                </div>
                {open && (
                  <div style={{ padding: '4px 18px 16px', borderTop: '1px solid var(--k-border-default)' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', fontSize: '12px', color: 'var(--k-text-secondary)', margin: '10px 0' }}>
                      <span><strong>Who:</strong> {e.actor_name || 'Unknown user'}{e.actor_email ? ` (${e.actor_email})` : ''}{e.actor_role ? ` \u00b7 ${prettyKey(e.actor_role)}` : ''}</span>
                      <span><strong>Item:</strong> {prettyKey(e.entity_type)}</span>
                      <span style={{ color: 'var(--k-text-muted)' }}><strong>Event:</strong> {e.action}</span>
                    </div>
                    <ChangeTable before={e.before_state} after={e.after_state} />
                    {e.entity_id && !historyOf && (
                      <button type="button" onClick={() => showHistory(e)} className="k-btn k-btn-secondary" style={{ marginTop: '12px' }}>History of this item</button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          {next && (
            <div style={{ textAlign: 'center', margin: '16px 0' }}>
              <button type="button" onClick={loadMore} disabled={loadingMore} className="k-btn k-btn-secondary">{loadingMore ? 'Loading...' : 'Load more'}</button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
