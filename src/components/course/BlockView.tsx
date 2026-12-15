import { useState } from 'react'
import { CourseBlock, getBlockFile } from '../../api/client'
import { Markdown, videoEmbed, safeHttps, fileSize } from '../../utils/courseContent'

// One text, video or file block as learners (and approvers) see it (W2).
// SCORM blocks are played by ScormPlayer, not here.
export default function BlockView({ courseId, block }: { courseId: string; block: CourseBlock }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function openFile() {
    if (busy) return
    setBusy(true); setError(null)
    try {
      const blob = await getBlockFile(courseId, block.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.rel = 'noopener'
      const viewable = block.file_mime === 'application/pdf' || String(block.file_mime || '').startsWith('image/')
      if (viewable) a.target = '_blank'
      else a.download = block.file_name || 'file'
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (e: any) {
      setError(e?.response?.status === 404 ? 'This file is not available.' : 'Could not open the file. Try again.')
    } finally { setBusy(false) }
  }

  if (block.section_type === 'text') return <Markdown text={block.content} />

  if (block.section_type === 'video') {
    const embed = videoEmbed(block.content)
    const link = safeHttps(block.content)
    return embed ? (
      <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: 'var(--k-radius-md)', overflow: 'hidden', background: '#000' }}>
        <iframe title={block.title} src={embed} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
      </div>
    ) : link ? (
      <a href={link} target="_blank" rel="noopener noreferrer" className="k-btn k-btn-primary" style={{ fontSize: '13px' }}>Watch the video (opens in a new tab)</a>
    ) : <div style={{ fontSize: '13px', color: 'var(--k-text-muted)' }}>This video link is not valid.</div>
  }

  if (block.section_type === 'file') {
    return (
      <div className="k-card" style={{ padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--k-text-primary)' }}>{block.file_name}</div>
          <div style={{ fontSize: '12px', color: 'var(--k-text-muted)' }}>{fileSize(block.file_bytes)}</div>
        </div>
        <button type="button" className="k-btn k-btn-primary" onClick={openFile} disabled={busy} style={{ fontSize: '13px' }}>
          {busy ? 'Opening\u2026' : 'Open file'}
        </button>
        {error && <div role="alert" style={{ width: '100%', fontSize: '12px', color: 'var(--k-danger-text)' }}>{error}</div>}
      </div>
    )
  }
  return null
}
