import { useState } from 'react'
import { useDownload, type ApiResult } from '../api'
import { ErrorBox } from './ui'

// Repro kit (MCP Cycle 3, step 2): an anonymised copy of this tenant's data
// for reproducing a bug on a LOCAL test database. People's names and emails are
// placeholders, free text (notes, comments, AI content) is removed, secrets are
// never exported; ids, numbers and the client's configuration names are real.

type Fail = Extract<ApiResult<unknown>, { ok: false }>

export default function ReproKit({ tenantId }: { tenantId: string }) {
  const download = useDownload()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<Fail | null>(null)
  const [done, setDone] = useState(false)

  const go = async () => {
    setBusy(true); setErr(null); setDone(false)
    const r = await download(`/tenants/${tenantId}/repro-kit`, `repro-kit-${tenantId.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.json`)
    setBusy(false)
    if (r.ok) setDone(true); else setErr(r)
  }

  return (
    <div className="mcp-panel">
      <h2>Repro kit</h2>
      <p className="mcp-muted">
        Download an anonymised copy of this tenant to reproduce a bug on your local test database. Names and
        emails are replaced, notes, comments and AI content are removed, and secrets are never included.
        IDs, numbers and the client's own configuration names (departments, KPIs, courses) stay real.
        The download is recorded in the audit log. Never load it anywhere except a local test database.
      </p>
      {err && <ErrorBox res={err} />}
      {done && <p className="mcp-success" role="status">Downloaded. Load it with <code>apps/api/scripts/load-repro-kit.ts</code>.</p>}
      <div className="mcp-actions">
        <button className="mcp-btn mcp-btn-ghost" type="button" onClick={go} disabled={busy}>{busy ? 'Preparing…' : 'Download repro kit'}</button>
      </div>
    </div>
  )
}
