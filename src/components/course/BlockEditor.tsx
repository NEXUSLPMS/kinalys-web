import { useEffect, useState } from 'react'
import {
  CourseBlock, getStudioBlocks, addStudioBlock, updateStudioBlock, removeStudioBlock, reorderStudioBlocks, uploadStudioFile,
} from '../../api/client'
import BlockView from './BlockView'
import { fileSize } from '../../utils/courseContent'

// Course Studio: a draft course's blocks (W2). Text (simple Markdown), a video link,
// or a file (PDF, Word, PowerPoint, Excel, images; 25 MB). SCORM packages are added
// from the course card. Drafts only -- the API refuses changes in review or live.

export const MAX_FILE_BYTES = 25 * 1024 * 1024
export const FILE_ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.webp'
const FILE_RE = /\.(pdf|docx?|pptx?|xlsx?|png|jpe?g|gif|webp)$/i

const input: React.CSSProperties = {
  width: '100%', fontSize: '13px', padding: '8px 12px', borderRadius: 'var(--k-radius-md)',
  border: '1px solid var(--k-border-input)', background: 'var(--k-bg-input)', color: 'var(--k-text-primary)',
  fontFamily: 'var(--k-font-sans)', boxSizing: 'border-box',
}
const small = (primary = false, disabled = false): React.CSSProperties => ({
  padding: '5px 10px', borderRadius: 'var(--k-radius-md)', fontSize: '12px', fontWeight: 600, fontFamily: 'var(--k-font-sans)',
  border: primary ? 'none' : '1px solid var(--k-border-default)', background: primary ? 'var(--k-brand-primary)' : 'var(--k-bg-surface)',
  color: primary ? 'white' : 'var(--k-text-primary)', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1,
})
const TYPE_LABEL: Record<CourseBlock['section_type'], string> = { text: 'Text', video: 'Video', file: 'File', scorm: 'SCORM module' }

type Draft = { kind: 'text' | 'video'; title: string; content: string }

