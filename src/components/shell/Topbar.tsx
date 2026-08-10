import { useState, useRef, useEffect } from 'react'
import { Search, Bell, Palette, LogOut } from 'lucide-react'
import { useKinalysTheme } from '../../contexts/KinalysTheme'

// Slim dark topbar (Phase 1 shell): wordmark · ⌘K trigger · tenant chip · theme ·
// notifications · avatar · sign out. Stays dark in every theme (--k-bg-topbar).
// No demo "View as" role switcher — role comes from the real JWT-backed profile.

interface Alert {
  id: string
  kpi_name?: string
  message?: string
  current_score?: number
  fired_at?: string
  is_read?: boolean
}

interface TopbarProps {
  tenantName?: string
  userEmail?: string
  userName?: string
  onCmdK: () => void
  onHome: () => void
  onSignOut: () => void
  alerts: Alert[]
  unreadCount: number
  onMarkRead: (id: string) => void
  onMarkAllRead: () => void
}

function initials(name?: string): string {
  if (!name) return '·'
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '·'
}

function ThemeMenu() {
  const { themeId, setTheme, themes } = useKinalysTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="ks-icon-btn" onClick={() => setOpen(o => !o)} aria-label="Change theme" aria-expanded={open} aria-haspopup="menu">
        <Palette size={18} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" style={{ position: 'absolute', right: 0, top: '42px', background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', boxShadow: 'var(--k-shadow-lg)', padding: '14px', zIndex: 1000, width: '220px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', textTransform: 'uppercase', letterSpacing: '1.5px', marginBottom: '10px' }}>Theme</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {themes.map(t => (
              <button
                key={t.id}
                role="menuitemradio"
                aria-checked={themeId === t.id}
                title={t.name}
                aria-label={t.name}
                onClick={() => { setTheme(t.id); setOpen(false) }}
                style={{
                  width: 28, height: 28, borderRadius: '50%', background: t.color, cursor: 'pointer', padding: 0,
                  border: themeId === t.id ? '2px solid var(--k-text-primary)' : '2px solid transparent',
                  transform: themeId === t.id ? 'scale(1.12)' : 'scale(1)', transition: 'all 150ms ease',
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function NotificationBell({ alerts, unreadCount, onMarkRead, onMarkAllRead }: Pick<TopbarProps, 'alerts' | 'unreadCount' | 'onMarkRead' | 'onMarkAllRead'>) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="ks-icon-btn" onClick={() => setOpen(o => !o)} aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'} aria-expanded={open}>
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 && (
          <span style={{ position: 'absolute', top: '-2px', right: '-2px', background: '#EF4444', color: 'white', borderRadius: '50%', minWidth: '16px', height: '16px', fontSize: '10px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px' }}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="k-alert-dropdown" style={{ position: 'absolute', right: 0, maxWidth: 'calc(100vw - 20px)', top: '42px', width: 'min(380px, calc(100vw - 20px))', background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', boxShadow: 'var(--k-shadow-lg)', zIndex: 1000, maxHeight: '480px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--k-border-default)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--k-text-primary)' }}>
              Alerts {unreadCount > 0 && <span style={{ fontSize: '12px', color: 'white', background: '#EF4444', padding: '1px 7px', borderRadius: '10px', marginLeft: '6px' }}>{unreadCount}</span>}
            </div>
            {unreadCount > 0 && (
              <button onClick={onMarkAllRead} style={{ fontSize: '11px', color: 'var(--k-brand-primary)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--k-font-sans)', fontWeight: 600 }}>
                Mark all read
              </button>
            )}
            <button onClick={() => setOpen(false)} aria-label="Close alerts" style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '16px', color: 'var(--k-text-muted)', padding: '0 4px', lineHeight: 1 }}>✖</button>
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {alerts.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--k-text-muted)', fontSize: '13px' }}>
                <div style={{ fontSize: '28px', marginBottom: '8px' }}>✅</div>
                No alerts — all KPIs on track
              </div>
            ) : (
              alerts.map(alert => (
                <div key={alert.id} onClick={() => { if (!alert.is_read) onMarkRead(alert.id) }} style={{ padding: '14px 16px', borderBottom: '1px solid var(--k-border-default)', background: alert.is_read ? 'transparent' : '#FFFBEB', cursor: alert.is_read ? 'default' : 'pointer' }}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '16px' }}>⚠️</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#B45309', marginBottom: '3px' }}>{alert.kpi_name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--k-text-secondary)', lineHeight: 1.4 }}>{alert.message}</div>
                      <div style={{ fontSize: '10px', color: 'var(--k-text-muted)', marginTop: '4px' }}>
                        {alert.current_score != null ? `Score: ${Number(alert.current_score).toFixed(1)}% · ` : ''}
                        {alert.fired_at ? new Date(alert.fired_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                      </div>
                    </div>
                    {!alert.is_read && <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#EF4444', flexShrink: 0, marginTop: '4px' }} />}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function Topbar(props: TopbarProps) {
  const { tenantName, userEmail, userName, onCmdK, onHome, onSignOut, alerts, unreadCount, onMarkRead, onMarkAllRead } = props
  return (
    <header className="ks-topbar">
      <div className="ks-topbar-left">
        <button type="button" onClick={onHome} aria-label="Go to dashboard home" style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
          <img src="/Kinalys Logo White transparent.png" alt="Kinalys" style={{ height: '26px', width: 'auto' }} />
        </button>
      </div>

      <button className="ks-cmdk" onClick={onCmdK} aria-label="Open command palette — jump to anything">
        <Search size={16} aria-hidden="true" />
        <span style={{ opacity: 0.7 }}>Jump to anything…</span>
        <kbd>⌘K</kbd>
      </button>

      <div className="ks-topbar-right">
        {tenantName && (
          <span style={{ fontSize: '12px', color: 'var(--k-text-topbar)', opacity: 0.75, background: 'rgba(255,255,255,0.1)', padding: '3px 12px', borderRadius: '20px', whiteSpace: 'nowrap' }}>{tenantName}</span>
        )}
        <ThemeMenu />
        <NotificationBell alerts={alerts} unreadCount={unreadCount} onMarkRead={onMarkRead} onMarkAllRead={onMarkAllRead} />
        <div className="ks-avatar" title={userEmail} aria-label={userName || userEmail}>{initials(userName || userEmail)}</div>
        <button className="ks-icon-btn" onClick={onSignOut} aria-label="Sign out" title="Sign out">
          <LogOut size={18} aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
