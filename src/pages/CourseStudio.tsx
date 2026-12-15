import { useEffect, useRef, useState } from 'react'
import {
  getStudioCourses, getStudioCategories, createStudioCourse, updateStudioCourse, submitStudioCourse, withdrawStudioCourse, newStudioVersion,
  uploadScormPackage, getCourseSections, StudioCourse, StudioCourseInput,
} from '../api/client'
import BlockEditor from '../components/course/BlockEditor'
import BlockView from '../components/course/BlockView'
import ScormPlayer, { ScormPlayerHandle, PreviewReport } from '../components/ScormPlayer'
import CourseAssessmentPanel from '../components/pkt/CourseAssessmentPanel'

// Course Studio (W1, W2). For the learning team (L&D / T&D) and named trainers --
// the API checks on every call. A course starts as a DRAFT (learners never see it),
// gets content blocks (text, video, files, SCORM packages), has Mandatory set by its
// author, and is SENT FOR APPROVAL: the author's manager and/or the Head of L&D, as
// the organisation set it up. Approved, it goes live. A live course changes through
// a NEW VERSION, approved the same way; learners finish the version they started.
// Before sending, the author can PREVIEW every block exactly as learners will see it.

const CATEGORY_SUGGESTIONS = ['Operations', 'Performance', 'Customer Service', 'Quality', 'Analytics', 'Management', 'Strategy', 'HR', 'Soft Skills', 'Compliance']
const MAX_PACKAGE_BYTES = 500 * 1024 * 1024

// The course icons (the API accepts these only).
export const COURSE_ICONS = [
  '\u{1F4D8}', '\u{1F4D7}', '\u{1F4D9}', '\u{1F4D5}', '\u{1F393}', '\u{1F4BC}', '\u{1F4CA}', '\u{1F4C8}',
  '\u{1F6E1}\u{FE0F}', '\u{1F9EF}', '\u{1F4DE}', '\u{1F4AC}', '\u{1F9E0}', '\u{1F91D}', '\u{2696}\u{FE0F}', '\u{1F4BB}',
  '\u{1F3AF}', '\u{2B50}', '\u{1F3C6}', '\u{1F6A6}',
]
const STAGE_LABEL = { manager: 'reporting manager', ld_head: 'L&D' } as const

type Form = {
  icon: string
  title: string
  description: string
  category: string
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  duration_hours: string
  is_mandatory: '' | 'yes' | 'no'
}
const EMPTY: Form = { icon: COURSE_ICONS[0], title: '', description: '', category: '', difficulty: 'beginner', duration_hours: '1', is_mandatory: '' }

const input: React.CSSProperties = {
  width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)',
  border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)',
  fontFamily: 'var(--k-font-sans)', boxSizing: 'border-box',
}
const label: React.CSSProperties = { display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--k-text-secondary)', marginBottom: '6px' }
const btn = (primary: boolean, disabled = false): React.CSSProperties => ({
  padding: '7px 14px', borderRadius: 'var(--k-radius-md)', fontSize: '12px', fontWeight: 700, fontFamily: 'var(--k-font-sans)',
  border: primary ? 'none' : '1px solid var(--k-border-default)',
  background: primary ? 'var(--k-brand-primary)' : 'var(--k-bg-surface)',
  color: primary ? 'white' : 'var(--k-text-primary)',
  cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1,
})
const badge = (color: string, bg: string): React.CSSProperties => ({ fontSize: '11px', fontWeight: 700, color, background: bg, padding: '2px 8px', borderRadius: '8px' })

function errText(e: any, fallback: string) {
  return e?.response?.data?.message || fallback
}

function yesNo(v: string | null) { return v ? v : '\u2014' }

