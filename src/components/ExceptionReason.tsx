import { isGenuineNote } from '../utils/genuineNote'

// W7b: after a KPI-setting window closes, HR admins / super admins can still act
// as an exception, giving a genuine reason (stored; checked again by the API).
// Shown only once the API has answered 'exception_reason_required'.
export function exceptionNeeded(err: any): string | null {
  const d = err?.response?.data
  return d?.error === 'exception_reason_required' ? String(d.message || '') : null
}

export default function ExceptionReason({ message, value, onChange }: { message: string; value: string; onChange: (v: string) => void }) {
  const problem = isGenuineNote(value)
  return (
    <div style={{ marginTop: '12px', padding: '10px 12px', borderRadius: 'var(--k-radius-md)', background: 'var(--k-warning-bg)', border: '1px solid var(--k-warning-border, var(--k-border-default))' }}>
      <div style={{ fontSize: '12px', color: 'var(--k-warning-text)', marginBottom: '6px' }}>{message.split('. As HR')[0]}.</div>
      <label htmlFor="kpi-exception-reason" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--k-text-primary)' }}>Reason for this exception (HR)</label>
      <textarea id="kpi-exception-reason" rows={2} maxLength={1000} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. New joiner moved into the team after the cutoff; the quality KPI is mandatory for the role."
        style={{ width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)', fontFamily: 'var(--k-font-sans)', resize: 'vertical', marginTop: '4px' }} />
      <div style={{ fontSize: '11px', marginTop: '4px', color: !value.trim() ? 'var(--k-text-muted)' : problem ? 'var(--k-danger-text)' : 'var(--k-success-text)' }}>
        {!value.trim() ? 'The reason is kept with the change; the audit log records that one was given.' : problem ?? 'Reason looks good.'}
      </div>
    </div>
  )
}

export const exceptionReady = (v: string) => !isGenuineNote(v)
