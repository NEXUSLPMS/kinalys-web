import { useState, type FormEvent } from 'react'
import { useApi, PLANS, type ApiResult, type Tenant } from '../api'
import { navigate } from '../router'
import { SLUG_RE, slugify, titleCase } from '../format'
import { ErrorBox } from './ui'

export default function NewTenant() {
  const api = useApi()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [plan, setPlan] = useState<string>('starter')
  const [maxUsers, setMaxUsers] = useState('100')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<Extract<ApiResult<unknown>, { ok: false }> | null>(null)

  const effectiveSlug = slugTouched ? slug : slugify(name)
  const max = Number(maxUsers)
  const problems = [
    name.trim().length < 2 && 'Name must be at least 2 characters.',
    (effectiveSlug.length < 2 || !SLUG_RE.test(effectiveSlug)) && 'Slug: 2–63 lowercase letters, digits or hyphens; no hyphen at the start or end.',
    (!Number.isInteger(max) || max < 1 || max > 100000) && 'User limit must be a whole number between 1 and 100,000.',
  ].filter(Boolean) as string[]

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (problems.length || busy) return
    setBusy(true)
    setErr(null)
    const r = await api<{ tenant: Tenant }>('POST', '/tenants', { name: name.trim(), slug: effectiveSlug, plan, max_users: max })
    setBusy(false)
    if (r.ok) navigate(`/tenants/${r.data.tenant.id}`)
    else setErr(r)
  }

  return (
    <section className="mcp-page">
      <p><a href="#/tenants">← Tenants</a></p>
      <h1>New tenant</h1>
      <form className="mcp-form" onSubmit={submit}>
        <label>Organisation name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} autoFocus required />
        </label>
        <label>Slug <span className="mcp-sub">(permanent identifier — cannot be changed later)</span>
          <input value={effectiveSlug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()) }} maxLength={63} required />
        </label>
        <label>Plan
          <select value={plan} onChange={(e) => setPlan(e.target.value)}>
            {PLANS.map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}
          </select>
        </label>
        <label>User limit
          <input type="number" min={1} max={100000} step={1} value={maxUsers} onChange={(e) => setMaxUsers(e.target.value)} required />
        </label>
        {problems.length > 0 && name.length > 0 && <ul className="mcp-problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        {err && <ErrorBox res={err} />}
        <div className="mcp-actions">
          <button className="mcp-btn" type="submit" disabled={busy || problems.length > 0}>{busy ? 'Creating…' : 'Create tenant'}</button>
          <button className="mcp-btn mcp-btn-ghost" type="button" onClick={() => navigate('/tenants')}>Cancel</button>
        </div>
        <p className="mcp-muted">Creates the tenant and its default settings. Its first admin user is added from the tenant page.</p>
      </form>
    </section>
  )
}