function CoursePreview({ course, onClose }: { course: StudioCourse; onClose: () => void }) {
  const [sections, setSections] = useState<any[]>([])
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reports, setReports] = useState<Record<string, PreviewReport>>({})
  const player = useRef<ScormPlayerHandle | null>(null)

  useEffect(() => {
    getCourseSections(course.id)
      .then(d => setSections(d.sections || []))
      .catch((e: any) => setError(e?.response?.data?.message || 'Could not open this course.'))
      .finally(() => setLoading(false))
  }, [course.id])

  function leave(next: () => void) {
    if (sections[active]?.section_type === 'scorm' && player.current) player.current.exit(next)
    else next()
  }

  const sec = sections[active]
  const rep = sec ? reports[sec.id] : undefined
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
        <div>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--k-text-primary)' }}>Preview: {course.title}</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Plays exactly as learners will see it. Nothing is saved: no progress, completion or certificate.</div>
        </div>
        <button type="button" onClick={() => leave(onClose)} style={btn(false)}>Close preview</button>
      </div>
      {error && <div role="alert" style={{ fontSize: '13px', color: 'var(--k-danger-text)', marginBottom: '12px' }}>{error}</div>}
      {loading ? (
        <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Opening&hellip;</div>
      ) : sections.length === 0 ? (
        <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>This course has no content yet.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {sections.map((x, i) => {
              const r = reports[x.id]
              return (
                <button key={x.id} type="button" onClick={() => i !== active && leave(() => setActive(i))}
                  style={{ textAlign: 'left', padding: '8px 10px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: i === active ? 'var(--k-brand-faint)' : 'var(--k-bg-surface)', color: 'var(--k-text-primary)', fontSize: '12px', fontFamily: 'var(--k-font-sans)', cursor: 'pointer' }}>
                  <div style={{ fontWeight: 600 }}>{i + 1}. {x.title}</div>
                  <div style={{ fontSize: '11px', color: r ? (r.wouldComplete ? 'var(--k-success-text)' : 'var(--k-warning-text)') : 'var(--k-text-muted)' }}>
                    {x.section_type !== 'scorm' ? ({ text: 'Text', video: 'Video', file: 'File' } as Record<string, string>)[x.section_type] || 'Text' : r ? (r.wouldComplete ? 'Reported completion' : 'Not complete yet') : 'Not played yet'}
                  </div>
                </button>
              )
            })}
          </div>
          <div>
            {sec.section_type === 'scorm' ? (
              <>
                <ScormPlayer
                  key={sec.id}
                  ref={player}
                  sectionId={sec.id}
                  title={sec.title}
                  preview={{ courseId: course.id, onReport: (r) => setReports(prev => ({ ...prev, [sec.id]: r })) }}
                />
                <div style={{ marginTop: '10px', padding: '10px 12px', borderRadius: 'var(--k-radius-md)', border: '1px solid var(--k-border-default)', background: 'var(--k-bg-surface)', fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                  {rep ? (
                    <>
                      <strong style={{ color: rep.wouldComplete ? 'var(--k-success-text)' : 'var(--k-warning-text)' }}>
                        {rep.wouldComplete ? 'This module would complete for a learner.' : 'Not complete yet for a learner.'}
                      </strong>
                      {' '}Reported: completion {yesNo(rep.completion)} &middot; result {yesNo(rep.success)} &middot; score {yesNo(rep.score)}{rep.finished ? ' \u00b7 module closed' : ''}
                    </>
                  ) : (
                    <>Play the module to the end. Kinalys shows here what it reported, so you can check it completes before you publish.</>
                  )}
                </div>
              </>
            ) : (
              <div className="k-card" style={{ padding: '20px' }}><BlockView courseId={course.id} block={sec} /></div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function CourseStudio() {
  const [courses, setCourses] = useState<StudioCourse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<{ id: string; pct: number } | null>(null)
  const [confirmSubmit, setConfirmSubmit] = useState<string | null>(null)
  const [acting, setActing] = useState<string | null>(null)
  const [blocksOf, setBlocksOf] = useState<StudioCourse | null>(null)
  const [previewing, setPreviewing] = useState<StudioCourse | null>(null)
  const [assessing, setAssessing] = useState<StudioCourse | null>(null)
  const [orgCategories, setOrgCategories] = useState<string[]>([])
  const [newCategory, setNewCategory] = useState(false)

  async function load() {
    try {
      const r = await getStudioCourses()
      setCourses(r.courses || [])
      // Categories this organisation already uses: one typed once is offered next time.
      getStudioCategories().then((c) => setOrgCategories(c.categories || [])).catch(() => {})
    } catch (e: any) {
      setError(e?.response?.status === 403
        ? 'Course Studio is for your Learning & Development / Training & Development team. Ask your HR admin for access.'
        : errText(e, 'Could not load your courses.'))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  function startNew() {
    setForm(EMPTY); setNewCategory(false); setEditing('new'); setError(null); setNotice(null)
  }
  function startEdit(c: StudioCourse) {
    setForm({
      icon: c.thumbnail_emoji && COURSE_ICONS.includes(c.thumbnail_emoji) ? c.thumbnail_emoji : COURSE_ICONS[0],
      title: c.title, description: c.description || '', category: c.category || '', difficulty: c.difficulty || 'beginner',
      duration_hours: String(c.duration_hours ?? 1), is_mandatory: c.is_mandatory ? 'yes' : 'no',
    })
    setNewCategory(false); setEditing(c.id); setError(null); setNotice(null)
  }

  async function save() {
    if (saving) return
    const title = form.title.trim()
    if (!title) { setError('Give the course a title.'); return }
    if (!form.is_mandatory) { setError('Choose whether the course is mandatory or optional.'); return }
    const hours = Number(form.duration_hours)
    if (!(hours >= 0.1 && hours <= 9999.9)) { setError('Duration must be between 0.1 and 9999.9 hours.'); return }
    const editingLive = courses.find(c => c.id === editing)?.status === 'published'
    // A live course: only Mandatory changes here; everything else through a new version.
    const body: StudioCourseInput = editingLive ? { is_mandatory: form.is_mandatory === 'yes' } : {
      title, description: form.description.trim() || null, category: form.category.trim() || null,
      difficulty: form.difficulty, duration_hours: hours, is_mandatory: form.is_mandatory === 'yes', thumbnail_emoji: form.icon,
    }
    setSaving(true); setError(null)
    try {
      if (editing === 'new') {
        const r = await createStudioCourse({ ...body, title, is_mandatory: form.is_mandatory === 'yes' })
        setNotice(`Draft "${r.course.title}" created. Add its content next, then send it for approval.`)
      } else if (editing) {
        const r = await updateStudioCourse(editing, body)
        setNotice(`Saved "${r.course.title}".`)
      }
      setEditing(null)
      await load()
    } catch (e: any) {
      setError(errText(e, 'Could not save the course.'))
    } finally {
      setSaving(false)
    }
  }

  async function upload(c: StudioCourse, file: File | undefined) {
    if (!file) return
    setError(null); setNotice(null)
    if (!/\.zip$/i.test(file.name)) { setError('Choose the SCORM package as a .zip file.'); return }
    if (file.size > MAX_PACKAGE_BYTES) { setError('The package is larger than 500 MB.'); return }
    setUploading({ id: c.id, pct: 0 })
    try {
      const r = await uploadScormPackage(c.id, file, (pct) => setUploading({ id: c.id, pct }))
      const n = r.package?.sco_count ?? 0
      setNotice(`Added ${n} interactive module${n === 1 ? '' : 's'} (SCORM ${r.package?.version}) to "${c.title}".`)
      await load()
    } catch (e: any) {
      setError(errText(e, 'The package could not be added.'))
    } finally {
      setUploading(null)
    }
  }

  async function act(c: StudioCourse, fn: () => Promise<string>) {
    if (acting) return
    setActing(c.id); setError(null); setNotice(null)
    try {
      setNotice(await fn())
      setConfirmSubmit(null)
      await load()
    } catch (e: any) {
      setError(errText(e, 'That did not work. Try again.'))
    } finally {
      setActing(null)
    }
  }
  const submit = (c: StudioCourse) => act(c, async () => {
    const r = await submitStudioCourse(c.id)
    return r.published
      ? `"${c.title}" is live. Learners can now find it in the Course Catalog.`
      : `"${c.title}" was sent for approval. You will be told when it is approved or sent back.`
  })
  const withdraw = (c: StudioCourse) => act(c, async () => {
    await withdrawStudioCourse(c.id)
    return `"${c.title}" is a draft again. Make your changes and send it again.`
  })
  const startVersion = (c: StudioCourse) => act(c, async () => {
    const r = await newStudioVersion(c.id)
    return `Version ${r.course.version_no} of "${c.title}" is a draft. The live course keeps running until the new version is approved.`
  })

  const liveEdit = !!editing && editing !== 'new' && courses.find(c => c.id === editing)?.status === 'published'

  // The organisation's own categories first-class; the starter list fills gaps.
  const categoryOptions = Array.from(new Map([...orgCategories, ...CATEGORY_SUGGESTIONS]
    .map(c => [c.trim().toLowerCase(), c.trim()] as [string, string])).values())
    .sort((a, b) => a.localeCompare(b))

  return (
    <div style={{ height: '100%', overflowY: 'auto' }}>
      <div className="k-page">
        <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' }}>
          <div>
            <div className="k-page-title">Course Studio</div>
            <div className="k-page-sub">Create your organisation&rsquo;s courses. Drafts stay hidden from learners until they are approved.</div>
          </div>
          {!editing && <button type="button" onClick={startNew} style={btn(true)}>New course</button>}
        </div>

        {error && (
          <div role="alert" style={{ background: 'var(--k-danger-bg)', border: '1px solid var(--k-danger-border)', borderRadius: 'var(--k-radius-md)', padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: 'var(--k-danger-text)', display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <span>{error}</span>
            <button type="button" aria-label="Dismiss" onClick={() => setError(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--k-danger-text)', fontWeight: 700 }}>&times;</button>
          </div>
        )}
        {notice && (
          <div style={{ background: 'var(--k-success-bg)', border: '1px solid var(--k-success-border)', borderRadius: 'var(--k-radius-md)', padding: '12px 16px', marginBottom: '20px', fontSize: '13px', color: 'var(--k-success-text)', fontWeight: 600 }}>
            {notice}
          </div>
        )}

        {assessing && (
          <div style={{ background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', padding: '20px', marginBottom: '24px' }}>
            <CourseAssessmentPanel courseId={assessing.id} courseTitle={assessing.title} onClose={() => setAssessing(null)} />
          </div>
        )}

        {blocksOf && (
          <div style={{ background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', padding: '20px', marginBottom: '24px' }}>
            <BlockEditor courseId={blocksOf.id} courseTitle={blocksOf.title} onClose={() => { setBlocksOf(null); load() }} />
          </div>
        )}

        {previewing && (
          <div style={{ background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', padding: '20px', marginBottom: '24px' }}>
            <CoursePreview course={previewing} onClose={() => setPreviewing(null)} />
          </div>
        )}

        {editing && (
          <div style={{ background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', padding: '20px', marginBottom: '24px', maxWidth: '720px' }}>
            <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--k-text-primary)', marginBottom: '16px' }}>
              {editing === 'new' ? 'New course (draft)' : 'Course details'}
            </div>
            {liveEdit && (
              <div style={{ fontSize: '12px', color: 'var(--k-text-secondary)', marginBottom: '14px' }}>
                This course is live: only Mandatory can change here. Start a new version to change anything else.
              </div>
            )}
            <fieldset disabled={liveEdit} style={{ border: 'none', padding: 0, margin: 0 }}>
            <div style={{ marginBottom: '14px' }}>
              <div style={label} id="cs-icon-label">Icon</div>
              <div role="radiogroup" aria-labelledby="cs-icon-label" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {COURSE_ICONS.map(ic => (
                  <button key={ic} type="button" role="radio" aria-checked={form.icon === ic} aria-label={`Icon ${ic}`} onClick={() => setForm({ ...form, icon: ic })}
                    style={{ fontSize: '20px', width: '38px', height: '38px', borderRadius: 'var(--k-radius-md)', cursor: 'pointer',
                      border: form.icon === ic ? '2px solid var(--k-brand-primary)' : '1px solid var(--k-border-default)', background: form.icon === ic ? 'var(--k-brand-faint)' : 'var(--k-bg-surface)' }}>
                    {ic}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ marginBottom: '14px' }}>
              <label htmlFor="cs-title" style={label}>Title</label>
              <input id="cs-title" style={input} maxLength={255} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div style={{ marginBottom: '14px' }}>
              <label htmlFor="cs-desc" style={label}>Description</label>
              <textarea id="cs-desc" style={{ ...input, minHeight: '80px', resize: 'vertical' }} maxLength={5000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '14px' }}>
              <div>
                <label htmlFor="cs-cat" style={label}>Category</label>
                {newCategory || (form.category && !categoryOptions.some(c => c.toLowerCase() === form.category.trim().toLowerCase())) ? (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input id="cs-cat" style={input} maxLength={100} autoFocus={newCategory} placeholder="New category name" value={form.category}
                      onChange={e => setForm({ ...form, category: e.target.value })} />
                    <button type="button" style={btn(false)} onClick={() => { setNewCategory(false); setForm({ ...form, category: '' }) }}>Pick</button>
                  </div>
                ) : (
                  <select id="cs-cat" style={input} value={categoryOptions.find(c => c.toLowerCase() === form.category.trim().toLowerCase()) ?? ''}
                    onChange={e => { if (e.target.value === '__new') { setNewCategory(true); setForm({ ...form, category: '' }) } else setForm({ ...form, category: e.target.value }) }}>
                    <option value="">No category</option>
                    {categoryOptions.map(c => <option key={c} value={c}>{c}</option>)}
                    <option value="__new">+ New category&hellip;</option>
                  </select>
                )}
              </div>
              <div>
                <label htmlFor="cs-level" style={label}>Level</label>
                <select id="cs-level" style={input} value={form.difficulty} onChange={e => setForm({ ...form, difficulty: e.target.value as Form['difficulty'] })}>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div>
                <label htmlFor="cs-hours" style={label}>Duration (hours)</label>
                <input id="cs-hours" type="number" min={0.1} max={9999.9} step={0.1} style={input} value={form.duration_hours} onChange={e => setForm({ ...form, duration_hours: e.target.value })} />
              </div>
            </div>
            </fieldset>
            <fieldset style={{ border: 'none', padding: 0, margin: '0 0 18px' }}>
              <legend style={label}>Is this course mandatory for learners?</legend>
              <div style={{ display: 'flex', gap: '20px', fontSize: '13px', color: 'var(--k-text-primary)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input type="radio" name="cs-mandatory" checked={form.is_mandatory === 'yes'} onChange={() => setForm({ ...form, is_mandatory: 'yes' })} /> Mandatory
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input type="radio" name="cs-mandatory" checked={form.is_mandatory === 'no'} onChange={() => setForm({ ...form, is_mandatory: 'no' })} /> Optional
                </label>
              </div>
            </fieldset>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" onClick={save} disabled={saving} style={btn(true, saving)}>{saving ? 'Saving\u2026' : editing === 'new' ? 'Create draft' : 'Save'}</button>
              <button type="button" onClick={() => { setEditing(null); setError(null) }} disabled={saving} style={btn(false, saving)}>Cancel</button>
            </div>
          </div>
        )}

        {loading ? (
          <div style={{ fontSize: '14px', color: 'var(--k-text-muted)' }}>Loading courses&hellip;</div>
        ) : courses.length === 0 && !error ? (
          <div style={{ textAlign: 'center', padding: '48px', color: 'var(--k-text-muted)', fontSize: '14px' }}>
            No courses yet. Start with <strong>New course</strong>, then add its content.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {courses.filter(c => c.status !== 'retired').map(c => {
              const isDraft = c.status === 'draft'
              const inReview = c.status === 'in_review'
              const live = c.status === 'published'
              const sections = c.section_count ?? 0
              const busy = uploading?.id === c.id
              const v = (c.version_no ?? 1) > 1 ? c.version_no : null
              return (
                <div key={c.id} style={{ background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', padding: '16px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <span aria-hidden="true" style={{ fontSize: '18px' }}>{c.thumbnail_emoji || COURSE_ICONS[0]}</span>
                      <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{c.title}</span>
                      {v && <span style={badge('var(--k-text-secondary)', 'var(--k-bg-page)')}>Version {v}</span>}
                      {isDraft && <span style={badge('var(--k-warning-text)', 'var(--k-warning-bg)')}>Draft</span>}
                      {inReview && <span style={badge('var(--k-info-text, var(--k-brand-primary))', 'var(--k-brand-faint)')}>Waiting for approval</span>}
                      {live && <span style={badge('var(--k-success-text)', 'var(--k-success-bg)')}>Live</span>}
                      {c.is_mandatory
                        ? <span style={badge('var(--k-danger-text)', 'var(--k-danger-bg)')}>Mandatory</span>
                        : <span style={badge('var(--k-text-muted)', 'var(--k-bg-page)')}>Optional</span>}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>
                      {sections} block{sections === 1 ? '' : 's'}
                      {c.category ? <> &middot; {c.category}</> : null}
                      {' '}&middot; {c.duration_hours} hrs
                      {live && <> &middot; {c.enrollment_count ?? 0} enrolled</>}
                      {c.created_by_name ? <> &middot; created by {c.created_by_name}</> : null}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {!inReview && <button type="button" onClick={() => startEdit(c)} disabled={!!editing} style={btn(false, !!editing)}>Details</button>}
                    {isDraft && <button type="button" onClick={() => { setError(null); setNotice(null); setBlocksOf(c) }} disabled={blocksOf?.id === c.id} style={btn(false, blocksOf?.id === c.id)}>Content</button>}
                    {isDraft && (
                      <label style={{ ...btn(false, !!uploading), display: 'inline-block' }}>
                        {busy ? `Uploading\u2026 ${uploading?.pct}%` : 'Add SCORM package (.zip)'}
                        <input type="file" accept=".zip,application/zip" disabled={!!uploading} style={{ display: 'none' }}
                          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(c, f) }} />
                      </label>
                    )}
                    {sections > 0 && (
                      <button type="button" onClick={() => { setError(null); setNotice(null); setPreviewing(c) }} disabled={previewing?.id === c.id} style={btn(false, previewing?.id === c.id)}>Preview</button>
                    )}
                    {isDraft && <button type="button" onClick={() => { setError(null); setNotice(null); setAssessing(c) }} disabled={assessing?.id === c.id} style={btn(false, assessing?.id === c.id)}>Assessment (optional)</button>}
                    {inReview && <button type="button" onClick={() => withdraw(c)} disabled={acting === c.id} style={btn(false, acting === c.id)}>Withdraw to change it</button>}
                    {live && (c.open_version_id
                      ? <span style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>A new version is in progress</span>
                      : <button type="button" onClick={() => startVersion(c)} disabled={acting === c.id} style={btn(false, acting === c.id)}>New version</button>)}
                    {isDraft && (confirmSubmit === c.id ? (
                      <>
                        <span style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                          Send for approval as {c.is_mandatory ? 'mandatory' : 'optional'}?
                        </span>
                        <button type="button" onClick={() => submit(c)} disabled={acting === c.id} style={btn(true, acting === c.id)}>
                          {acting === c.id ? 'Sending\u2026' : 'Yes, send'}
                        </button>
                        <button type="button" onClick={() => setConfirmSubmit(null)} style={btn(false)}>Not yet</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setConfirmSubmit(c.id)} disabled={sections === 0}
                        title={sections === 0 ? 'Add content first' : 'Preview it first to check every block'} style={btn(true, sections === 0)}>
                        Send for approval
                      </button>
                    ))}
                  </div>
                  </div>
                  {inReview && (
                    <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                      Waiting for {c.review_approver_name || 'the approver'}{c.review_stage ? ` (${STAGE_LABEL[c.review_stage]})` : ''}
                      {c.review_since ? <> since {new Date(c.review_since).toLocaleDateString()}</> : null}. It cannot be changed while it waits.
                    </div>
                  )}
                  {isDraft && c.returned_reason && (
                    <div role="note" style={{ marginTop: '10px', padding: '10px 12px', borderRadius: 'var(--k-radius-md)', background: 'var(--k-warning-bg)', border: '1px solid var(--k-warning-border, var(--k-border-default))', fontSize: '12px', color: 'var(--k-text-primary)' }}>
                      <strong>Sent back{c.returned_by_name ? ` by ${c.returned_by_name}` : ''}:</strong> {c.returned_reason}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
