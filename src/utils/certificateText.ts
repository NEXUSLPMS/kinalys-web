// W4: plain text helpers for certificates (no PDF library, so the public verify page stays small).

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** 'YYYY-MM-DD' -> '2 March 2027' (a calendar day: no timezone shift). */
export function longDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m) return day
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`
}

/** A safe file name: letters, digits, spaces, '.', '_' and '-' only. */
export function certificateFileName(course: string): string {
  const clean = course.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80)
  return `Certificate - ${clean || 'Course'}.pdf`
}

