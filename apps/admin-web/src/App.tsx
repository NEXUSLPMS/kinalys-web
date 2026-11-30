import { useEffect, useState, type ReactNode } from 'react'
import { useAuth0 } from '@auth0/auth0-react'
import { apiGet, type ApiResult, type MeResponse } from './api'

// Kinalys MCP — Cycle 0 shell. Proves the full chain end to end:
// staff login (kinalys-staff + role + MFA via the Auth0 Action) → MCP token →
// apps/admin's five checks → an audited GET /me. Real MCP screens (tenants,
// audit log, view-as, tickets) arrive in Cycles 1–4.

function Shell({ children, email, onSignOut }: { children: ReactNode; email?: string; onSignOut?: () => void }) {
  return (
    <div className="mcp">
      <header className="mcp-top">
        <img src="/kinalys-logo-white.png" alt="Kinalys" className="mcp-logo" />
        <span className="mcp-badge">MCP · Staff only</span>
        <span className="mcp-spacer" />
        {email && <span className="mcp-user">{email}</span>}
        {onSignOut && <button className="mcp-btn mcp-btn-ghost" onClick={onSignOut}>Sign out</button>}
      </header>
      <main className="mcp-main">{children}</main>
    </div>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mcp-card">
      <h1>{title}</h1>
      {children}
    </section>
  )
}

export default function App() {
  const { isLoading, isAuthenticated, error, loginWithRedirect, logout, getAccessTokenSilently } = useAuth0()
  const [me, setMe] = useState<ApiResult<MeResponse> | null>(null)

  useEffect(() => {
    if (!isAuthenticated) return
    let cancelled = false
    ;(async () => {
      let token: string | undefined
      try {
        token = await getAccessTokenSilently()
      } catch {
        token = undefined
      }
      if (!token) {
        if (!cancelled) setMe({ ok: false, status: 401, error: 'token_error', message: 'Your session could not be confirmed. Please sign in again.' })
        return
      }
      const res = await apiGet<MeResponse>('/me', token)
      if (!cancelled) setMe(res)
    })()
    return () => { cancelled = true }
  }, [isAuthenticated, getAccessTokenSilently])

  const signIn = () => loginWithRedirect()
  const signOut = () => logout({ logoutParams: { returnTo: window.location.origin } })

  if (isLoading) {
    return <Shell><p className="mcp-muted">Checking your session…</p></Shell>
  }

  // Auth0 refused the login — e.g. the Action's "Kinalys staff access only."
  // Rendered as plain text by React (never as HTML).
  if (error) {
    return (
      <Shell>
        <Card title="Sign-in was not completed">
          <p className="mcp-error">{error.message || 'Access denied.'}</p>
          <p className="mcp-muted">The Master Control Panel is for Kinalys staff accounts only.</p>
          <button className="mcp-btn" onClick={signIn}>Try again</button>
        </Card>
      </Shell>
    )
  }

  if (!isAuthenticated) {
    return (
      <Shell>
        <Card title="Kinalys Master Control Panel">
          <p className="mcp-muted">Restricted to Kinalys staff. Every action here is recorded in the audit log.</p>
          <button className="mcp-btn" onClick={signIn}>Sign in with your staff account</button>
        </Card>
      </Shell>
    )
  }

  if (!me) {
    return <Shell onSignOut={signOut}><p className="mcp-muted">Verifying staff access…</p></Shell>
  }

  if (!me.ok) {
    const title = me.status === 403 ? 'Not authorised for MCP'
      : me.status === 401 ? 'Session not accepted'
      : me.status === 503 ? 'MCP temporarily unavailable'
      : 'Could not verify access'
    return (
      <Shell onSignOut={signOut}>
        <Card title={title}>
          <p className="mcp-error">{me.message}</p>
          <p className="mcp-muted">Code: {me.error}{me.status ? ` (${me.status})` : ''}</p>
        </Card>
      </Shell>
    )
  }

  return (
    <Shell email={me.data.admin.email} onSignOut={signOut}>
      <Card title="Staff access verified">
        <p>Signed in as <strong>{me.data.admin.email}</strong>.</p>
        <ul className="mcp-checks">
          <li>Staff login, role and MFA accepted by Auth0</li>
          <li>MCP token accepted by the admin service (audience, client, claim, staff allowlist)</li>
          <li>This check was written to the audit log</li>
        </ul>
        <p className="mcp-muted">Tenant management, audit viewer, support view-as and tickets are coming next.</p>
      </Card>
    </Shell>
  )
}