export default function BlockEditor({ courseId, courseTitle, onClose, onChanged }: { courseId: string; courseTitle: string; onClose: () => void; onChanged?: () => void }) {
  const [blocks, setBlocks] = useState<CourseBlock[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState<Draft | null>(null)
  const [editing, setEditing] = useState<{ id: string; title: string; content: string } | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const [upload, setUpload] = useState<number | null>(null)

  async function load() {
    try {
      const r = await getStudioBlocks(courseId)
      setBlocks(r.sections || [])
    } catch (e: any) { setError(e?.response?.data?.message || 'Could not load the blocks.') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [courseId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn: () => Promise<unknown>) {
    if (busy) return
    setBusy(true); setError(null)
    try { await fn(); await load(); onChanged?.() }
    catch (e: any) { setError(e?.response?.data?.message || 'That did not work. Try again.') }
    finally { setBusy(false) }
  }

  function saveNew() {
    if (!adding) return
    if (!adding.title.trim()) { setError('Give the block a title.'); return }
    if (!adding.content.trim()) { setError(adding.kind === 'video' ? 'Paste the video link.' : 'Write the text for this block.'); return }
    run(async () => { await addStudioBlock(courseId, { section_type: adding.kind, title: adding.title.trim(), content: adding.content }); setAdding(null) })
  }
  function saveEdit(b: CourseBlock) {
    if (!editing) return
    const body: { title?: string; content?: string } = {}
    if (editing.title.trim() !== b.title) body.title = editing.title.trim()
    if ((b.section_type === 'text' || b.section_type === 'video') && editing.content !== b.content) body.content = editing.content
    if (!Object.keys(body).length) { setEditing(null); return }
    run(async () => { await updateStudioBlock(courseId, b.id, body); setEditing(null) })
  }
  function move(i: number, dir: -1 | 1) {
    const ids = blocks.map(b => b.id)
    const j = i + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    run(() => reorderStudioBlocks(courseId, ids))
  }
  function pickFile(f: File | undefined) {
    if (!f) return
    setError(null)
    if (!FILE_RE.test(f.name)) { setError('Upload a PDF, Word, PowerPoint or Excel file, or an image (PNG, JPG, GIF, WebP).'); return }
    if (f.size > MAX_FILE_BYTES) { setError('The file is larger than 25 MB.'); return }
    setUpload(0)
    run(() => uploadStudioFile(courseId, f, setUpload)).finally(() => setUpload(null))
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
        <div>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--k-text-primary)' }}>Content: {courseTitle}</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>Learners go through the blocks in this order.</div>
        </div>
        <button type="button" onClick={onClose} style={small()}>Done</button>
      </div>
      {error && <div role="alert" style={{ fontSize: '13px', color: 'var(--k-danger-text)', marginBottom: '10px' }}>{error}</div>}
      {loading ? <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>Loading&hellip;</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
          {blocks.length === 0 && <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>No blocks yet. Add text, a video or a file below.</div>}
          {blocks.map((b, i) => (
            <div key={b.id} style={{ border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-md)', padding: '10px 12px', background: 'var(--k-bg-surface)' }}>
              {editing?.id === b.id ? (
                <div>
                  <input aria-label="Block title" style={{ ...input, marginBottom: '8px' }} maxLength={255} value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} />
                  {b.section_type === 'text' && <textarea aria-label="Block text" style={{ ...input, minHeight: '160px', fontFamily: 'var(--k-font-mono, monospace)' }} value={editing.content} onChange={e => setEditing({ ...editing, content: e.target.value })} />}
                  {b.section_type === 'video' && <input aria-label="Video link" style={input} value={editing.content} onChange={e => setEditing({ ...editing, content: e.target.value })} />}
                  <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                    <button type="button" style={small(true, busy)} disabled={busy} onClick={() => saveEdit(b)}>Save</button>
                    <button type="button" style={small()} onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--k-text-primary)' }}>{i + 1}. {b.title}</div>
                    <div style={{ fontSize: '11px', color: 'var(--k-text-muted)' }}>
                      {TYPE_LABEL[b.section_type]}{b.section_type === 'file' ? ` \u00B7 ${b.file_name} \u00B7 ${fileSize(b.file_bytes)}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" aria-label={`Move ${b.title} up`} style={small(false, busy || i === 0)} disabled={busy || i === 0} onClick={() => move(i, -1)}>&uarr;</button>
                    <button type="button" aria-label={`Move ${b.title} down`} style={small(false, busy || i === blocks.length - 1)} disabled={busy || i === blocks.length - 1} onClick={() => move(i, 1)}>&darr;</button>
                    {b.section_type !== 'scorm' && <button type="button" style={small()} onClick={() => setViewing(viewing === b.id ? null : b.id)}>{viewing === b.id ? 'Hide' : 'View'}</button>}
                    <button type="button" style={small()} onClick={() => setEditing({ id: b.id, title: b.title, content: b.content })}>Edit</button>
                    <button type="button" style={small(false, busy)} disabled={busy} onClick={() => { if (window.confirm(`Remove "${b.title}"?`)) run(() => removeStudioBlock(courseId, b.id)) }}>Remove</button>
                  </div>
                </div>
              )}
              {viewing === b.id && editing?.id !== b.id && <div style={{ marginTop: '10px' }}><BlockView courseId={courseId} block={b} /></div>}
            </div>
          ))}
        </div>
      )}

      {adding ? (
        <div style={{ border: '1px solid var(--k-border-default)', borderRadius: 'var(--k-radius-md)', padding: '12px', background: 'var(--k-bg-page)' }}>
          <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px', color: 'var(--k-text-primary)' }}>New {adding.kind === 'text' ? 'text' : 'video'} block</div>
          <input aria-label="New block title" placeholder="Title" style={{ ...input, marginBottom: '8px' }} maxLength={255} value={adding.title} onChange={e => setAdding({ ...adding, title: e.target.value })} />
          {adding.kind === 'text' ? (
            <>
              <textarea aria-label="New block text" style={{ ...input, minHeight: '160px' }} value={adding.content} onChange={e => setAdding({ ...adding, content: e.target.value })}
                placeholder={'# Heading\nA paragraph with **bold** and *italic* text.\n\n- A bullet\n- Another\n\n[A link](https://example.com)'} />
              <div style={{ fontSize: '11px', color: 'var(--k-text-muted)', marginTop: '4px' }}># heading &middot; **bold** &middot; *italic* &middot; - bullet &middot; 1. numbered &middot; [text](https://link)</div>
            </>
          ) : (
            <input aria-label="New video link" placeholder="https://www.youtube.com/watch?v=..." style={input} value={adding.content} onChange={e => setAdding({ ...adding, content: e.target.value })} />
          )}
          <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
            <button type="button" style={small(true, busy)} disabled={busy} onClick={saveNew}>Add block</button>
            <button type="button" style={small()} onClick={() => setAdding(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" style={small(false, busy)} disabled={busy} onClick={() => setAdding({ kind: 'text', title: '', content: '' })}>+ Text</button>
          <button type="button" style={small(false, busy)} disabled={busy} onClick={() => setAdding({ kind: 'video', title: '', content: '' })}>+ Video link</button>
          <label style={{ ...small(false, busy || upload !== null), display: 'inline-block' }}>
            {upload !== null ? `Uploading\u2026 ${upload}%` : '+ File (PDF, Office, image; 25 MB)'}
            <input type="file" accept={FILE_ACCEPT} disabled={busy || upload !== null} style={{ display: 'none' }}
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; pickFile(f) }} />
          </label>
        </div>
      )}
    </div>
  )
}
