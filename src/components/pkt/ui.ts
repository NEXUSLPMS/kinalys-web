import type { CSSProperties } from 'react'

// Shared look for the W3 assessment screens (matches Course Studio).
export const input: CSSProperties = {
  width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)',
  border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)',
  fontFamily: 'var(--k-font-sans)', boxSizing: 'border-box',
}
export const label: CSSProperties = { display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--k-text-secondary)', marginBottom: '6px' }
export const btn = (primary: boolean, disabled = false): CSSProperties => ({
  padding: '7px 14px', borderRadius: 'var(--k-radius-md)', fontSize: '12px', fontWeight: 700, fontFamily: 'var(--k-font-sans)',
  border: primary ? 'none' : '1px solid var(--k-border-default)',
  background: primary ? 'var(--k-brand-primary)' : 'var(--k-bg-surface)',
  color: primary ? 'white' : 'var(--k-text-primary)',
  cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1,
})
export const badge = (color: string, bg: string): CSSProperties => ({ fontSize: '11px', fontWeight: 700, color, background: bg, padding: '2px 8px', borderRadius: '8px' })
export const card: CSSProperties = { background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', padding: '20px', marginBottom: '16px' }
export const th: CSSProperties = { textAlign: 'left', fontSize: '11px', fontWeight: 700, color: 'var(--k-text-muted)', padding: '8px 10px', borderBottom: '1px solid var(--k-border-default)', textTransform: 'uppercase' }
export const td: CSSProperties = { fontSize: '13px', color: 'var(--k-text-primary)', padding: '8px 10px', borderBottom: '1px solid var(--k-border-default)' }
export const alertBox = (kind: 'danger' | 'success'): CSSProperties => ({
  background: `var(--k-${kind}-bg)`, border: `1px solid var(--k-${kind}-border)`, color: `var(--k-${kind}-text)`,
  borderRadius: 'var(--k-radius-md)', padding: '10px 14px', marginBottom: '16px', fontSize: '13px',
})

export function errText(e: any, fallback: string) {
  return e?.response?.data?.message || fallback
}

/** 'YYYY-MM-DD' or ISO -> '8 Dec 2026'. */
export function day(v: string | null | undefined) {
  if (!v) return '\u2014'
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00`) : new Date(v)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
