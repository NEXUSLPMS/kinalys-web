import { useEffect, useRef, useState } from 'react'
import {
  getStudioCourses, getStudioCategories, createStudioCourse, updateStudioCourse, publishStudioCourse, uploadScormPackage, getCourseSections,
  StudioCourse, StudioCourseInput,
} from '../api/client'
import ScormPlayer, { ScormPlayerHandle, PreviewReport } from '../components/ScormPlayer'
import CourseAssessmentPanel from '../components/pkt/CourseAssessmentPanel'

// Course Studio (W1). For the learning team (L&D / T&D) only -- the API checks
// membership on every call. A course starts as a DRAFT (learners never see it),
// gets content (a SCORM package), has Mandatory set by its author, and is then
// published. W2 will put an approval step in front of Publish. Before that,
// the learning team can PREVIEW every module exactly as learners will see it
// (nothing is saved) and check that it reports completion.

const CATEGORY_SUGGESTIONS = ['Operations', 'Performance', 'Customer Service', 'Quality', 'Analytics', 'Management', 'Strategy', 'HR', 'Soft Skills', 'Compliance']
const MAX_PACKAGE_BYTES = 500 * 1024 * 1024

type Form = {
  title: string
  description: string
  category: string
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  duration_hours: string
  is_mandatory: '' | 'yes' | 'no'
}
const EMPTY: Form = { title: '', description: '', category: '', difficulty: 'beginner', duration_hours: '1', is_mandatory: '' }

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
                    {x.section_type !== 'scorm' ? 'Text section' : r ? (r.wouldComplete ? 'Reported completion' : 'Not complete yet') : 'Not played yet'}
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
              <div className="k-card" style={{ padding: '20px', fontSize: '13px', color: 'var(--k-text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{sec.content}</div>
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
  const [confirmPublish, setConfirmPublish] = useState<string | null>(null)
  const [publishing, setPublishing] = useState<string | null>(null)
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
    const body: StudioCourseInput = {
      title, description: form.description.trim() || null, category: form.category.trim() || null,
      difficulty: form.difficulty, duration_hours: hours, is_mandatory: form.is_mandatory === 'yes',
    }
    setSaving(true); setError(null)
    try {
      if (editing === 'new') {
        const r = await createStudioCourse({ ...body, title, is_mandatory: form.is_mandatory === 'yes' })
        setNotice(`Draft "${r.course.title}" created. Add its SCORM package next, then publish it.`)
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

  async function publish(c: StudioCourse) {
    if (publishing) return
    setPublishing(c.id); setError(null); setNotice(null)
    try {
      await publishStudioCourse(c.id)
      setNotice(`"${c.title}" is published. Learners can now find it in the Course Catalog.`)
      setConfirmPublish(null)
      await load()
    } catch (e: any) {
      setError(errText(e, 'Could not publish the course.'))
    } finally {
      setPublishing(null)
    }
  }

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
            <div className="k-page-sub">Create your organisation&rsquo;s courses. Drafts stay hidden from learners until you publish them.</div>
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
            No courses yet. Start with <strong>New course</strong>, then add its SCORM package.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {courses.map(c => {
              const isDraft = c.status === 'draft'
              const sections = c.section_count ?? 0
              const busy = uploading?.id === c.id
              return (
                <div key={c.id} style={{ background: 'var(--k-bg-surface)', border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-lg)', padding: '16px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--k-text-primary)' }}>{c.title}</span>
                      {isDraft
                        ? <span style={badge('var(--k-warning-text)', 'var(--k-warning-bg)')}>Draft</span>
                        : <span style={badge('var(--k-success-text)', 'var(--k-success-bg)')}>Published</span>}
                      {c.is_mandatory
                        ? <span style={badge('var(--k-danger-text)', 'var(--k-danger-bg)')}>Mandatory</span>
                        : <span style={badge('var(--k-text-muted)', 'var(--k-bg-page)')}>Optional</span>}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>
                      {sections} module{sections === 1 ? '' : 's'}
                      {c.category ? <> &middot; {c.category}</> : null}
                      {' '}&middot; {c.duration_hours} hrs
                      {!isDraft && <> &middot; {c.enrollment_count ?? 0} enrolled</>}
                      {c.created_by_name ? <> &middot; created by {c.created_by_name}</> : null}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => startEdit(c)} disabled={!!editing} style={btn(false, !!editing)}>1. Details</button>
                    {isDraft && (
                      <label style={{ ...btn(false, !!uploading), display: 'inline-block' }}>
                        {busy ? `Uploading\u2026 ${uploading?.pct}%` : '2. Add SCORM package (.zip)'}
                        <input type="file" accept=".zip,application/zip" disabled={!!uploading} style={{ display: 'none' }}
                          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(c, f) }} />
                      </label>
                    )}
                    {sections > 0 && (
                      <button type="button" onClick={() => { setError(null); setNotice(null); setPreviewing(c) }} disabled={previewing?.id === c.id} style={btn(false, previewing?.id === c.id)}>3. Preview</button>
                    )}
                    <button type="button" onClick={() => { setError(null); setNotice(null); setAssessing(c) }} disabled={assessing?.id === c.id} style={btn(false, assessing?.id === c.id)}>4. Assessment (optional)</button>
                    {isDraft && (confirmPublish === c.id ? (
                      <>
                        <span style={{ fontSize: '12px', color: 'var(--k-text-secondary)' }}>
                          Publish as {c.is_mandatory ? 'mandatory' : 'optional'}?
                        </span>
                        <button type="button" onClick={() => publish(c)} disabled={publishing === c.id} style={btn(true, publishing === c.id)}>
                          {publishing === c.id ? 'Publishing\u2026' : 'Yes, publish'}
                        </button>
                        <button type="button" onClick={() => setConfirmPublish(null)} style={btn(false)}>Not yet</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setConfirmPublish(c.id)} disabled={sections === 0}
                        title={sections === 0 ? 'Add content before publishing' : 'Preview it first to check every module completes'} style={btn(true, sections === 0)}>
                        5. Publish
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
