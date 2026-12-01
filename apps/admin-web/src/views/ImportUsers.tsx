import { useEffect, useRef, useState } from 'react'
import {
  useApi, useDownload, type ApiResult, type ImportCommitResponse, type ImportPreview, type ImportRow,
  type ImportRowResult, type TenantDetailResponse,
} from '../api'
import { titleCase } from '../format'
import { ErrorBox } from './ui'

type Fail = Extract<ApiResult<unknown>, { ok: false }>
const MAX_BYTES = 2 * 1024 * 1024

// Bulk user upload (Cycle 1, A2): choose file → preview (nothing written) →
// confirm with an invite choice → rows sent in small batches with progress →
// per-row report. Re-uploading the same file is safe: existing emails are skipped.
export default function ImportUsers({ id }: { id: string }) {
  const api = useApi()
  const download = useDownload()
  const [tenant, setTenant] = useState<ApiResult<TenantDetailResponse> | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<Fail | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [sendInvites, setSendInvites] = useState(false) // default: Create only
  const [run, setRun] = useState<{ done: number; total: number; results: ImportRowResult[]; stopped: string | null; finished: boolean } | null>(null)
  const cancelled = useRef(false)

  useEffect(() => { api<TenantDetailResponse>('GET', `/tenants/${id}`).then(setTenant) }, [api, id])
  useEffect(() => () => { cancelled.current = true }, [])

  const tenantName = tenant?.ok ? tenant.data.tenant.name : '…'

  async function check() {
    if (!file) return
    setErr(null); setPreview(null)
    if (file.size > MAX_BYTES) { setErr({ ok: false, status: 400, error: 'file_too_large', message: 'The file is larger than 2 MB.' }); return }
    setBusy(true)
    const b64 = await toBase64(file)
    const r = await api<ImportPreview>('POST', `/tenants/${id}/import/validate`, { filename: file.name, file_base64: b64 })
    setBusy(false)
    if (r.ok) setPreview(r.data); else setErr(r)
  }

  async function start() {
    if (!preview?.can_import) return
    const rows: ImportRow[] = preview.rows.filter((r) => r.status === 'ready')
      .map(({ status, errors, ...r }) => r)
    const size = preview.batch_size || 10
    cancelled.current = false
    let state = { done: 0, total: rows.length, results: [] as ImportRowResult[], stopped: null as string | null, finished: false }
    setRun(state)
    for (let i = 0; i < rows.length; i += size) {
      if (cancelled.current) break
      const batch = rows.slice(i, i + size)
      const r = await api<ImportCommitResponse>('POST', `/tenants/${id}/import/commit`, { rows: batch, send_invites: sendInvites })
      if (!r.ok) {
        const rest = rows.slice(i).map((x) => ({ row_number: x.row_number, email: x.email, outcome: 'not_processed' as const }))
        state = { ...state, results: [...state.results, ...rest], stopped: `${r.message} (${r.error})`, finished: true }
        setRun(state)
        return
      }
      state = { ...state, done: state.done + batch.length, results: [...state.results, ...r.data.results] }
      if (r.data.stopped) {
        const rest = rows.slice(i + size).map((x) => ({ row_number: x.row_number, email: x.email, outcome: 'not_processed' as const }))
        state = { ...state, results: [...state.results, ...rest], stopped: `${r.data.stopped.message} (${r.data.stopped.error})`, finished: true }
        setRun(state)
        return
      }
      setRun(state)
    }
    setRun({ ...state, finished: true })
  }

  const back = <p><a href={`#/tenants/${id}`}>← {tenantName}</a></p>

  // ── Running / finished ──────────────────────────────────────
  if (run) {
    const count = (o: string) => run.results.filter((r) => r.outcome === o).length
    const pct = run.total ? Math.round((run.done / run.total) * 100) : 100
    return (
      <section className="mcp-page">
        {back}
        <h1>Bulk upload — {tenantName}</h1>
        <div className="mcp-panel">
          <h2>{run.finished ? 'Finished' : `Creating users… ${run.done} of ${run.total}`}</h2>
          <div className="mcp-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${pct}%` }} /></div>
          {!run.finished && <p className="mcp-sub">Keep this page open until it finishes. If it is interrupted, upload the same file again — users already created are skipped.</p>}
          {run.stopped && <p className="mcp-note" role="alert">Stopped: {run.stopped}</p>}
          {run.finished && preview && preview.summary.errors > 0 && (
            <p className="mcp-note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span>{preview.summary.errors} row(s) with errors were skipped. Fix them and upload just that file.</span>
              <button className="mcp-btn mcp-btn-ghost" type="button" onClick={() => downloadErrorRows(preview)}>Download rows with errors</button>
            </p>
          )}
          <dl className="mcp-dl" style={{ marginTop: 12 }}>
            <dt>Created</dt><dd>{count('created')}{sendInvites ? ` (invites sent: ${run.results.filter((r) => r.invite?.sent).length})` : ' (no invites sent)'}</dd>
            <dt>Already existed</dt><dd>{count('skipped_exists')}</dd>
            <dt>Failed</dt><dd>{count('failed')}</dd>
            {count('not_processed') > 0 && <><dt>Not processed</dt><dd>{count('not_processed')}</dd></>}
          </dl>
          {run.finished && (
            <div className="mcp-actions" style={{ marginTop: 12 }}>
              <a className="mcp-btn" href={`#/tenants/${id}`}>Back to {tenantName}</a>
            </div>
          )}
        </div>
        <ResultTable results={run.results} />
      </section>
    )
  }

  // ── Choose + preview ────────────────────────────────────────
  return (
    <section className="mcp-page">
      {back}
      <h1>Bulk upload — {tenantName}</h1>
      <div className="mcp-panel mcp-form">
        <p className="mcp-muted" style={{ margin: 0 }}>
          Upload the Kinalys import template (.xlsx or .csv, up to 1,000 rows). Nothing is created until you confirm the preview.
          Departments and designations that don’t exist yet are created; existing ones are reused.
        </p>
        <div className="mcp-actions">
          <button className="mcp-btn mcp-btn-ghost" type="button" onClick={async () => {
            const r = await download('/import/template', 'Kinalys_User_Import_Template.xlsx'); if (!r.ok) setErr(r)
          }}>Download template</button>
        </div>
        <label>File
          <input type="file" accept=".xlsx,.csv" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setErr(null) }} />
        </label>
        {err && <ErrorBox res={err} />}
        <div className="mcp-actions">
          <button className="mcp-btn" type="button" onClick={check} disabled={!file || busy}>{busy ? 'Checking…' : 'Check file'}</button>
        </div>
      </div>

      {preview && (
        <>
          <div className="mcp-grid">
            <div className="mcp-panel">
              <h2>{preview.filename}</h2>
              <dl className="mcp-dl">
                <dt>Rows</dt><dd>{preview.summary.total}</dd>
                <dt>Will be created</dt><dd><strong>{preview.summary.ready}</strong></dd>
                <dt>Already exist</dt><dd>{preview.summary.exists} <span className="mcp-sub">(skipped)</span></dd>
                <dt>Errors</dt><dd className={preview.summary.errors ? 'mcp-error' : ''}>{preview.summary.errors}</dd>
                <dt>Users after</dt><dd>{preview.limit.after} of {preview.limit.max}</dd>
              </dl>
            </div>
            <div className="mcp-panel">
              <h2>New departments ({preview.new_departments.length})</h2>
              {preview.new_departments.length ? <ul className="mcp-list">{preview.new_departments.map((d) => <li key={d}>{d}</li>)}</ul> : <p className="mcp-muted">None — all exist already.</p>}
            </div>
            <div className="mcp-panel">
              <h2>New designations ({preview.new_designations.length})</h2>
              {preview.new_designations.length ? <ul className="mcp-list">{preview.new_designations.map((d) => <li key={d}>{d}</li>)}</ul> : <p className="mcp-muted">None — all exist already.</p>}
            </div>
          </div>

          {preview.blockers.length > 0 && (
            <div className="mcp-errorbox" role="alert" style={{ marginBottom: 16 }}>
              <strong>Can’t import yet</strong>
              <ul className="mcp-list">{preview.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
              {preview.summary.errors > 0 && (
                <button className="mcp-btn mcp-btn-ghost" type="button" style={{ marginTop: 8 }} onClick={() => downloadErrorRows(preview)}>Download rows with errors</button>
              )}
            </div>
          )}

          {preview.can_import && preview.summary.errors > 0 && (
            <div className="mcp-note" role="status" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span>{preview.warnings?.[0] ?? `${preview.summary.errors} row(s) have errors and will be skipped.`}</span>
              <button className="mcp-btn mcp-btn-ghost" type="button" onClick={() => downloadErrorRows(preview)}>Download rows with errors</button>
            </div>
          )}

          {preview.can_import && (
            <div className="mcp-panel mcp-form">
              <h2>Invitations</h2>
              <label className="mcp-radio"><input type="radio" name="inv" checked={!sendInvites} onChange={() => setSendInvites(false)} />
                <span><strong>Create only</strong> — no emails now. Send invites later from the tenant page (e.g. on the client’s launch day).</span></label>
              <label className="mcp-radio"><input type="radio" name="inv" checked={sendInvites} onChange={() => setSendInvites(true)} />
                <span><strong>Send invites now</strong> — every new user gets an email to set their password.</span></label>
              <div className="mcp-actions">
                <button className="mcp-btn" type="button" onClick={start}>
                  Create {preview.summary.ready} user{preview.summary.ready === 1 ? '' : 's'}{sendInvites ? ' and send invites' : ''}
                  {preview.summary.errors > 0 ? ` (skip ${preview.summary.errors} with errors)` : ''}
                </button>
              </div>
            </div>
          )}

          <PreviewTable rows={preview.rows} />
        </>
      )}
    </section>
  )
}

