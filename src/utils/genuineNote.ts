// Genuine-note check: the same rules the API applies (apps/api/src/services/validation.ts,
// isGenuineNote). Keep the two in step: the API is the gate, this only gives the writer
// the message before they submit. Returns null if the note passes, else what is wrong.

const BLOCKED_PHRASES = [
  'this is a test', 'test comment', 'testing', 'just testing', 'test test',
  'hello world', 'foo bar', 'lorem ipsum', 'blah blah', 'n/a', 'nothing',
  'no comment', 'asdf', 'qwerty', 'please approve', 'approve this',
  'submit this', 'tbd', 'will add later',
]

const MEANINGFUL_TERMS = [
  // Performance
  'performance', 'kpi', 'coaching', 'improvement', 'target', 'score',
  'declining', 'missed', 'below', 'training', 'support', 'feedback', 'review',
  'behaviour', 'behavior', 'attendance', 'quality', 'output', 'result', 'metric',
  // Departure / lifecycle
  'resign', 'resigned', 'retire', 'retired', 'terminate', 'terminated',
  'absconded', 'laid off', 'redundancy', 'redundant', 'contract', 'expired',
  'departed', 'departure', 'notice', 'last day', 'exit',
  // Context
  'customer', 'call', 'complaint', 'issue', 'concern', 'recommend', 'release',
  'business', 'justification', 'reason', 'history', 'pattern', 'consistent',
  'quarter', 'cycle', 'month', 'week', 'discussion', 'meeting', 'warned',
  'fortnightly', 'weekly', 'monthly', 'session', 'plan', 'attend', 'complete',
  'handover', 'transition', 'replacement', 'role', 'team', 'project', 'client',
  'compliance', 'posh', 'misconduct', 'policy', 'investigation',
  // Performance bands and targets (band proposal decisions, W6)
  'band', 'threshold', 'benchmark', 'standard', 'realistic', 'align', 'okr',
  'goal', 'objective', 'department', 'sla', 'expectation', 'industry', 'strategy',
  'relocate', 'relocating', 'personal', 'family', 'health', 'medical',
]

const KEYBOARD_RUNS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890', '0987654321']

/**
 * Validate a human-written audit note.
 *
 * Returns null on success, or an error string explaining the failure.
 *
 * Rules:
 *   - Minimum 20 characters after trim
 *   - At least 4 words
 *   - At least one word longer than 3 characters
 *   - No blocked spam phrases ("test", "asdf", etc.)
 *   - Single character cannot occupy more than 60% of the text
 *   - No keyboard run sequences ("qwerty", "asdfgh", etc.)
 *   - Must contain at least one meaningful vocabulary term
 */
export function isGenuineNote(text: string | null | undefined): string | null {
  if (!text || typeof text !== 'string') {
    return 'Note is required.'
  }
  const t = text.trim()
  if (t.length === 0) {
    return 'Note is required.'
  }
  if (t.length < 20) {
    return 'Note must be at least 20 characters. Provide enough context to be useful in an audit.'
  }

  const words = t.split(/\s+/).filter(w => w.length > 0)
  if (words.length < 4) {
    return 'Note must contain at least 4 words.'
  }
  if (!words.some(w => w.length > 3)) {
    return 'Note must contain at least one substantive word longer than 3 characters.'
  }

  const lower = t.toLowerCase()

  if (BLOCKED_PHRASES.some(p => lower.includes(p))) {
    return 'Note appears generic or placeholder text. Write a substantive reason.'
  }

  const charCounts = lower.split('').reduce((acc: Record<string, number>, c: string) => {
    acc[c] = (acc[c] || 0) + 1
    return acc
  }, {})
  const maxRepeat = Math.max(...(Object.values(charCounts) as number[]))
  if (maxRepeat / t.length > 0.6) {
    return 'Note appears repetitive or filler.'
  }

  const noSpaces = lower.replace(/\s/g, '')
  if (KEYBOARD_RUNS.some(run => noSpaces.includes(run.slice(0, 6)))) {
    return 'Note appears to contain keyboard-mash text.'
  }

  if (!MEANINGFUL_TERMS.some(m => lower.includes(m))) {
    return 'Note must contain context about performance, departure, role, business, or related topics.'
  }

  return null
}
