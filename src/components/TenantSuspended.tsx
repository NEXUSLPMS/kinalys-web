// Shown when the API reports 403 tenant_suspended (the organisation was
// suspended from the Kinalys MCP). Replaces the whole app so nothing half-works.
// The user's data is untouched; access returns when the tenant is re-enabled.
// ASCII-safe source: JSX text uses HTML entities.

export const SUPPORT_EMAIL = 'support@kinalys.io'

// reason 'user': this person's access was removed (HR set them departed/suspended).
export default function TenantSuspended({ onSignOut, reason = 'tenant' }: { onSignOut: () => void; reason?: 'tenant' | 'user' }) {
  const isUser = reason === 'user'
  return (
    <div style={{ minHeight: '100vh', background: 'var(--k-bg-topbar)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
      <div role="alert" style={{ maxWidth: '520px', width: '100%', background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg, 12px)', padding: '32px', textAlign: 'center' }}>
        <div style={{ fontFamily: 'var(--k-font-display)', fontSize: '14px', fontWeight: 800, letterSpacing: '4px', color: 'var(--k-brand-lighter)', marginBottom: '20px' }}>KINALYS</div>
        <h1 style={{ fontSize: '22px', margin: '0 0 12px', color: 'var(--k-text-primary)' }}>{isUser ? <>Your access has been removed</> : <>Your organisation&rsquo;s access is suspended</>}</h1>
        <p style={{ color: 'var(--k-text-secondary)', lineHeight: 1.6, margin: '0 0 8px' }}>
          {isUser
            ? <>Your organisation has removed your access to Kinalys.</>
            : <>Access to Kinalys has been paused for your organisation. Your data is safe and unchanged.</>}
        </p>
        <p style={{ color: 'var(--k-text-secondary)', lineHeight: 1.6, margin: '0 0 24px' }}>
          Please contact your HR team, or write to us at{' '}
          <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: 'var(--k-brand-primary)' }}>{SUPPORT_EMAIL}</a>.
        </p>
        <button className="k-btn k-btn-ghost" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  )
}