const STATUS_LABEL: Record<string, string> = { ready: 'Will create', exists: 'Already exists', error: 'Error' }

function PreviewTable({ rows }: { rows: ImportPreview['rows'] }) {
  const [filter, setFilter] = useState<'all' | 'error' | 'ready' | 'exists'>(rows.some((r) => r.status === 'error') ? 'error' : 'all')
  const shown = rows.filter((r) => filter === 'all' || r.status === filter).slice(0, 300)
  return (
    <div className="mcp-panel">
      <div className="mcp-page-head">
        <h2>Rows</h2>
        <select value={filter} onChange={(e) => setFilter(e.target.value as any)} aria-label="Filter rows">
          <option value="all">All</option><option value="error">Errors</option><option value="ready">Will create</option><option value="exists">Already exist</option>
        </select>
      </div>
      <table className="mcp-table">
        <thead><tr><th className="num">Row</th><th>Name</th><th>Email</th><th>Role</th><th>Department / Designation</th><th>Status</th></tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.row_number}>
              <td className="num">{r.row_number}</td>
              <td>{r.full_name || <span className="mcp-sub">—</span>}</td>
              <td>{r.email || <span className="mcp-sub">—</span>}</td>
              <td>{r.role ? titleCase(r.role) : '—'}</td>
              <td>{r.department || '—'} / {r.designation || '—'}{r.manager_email && <div className="mcp-sub">Manager: {r.manager_email}</div>}</td>
              <td>
                <span className={`mcp-status mcp-status-${r.status === 'ready' ? 'ok' : r.status === 'error' ? 'bad' : 'neutral'}`}>{STATUS_LABEL[r.status]}</span>
                {r.errors.length > 0 && <ul className="mcp-list mcp-error">{r.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.filter((r) => filter === 'all' || r.status === filter).length > 300 && <p className="mcp-sub">Showing the first 300 rows.</p>}
    </div>
  )
}

