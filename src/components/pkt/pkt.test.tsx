import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import QuizRunner from './QuizRunner'
import Processes from './Processes'
import CourseAssessment from './CourseAssessment'
import PKTEngine from '../../pages/PKTEngine'
import {
  submitPktTest, getPktProcesses, getPktProcessMembers, setPktProcessMembers,
  getEnrollmentAssessment, getMyPkt,
} from '../../api/client'

jest.mock('../../api/client', () => ({
  submitPktTest: jest.fn(),
  getPktProcesses: jest.fn(),
  getPktProcessMembers: jest.fn(),
  setPktProcessMembers: jest.fn(),
  createPktProcess: jest.fn(),
  updatePktProcess: jest.fn(),
  getEnrollmentAssessment: jest.fn(),
  startEnrollmentAssessment: jest.fn(),
  getMyPkt: jest.fn(),
  openPktTest: jest.fn(),
  startPracticeTest: jest.fn(),
}))

const qs = [1, 2].map((i) => ({ id: `q${i}`, question: `Question ${i}?`, option_a: 'A', option_b: 'B', option_c: 'C', option_d: 'D' }))

test('quiz: can go back and change an answer; submits only what was answered, once', async () => {
  (submitPktTest as jest.Mock).mockResolvedValue({ score_pct: 50 })
  const done = jest.fn()
  render(<QuizRunner testId="t1" questions={qs} title="T" passMarkPct={80} onFinished={done} onExit={() => {}} />)
  expect(screen.getByRole('button', { name: /Next/ })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: /^B\./ }))
  fireEvent.click(screen.getByRole('button', { name: /Next/ }))
  fireEvent.click(screen.getByRole('button', { name: /Previous/ }))
  fireEvent.click(screen.getByRole('button', { name: /^C\./ }))
  fireEvent.click(screen.getByRole('button', { name: /Next/ }))
  fireEvent.click(screen.getByRole('button', { name: /Submit \(1 unanswered count as wrong\)/ }))
  await waitFor(() => expect(done).toHaveBeenCalled())
  expect(submitPktTest).toHaveBeenCalledTimes(1)
  expect((submitPktTest as jest.Mock).mock.calls[0][0].answers).toEqual([{ question_id: 'q1', selected_option: 'c' }])
})

test('processes: tag the selected employees to a process', async () => {
  (getPktProcesses as jest.Mock).mockResolvedValue({ processes: [{ id: 'p1', name: 'Airtel voice', is_active: true, member_count: 0, question_count: 3 }] });
  (getPktProcessMembers as jest.Mock).mockResolvedValue({ employees: [
    { id: 'u1', full_name: 'Asha', email: 'a@x', department_name: 'Ops', pkt_process_id: null },
    { id: 'u2', full_name: 'Ravi', email: 'r@x', department_name: 'Ops', pkt_process_id: null },
  ] });
  (setPktProcessMembers as jest.Mock).mockResolvedValue({ changed: 1 })
  render(<Processes />)
  await screen.findByText('Asha')
  fireEvent.click(screen.getByLabelText('Select Asha'))
  fireEvent.change(screen.getByLabelText('Set selected to'), { target: { value: 'p1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Apply to 1 selected' }))
  await screen.findByText('1 employee updated.')
  expect(setPktProcessMembers).toHaveBeenCalledWith('p1', ['u1'])
})

test('course assessment: a locked assessment tells the learner who can reset it and offers no start', async () => {
  (getEnrollmentAssessment as jest.Mock).mockResolvedValue({ required: true, locked: true, passed: false, max_attempts: 3, attempts_used: 3, enrollment_status: 'assessment_due' })
  render(<CourseAssessment enrollmentId="e1" courseTitle="Compliance" onBack={() => {}} />)
  await screen.findByText(/used all 3 attempts/)
  expect(screen.queryByRole('button', { name: /Start assessment/ })).toBeNull()
})

test('PKT Engine tabs follow the role: an employee sees only their own tests', async () => {
  (getMyPkt as jest.Mock).mockResolvedValue({ process_name: null, practice_available: false, assigned: [], history: [] })
  render(<PKTEngine role="individual_contributor" isLearningTeam={false} />)
  await screen.findByText('Nothing due.')
  expect(screen.queryByRole('tab')).toBeNull()
})

test('PKT Engine tabs: HR gets processes but not question banks', () => {
  (getMyPkt as jest.Mock).mockResolvedValue({ process_name: null, practice_available: false, assigned: [], history: [] })
  render(<PKTEngine role="hr_admin" isLearningTeam={false} />)
  expect(screen.getByRole('tab', { name: '1. Processes' })).toBeInTheDocument()
  expect(screen.queryByRole('tab', { name: /Question banks/ })).toBeNull()
})
