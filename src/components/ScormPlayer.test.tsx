import { render, screen, waitFor, act } from '@testing-library/react'
import ScormPlayer, { previewReport } from './ScormPlayer'
import { launchScormSection, saveScormRuntime, previewScormSection } from '../api/client'

jest.mock('../api/client', () => ({
  launchScormSection: jest.fn(),
  saveScormRuntime: jest.fn(),
  previewScormSection: jest.fn(),
}))

const ORIGIN = 'https://content.kinalys.io'

// jsdom has no Web Crypto; the browser always does.
if (!(window as any).crypto?.getRandomValues) {
  Object.defineProperty(window, 'crypto', { value: require('crypto').webcrypto })
}

function send(source: any, data: any, origin = ORIGIN) {
  act(() => { window.dispatchEvent(new MessageEvent('message', { data, origin, source })) })
}

beforeEach(() => {
  (launchScormSection as jest.Mock).mockResolvedValue({
    launch_id: 'L1', url: `${ORIGIN}/p/tok/__player.html`, content_origin: ORIGIN, state: { learner_id: 'u1', lesson_status: 'not attempted' },
  });
  (saveScormRuntime as jest.Mock).mockResolvedValue({ ok: true, section_completed: true, course: { progress_pct: 100, completed: true } })
})

test('relays init and commits only for the player it opened, then reports completion', async () => {
  const onDone = jest.fn()
  const { container } = render(<ScormPlayer enrollmentId="e1" sectionId="s1" title="Module" onSectionComplete={onDone} />)
  await waitFor(() => expect(container.querySelector('iframe')).not.toBeNull())
  const frame = container.querySelector('iframe') as HTMLIFrameElement
  expect(frame.getAttribute('src')).toBe(`${ORIGIN}/p/tok/__player.html`)
  const win = frame.contentWindow as Window
  const post = jest.spyOn(win, 'postMessage').mockImplementation(() => undefined)

  // Ready from the wrong origin is ignored; from the player it gets init with a nonce.
  send(win, { type: 'kinalys-scorm-ready' }, 'https://evil.example')
  expect(post).not.toHaveBeenCalled()
  send(win, { type: 'kinalys-scorm-ready' })
  expect(post).toHaveBeenCalledTimes(1)
  const init: any = post.mock.calls[0][0]
  expect(init.type).toBe('kinalys-scorm-init')
  expect(post.mock.calls[0][1]).toBe(ORIGIN)

  // A commit with the wrong nonce, or from another window, is ignored.
  send(win, { type: 'kinalys-scorm-commit', nonce: 'wrong', data: { lesson_status: 'passed' } })
  send(window, { type: 'kinalys-scorm-commit', nonce: init.nonce, data: { lesson_status: 'passed' } })
  expect(saveScormRuntime).not.toHaveBeenCalled()

  send(win, { type: 'kinalys-scorm-commit', nonce: init.nonce, data: { lesson_status: 'passed', terminated: true } })
  await waitFor(() => expect(saveScormRuntime).toHaveBeenCalledWith('e1', 's1', { launch_id: 'L1', lesson_status: 'passed', terminated: true }))
  await waitFor(() => expect(onDone).toHaveBeenCalledWith({ progress_pct: 100, completed: true }))
})

test('shows a clear message when the module cannot be opened', async () => {
  (launchScormSection as jest.Mock).mockRejectedValueOnce(new Error('Course content is not available yet.'))
  render(<ScormPlayer enrollmentId="e1" sectionId="s1" title="Module" onSectionComplete={() => undefined} />)
  expect(await screen.findByText('Course content is not available yet.')).toBeTruthy()
})

test('preview: opens without an enrolment, never saves, reports what the package said', async () => {
  (previewScormSection as jest.Mock).mockResolvedValue({
    launch_id: 'P1', preview: true, url: `${ORIGIN}/p/ptok/__player.html`, content_origin: ORIGIN, state: { learner_id: 'u9' },
  })
  const onReport = jest.fn()
  const { container } = render(<ScormPlayer sectionId="s1" title="Module" preview={{ courseId: 'c1', onReport }} />)
  await waitFor(() => expect(container.querySelector('iframe')).not.toBeNull())
  expect(previewScormSection).toHaveBeenCalledWith('c1', 's1')
  expect(launchScormSection).not.toHaveBeenCalled()
  const win = (container.querySelector('iframe') as HTMLIFrameElement).contentWindow as Window
  const post = jest.spyOn(win, 'postMessage').mockImplementation(() => undefined)
  send(win, { type: 'kinalys-scorm-ready' })
  const init: any = post.mock.calls[0][0]
  send(win, { type: 'kinalys-scorm-commit', nonce: init.nonce, data: { lesson_status: 'passed', score_raw: 8, score_max: 10, terminated: true } })
  await waitFor(() => expect(onReport).toHaveBeenCalled())
  expect(onReport.mock.calls[0][0]).toEqual({ status: 'passed', completion: 'completed', success: 'passed', score: '8 / 10', wouldComplete: true, finished: true })
  expect(saveScormRuntime).not.toHaveBeenCalled()
  expect(screen.getByText(/nothing is saved/)).toBeTruthy()
})

test('preview report follows the completion rule: failed never completes', () => {
  expect(previewReport({ lesson_status: 'failed' }).wouldComplete).toBe(false)
  expect(previewReport({ lesson_status: 'incomplete' }).wouldComplete).toBe(false)
  expect(previewReport({ completion_status: 'completed', success_status: 'unknown' }).wouldComplete).toBe(true)
  expect(previewReport({ completion_status: 'completed', success_status: 'failed' }).wouldComplete).toBe(false)
})
