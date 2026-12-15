import React from 'react'

// W2 course blocks, rendered safely: Markdown becomes React elements (never HTML
// strings, never dangerouslySetInnerHTML); links must be https.

// The supported Markdown: # / ## / ### headings, "- " or "* " bullets, "1. " numbers,
// blank-line paragraphs, **bold**, *italic*, [text](https://link).
export function inline(text: string, keyBase = 'i'): React.ReactNode[] {
  const out: React.ReactNode[] = []
  const re = /(\*\*([^*]+)\*\*)|(\*([^*]+)\*)|(\[([^\]]+)\]\(([^)\s]+)\))/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    if (m[2] !== undefined) out.push(<strong key={`${keyBase}-${k++}`}>{m[2]}</strong>)
    else if (m[4] !== undefined) out.push(<em key={`${keyBase}-${k++}`}>{m[4]}</em>)
    else {
      const href = safeHttps(m[7])
      out.push(href
        ? <a key={`${keyBase}-${k++}`} href={href} target="_blank" rel="noopener noreferrer">{m[6]}</a>
        : m[0])
    }
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function safeHttps(raw: string): string | null {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null
  } catch { return null }
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: React.ReactNode[] = []
  let i = 0
  let k = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const h = /^(#{1,3})\s+(.*)$/.exec(line)
    if (h) {
      const level = h[1].length
      const style: React.CSSProperties = { fontSize: level === 1 ? '20px' : level === 2 ? '17px' : '15px', fontWeight: 700, margin: '18px 0 8px', color: 'var(--k-text-primary)' }
      const Tag = (`h${level + 2}`) as 'h3' | 'h4' | 'h5'
      blocks.push(<Tag key={k++} style={style}>{inline(h[2], `h${k}`)}</Tag>)
      i++; continue
    }
    if (/^\s*([-*])\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*([-*])\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, '')); i++ }
      const key = k++
      blocks.push(<ul key={key} style={{ margin: '8px 0 12px', paddingLeft: '22px' }}>{items.map((t, j) => <li key={j}>{inline(t, `u${key}-${j}`)}</li>)}</ul>)
      continue
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i++ }
      const key = k++
      blocks.push(<ol key={key} style={{ margin: '8px 0 12px', paddingLeft: '22px' }}>{items.map((t, j) => <li key={j}>{inline(t, `o${key}-${j}`)}</li>)}</ol>)
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#{1,3})\s+/.test(lines[i]) && !/^\s*([-*]|\d+[.)])\s+/.test(lines[i])) { para.push(lines[i]); i++ }
    const key = k++
    blocks.push(<p key={key} style={{ margin: '0 0 12px' }}>{para.map((p, j) => <React.Fragment key={j}>{j > 0 && <br />}{inline(p, `p${key}-${j}`)}</React.Fragment>)}</p>)
  }
  return <div style={{ fontSize: '14px', lineHeight: 1.75, color: 'var(--k-text-secondary)' }}>{blocks}</div>
}

// YouTube and Vimeo play in the course; any other https link opens in a new tab.
export function videoEmbed(raw: string): string | null {
  const url = safeHttps(raw)
  if (!url) return null
  const u = new URL(url)
  const host = u.hostname.replace(/^www\./, '').replace(/^m\./, '')
  let id: string | null = null
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.pathname === '/watch' ? u.searchParams.get('v') : (/^\/(embed|shorts|live)\/([^/?]+)/.exec(u.pathname)?.[2] ?? null)
  } else if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0] || null
  if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const v = /(\d{5,12})/.exec(u.pathname)?.[1]
    if (v) return `https://player.vimeo.com/video/${v}`
  }
  return null
}

export function fileSize(bytes: number | null | undefined): string {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