const OUTCOME_LABEL: Record<string, string> = { created: 'Created', skipped_exists: 'Already existed', failed: 'Failed', not_processed: 'Not processed' }

function ResultTable({ results }: { results: ImportRowResult[] }) {
  const notable = results.filter((r) => r.outcome !== 'created' || r.message || (r.invite && !r.invite.sent))
  if (!notable.length) return null
  return (
    <div className="mcp-panel">
      <h2>Needs attention ({notable.length})</h2>
      <table className="mcp-table">
        <thead><tr><th className="num">Row</th><th>Email</th><th>Result</th><th>Detail</th></tr></thead>
        <tbody>
          {notable.map((r) => (
            <tr key={r.row_number}>
              <td className="num">{r.row_number}</td>
              <td>{r.email}</td>
              <td>{OUTCOME_LABEL[r.outcome]}</td>
              <td>{r.message ?? (r.invite && !r.invite.sent ? 'Created, but the invite email failed — use “Send pending invites”.' : '')}{r.error && <div className="mcp-sub">Code: {r.error}</div>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The rows with errors, in template format plus an Errors column (ignored on
// re-upload — columns are matched by header), so only those need fixing.
const TEMPLATE_HEADERS = ['Full Name', 'Email', 'Role', 'Department', 'Designation', 'Manager Email', 'Employee ID', 'Employment Status']
function csvCell(v: string) {
  // Neutralise spreadsheet formulas (CSV injection) and quote when needed.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}
function downloadErrorRows(preview: ImportPreview) {
  const rows = preview.rows.filter((r) => r.status === 'error')
  const lines = [[...TEMPLATE_HEADERS, 'Errors'].join(',')]
  for (const r of rows) {
    lines.push([r.full_name, r.email, r.role, r.department, r.designation, r.manager_email ?? '', r.employee_id ?? '',
      r.employment_status, r.errors.join('; ')].map((v) => csvCell(String(v ?? ''))).join(','))
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = preview.filename.replace(/\.(xlsx|csv)$/i, '') + '_rows_with_errors.csv'
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}
