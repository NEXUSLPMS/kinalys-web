import { useEffect, useState } from 'react'
import { getKpiMoves } from '../api/client'
import { fmtDay } from '../utils/dates'

// 054 (14 Dec 2026): someone moved to the manager's team with the "new KPIs now or
// next quarter" decision open in a cycle other than the one on screen (e.g. the
// running quarter while the next one is selected). Shown above the team so it is not
// missed; one click opens that cycle, where the decision is made.

export default function MovesElsewhere({ cycleId, onOpen }: { cycleId: string | null; onOpen: (cycleId: string) => void }) {
  const [items, setItems] = useState<any[]>([])
  useEffect(() => {
    let live = true
    Promise.resolve(getKpiMoves()).then((d) => { if (live) setItems(d?.items ?? []) }).catch(() => { if (live) setItems([]) })
    return () => { live = false }
  }, [cycleId])
  const elsewhere = items.filter((m) => m.review_cycle_id && m.review_cycle_id !== cycleId)
  if (!elsewhere.length) return null
  return (
    <div data-testid="moves-elsewhere" style={{ fontSize: '13px', background: 'var(--k-bg-surface)', border: '1px solid var(--k-warning-border, var(--k-border-default))', borderRadius: 'var(--k-radius-md)', padding: '10px 14px', marginBottom: '14px' }}>
      {elsewhere.map((m) => (
        <div key={m.move_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '2px 0' }}>
          <span>
            <strong>{m.full_name}</strong> moved to your team on {fmtDay(m.moved_on)}. Decide by {fmtDay(m.decide_by)} whether they get new KPIs for {m.cycle_name ?? 'the running quarter'} now or start next quarter.
          </span>
          <button type="button" className="k-btn k-btn-secondary" style={{ whiteSpace: 'nowrap' }} onClick={() => onOpen(m.review_cycle_id)}>Open {m.cycle_name ?? 'that cycle'}</button>
        </div>
      ))}
    </div>
  )
}
