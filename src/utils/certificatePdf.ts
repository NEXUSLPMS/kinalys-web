import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import type { CertificateDocument } from '../api/client'
import { longDay, certificateFileName } from './certificateText'

export { longDay, certificateFileName }

// W4 certificate PDF (Sanmeet, 24 Dec 2026): A4 landscape, the organisation's logo
// (or its name), the holder, the course, the issue date, "Issued by <organisation>"
// (no personal signatory), the certificate number, and a QR code + link to the public
// verify page. Certificates never expire, so no validity line unless one is set.

// Text the PDF's built-in font (Helvetica, Latin-1) can show is written as PDF text.
// Anything else (Devanagari, Tamil, Bengali, other scripts, accents beyond Latin-1) is
// drawn by the browser on a canvas, which shapes it correctly with the device's fonts,
// and placed as a 300 dpi image: jsPDF cannot shape Indic scripts even with a font.
export function needsImage(text: string): boolean {
  for (const ch of text) if ((ch.codePointAt(0) ?? 0) > 0xff) return true
  return false
}

const PX_PER_MM = 300 / 25.4
const PT_TO_MM = 0.3528
const FONT_STACK = '"Noto Sans", "Nirmala UI", "Kohinoor Devanagari", "Tamil MN", "Mangal", "Latha", "Segoe UI", Arial, sans-serif'

interface TextOpts { size: number; bold?: boolean; color: string; align?: 'left' | 'center' | 'right'; maxWidth: number }

/** Draw one line at baseline y; returns false if the canvas is unavailable. */
function drawAsImage(doc: jsPDF, text: string, x: number, y: number, o: TextOpts): boolean {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  let px = o.size * PT_TO_MM * PX_PER_MM
  const font = () => `${o.bold ? 'bold ' : ''}${px}px ${FONT_STACK}`
  ctx.font = font()
  const maxPx = o.maxWidth * PX_PER_MM
  // Shrink to fit one line (never below 60% of the size).
  let w = ctx.measureText(text).width
  if (w > maxPx) { px = Math.max(px * 0.6, px * (maxPx / w)); ctx.font = font(); w = Math.min(ctx.measureText(text).width, maxPx) }
  const h = px * 1.45
  canvas.width = Math.max(1, Math.ceil(w + px * 0.2))
  canvas.height = Math.ceil(h)
  ctx.font = font()
  ctx.fillStyle = o.color
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, px * 0.1, px * 1.05, maxPx)
  const wMm = canvas.width / PX_PER_MM, hMm = canvas.height / PX_PER_MM
  const left = o.align === 'center' ? x - wMm / 2 : o.align === 'right' ? x - wMm : x
  doc.addImage(canvas.toDataURL('image/png'), 'PNG', left, y - (px * 1.05) / PX_PER_MM, wMm, hMm)
  return true
}

function drawText(doc: jsPDF, text: string, x: number, y: number, o: TextOpts): void {
  if (needsImage(text) && drawAsImage(doc, text, x, y, o)) return
  doc.setFont('helvetica', o.bold ? 'bold' : 'normal'); doc.setFontSize(o.size); doc.setTextColor(o.color)
  doc.text(text, x, y, { align: o.align ?? 'left', maxWidth: o.maxWidth })
}

export async function buildCertificatePdf(d: CertificateDocument): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const W = 297, H = 210, cx = W / 2
  const ink = '#1f2937', muted = '#6b7280', accent = '#0f766e'

  // Frame
  doc.setDrawColor(accent); doc.setLineWidth(1.2); doc.rect(10, 10, W - 20, H - 20)
  doc.setLineWidth(0.3); doc.rect(14, 14, W - 28, H - 28)

  // Logo, else the organisation's name
  let y = 30
  if (d.logo) {
    const src = `data:${d.logo.mime};base64,${d.logo.data}`
    const props = doc.getImageProperties(src)
    const maxW = 60, maxH = 22
    const scale = Math.min(maxW / props.width, maxH / props.height)
    const w = props.width * scale, h = props.height * scale
    doc.addImage(src, d.logo.mime === 'image/png' ? 'PNG' : 'JPEG', cx - w / 2, y, w, h)
    y += h + 10
  } else {
    drawText(doc, d.organisation, cx, y + 8, { size: 18, bold: true, color: ink, align: 'center', maxWidth: W - 60 })
    y += 20
  }

  doc.setFont('helvetica', 'normal'); doc.setFontSize(13); doc.setTextColor(accent)
  // jsPDF's centring ignores letter spacing, so centre by the spaced width.
  const heading = 'CERTIFICATE OF COMPLETION', spacing = 2.2
  const headingW = doc.getTextWidth(heading) + spacing * (heading.length - 1)
  doc.setCharSpace(spacing)
  doc.text(heading, cx - headingW / 2, y + 4)
  doc.setCharSpace(0)

  doc.setFontSize(11); doc.setTextColor(muted)
  doc.text('This certifies that', cx, y + 18, { align: 'center' })

  drawText(doc, d.holder_name, cx, y + 32, { size: 28, bold: true, color: ink, align: 'center', maxWidth: W - 60 })

  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(muted)
  doc.text('has successfully completed', cx, y + 44, { align: 'center' })

  let after = y + 56
  if (needsImage(d.course_title)) {
    drawText(doc, d.course_title, cx, y + 56, { size: 18, bold: true, color: ink, align: 'center', maxWidth: W - 80 })
  } else {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(ink)
    const titleLines = doc.splitTextToSize(d.course_title, W - 80) as string[]
    doc.text(titleLines.slice(0, 2), cx, y + 56, { align: 'center' })
    after = y + 56 + (Math.min(titleLines.length, 2) - 1) * 8
  }
  if (d.duration_hours) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(muted)
    const hrs = Number(d.duration_hours)
    doc.text(`${hrs} hour${hrs === 1 ? '' : 's'}`, cx, after + 8, { align: 'center' })
  }

  // Footer: issued by, date, number (left) · QR + verify link (right)
  const fy = H - 46
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(muted)
  doc.text('Issued by', 26, fy)
  drawText(doc, d.organisation, 26, fy + 6, { size: 12, bold: true, color: ink, align: 'left', maxWidth: 150 })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(muted)
  doc.text(`Date of issue: ${longDay(d.issued_on)}`, 26, fy + 14)
  if (d.valid_until) doc.text(`Valid until: ${longDay(d.valid_until)}`, 26, fy + 20)
  doc.setFontSize(8)
  doc.text(`Certificate no. ${d.certificate_number}`, 26, fy + (d.valid_until ? 26 : 20))

  const qr = await QRCode.toDataURL(d.verify_url, { errorCorrectionLevel: 'M', margin: 0, width: 240 })
  const q = 26
  doc.addImage(qr, 'PNG', W - 26 - q, fy - 6, q, q)
  doc.setFontSize(7); doc.setTextColor(muted)
  doc.text('Scan or visit to verify', W - 26 - q / 2, fy + q - 2, { align: 'center' })
  doc.text(d.verify_url, W - 26, fy + q + 2, { align: 'right' })

  return doc
}

export async function downloadCertificatePdf(d: CertificateDocument): Promise<void> {
  const doc = await buildCertificatePdf(d)
  doc.save(certificateFileName(d.course_title))
}
