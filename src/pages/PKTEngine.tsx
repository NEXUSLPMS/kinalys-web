import { useState } from 'react'
import MyTests from '../components/pkt/MyTests'
import QuestionBank from '../components/pkt/QuestionBank'
import Schedules from '../components/pkt/Schedules'
import Processes from '../components/pkt/Processes'
import LockedAssessments from '../components/pkt/LockedAssessments'

// PKT Engine (W3, PRD S11.6). Tabs by who you are:
//   learning team         Question banks, Schedules & results, Locked assessments
//   HR admin / super admin Processes, Schedules & results (read)
//   manager               Locked assessments (their direct reports)
//   everyone              My tests (due now, practice, history)

type Tab = 'mine' | 'banks' | 'schedules' | 'processes' | 'locked'

export default function PKTEngine({ role, isLearningTeam }: { role: string; isLearningTeam: boolean }) {
  const isHr = role === 'hr_admin' || role === 'super_admin'
  const isManager = ['manager', 'team_lead'].includes(role)
  // In the order the work is done: processes (HR) -> questions -> schedule ->
  // results / resets; an employee's own tests last for setup roles.
  const tabs: [Tab, string][] = [
    ...(isHr ? [['processes', '1. Processes'] as [Tab, string]] : []),
    ...(isLearningTeam ? [['banks', `${isHr ? '2' : '1'}. Question banks`] as [Tab, string]] : []),
    ...(isLearningTeam || isHr ? [['schedules', `${isHr && isLearningTeam ? '3' : '2'}. Schedules & results`] as [Tab, string]] : []),
    ...(isLearningTeam || isManager || isHr ? [['locked', 'Locked assessments'] as [Tab, string]] : []),
    ['mine', 'My tests'],
  ]
  const [tab, setTab] = useState<Tab>(isHr ? 'processes' : isLearningTeam ? 'banks' : 'mine')

  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <div className="k-page">
        <div className="k-page-title">PKT Engine</div>
        <div className="k-page-sub">Knowledge tests for your process, and practice.</div>
        {tabs.length > 1 && (
          <div role="tablist" style={{ display: 'flex', gap: '6px', margin: '16px 0 20px', flexWrap: 'wrap' }}>
            {tabs.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                style={{ padding: '6px 14px', borderRadius: 'var(--k-radius-md)', fontSize: '13px', fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--k-font-sans)',
                  border: '1px solid', borderColor: tab === k ? 'var(--k-brand-primary)' : 'var(--k-border-default)',
                  background: tab === k ? 'var(--k-brand-primary)' : 'var(--k-bg-surface)', color: tab === k ? 'white' : 'var(--k-text-secondary)' }}>
                {l}
              </button>
            ))}
          </div>
        )}
        {tab === 'mine' && <MyTests />}
        {tab === 'banks' && isLearningTeam && <QuestionBank />}
        {tab === 'schedules' && <Schedules canEdit={isLearningTeam} />}
        {tab === 'processes' && isHr && <Processes />}
        {tab === 'locked' && <LockedAssessments />}
      </div>
    </div>
  )
}
