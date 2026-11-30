import { useEffect, useState } from 'react'
import { useApi, type ApiResult, type TenantListResponse } from '../api'
import { navigate } from '../router'
import { fmtDate, titleCase } from '../format'
import { ErrorBox, StatusBadge } from './ui'

export default function TenantList() {
  const api = useApi()
  const [res, setRes] = useState<ApiResult<TenantListResponse> | null>(null)

  useEffect(() => {
    let cancelled = false
    api<TenantListResponse>('GET', '/tenants').then((r) => { if (!cancelled) setRes(r) })
    return () => { cancelled = true }
  }, [api])

  return (
    <section className="mcp-page">
      <div className="mcp-page-head">
        <h1>Tenants</h1>
        <button className="mcp-btn" onClick={() => navigate('/tenants/new')}>New tenant</button>
      </div>

      {!res && <p className="mcp-muted">Loading tenants…</p>}
      {res && !res.ok && <ErrorBox res={res} />}
      {res && res.ok && res.data.tenants.length === 0 && <p className="mcp-muted">No tenants yet.</p>}
      {res && res.ok && res.data.tenants.length > 0 && (
        <table className="mcp-table">
          <thead>
            <tr><th>Tenant</th><th>Plan</th><th>Status</th><th className="num">Users</th><th className="num">Limit</th><th>Created</th></tr>
          </thead>
          <tbody>
            {res.data.tenants.map((t) => (
              <tr key={t.id} className="mcp-row-link" onClick={() => navigate(`/tenants/${t.id}`)}>
                <td>
                  <a href={`#/tenants/${t.id}`} onClick={(e) => e.stopPropagation()}>{t.name}</a>
                  <div className="mcp-sub">{t.slug}{t.id === res.data.operating_tenant_id ? ' · Kinalys operating tenant' : ''}</div>
                </td>
                <td>{titleCase(t.plan)}</td>
                <td><StatusBadge status={t.status} /></td>
                <td className="num">{t.user_count ?? '—'}</td>
                <td className="num">{t.max_users}</td>
                <td>{fmtDate(t.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
