import type { ApiResult } from '../api'

export function StatusBadge({ status }: { status: string }) {
  const cls = status === 'active' ? 'ok' : status === 'suspended' ? 'bad' : 'neutral'
  return <span className={`mcp-status mcp-status-${cls}`}>{status}</span>
}

/** Every failed call is shown with its code — never swallowed. */
export function ErrorBox({ res }: { res: Extract<ApiResult<unknown>, { ok: false }> }) {
  return (
    <div className="mcp-errorbox" role="alert">
      <strong>{res.message}</strong>
      <div className="mcp-sub">Code: {res.error}{res.status ? ` (${res.status})` : ''}</div>
    </div>
  )
}
