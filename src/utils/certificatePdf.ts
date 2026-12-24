import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import type { CertificateDocument } from '../api/client'
import { longDay, certificateFileName } from './certificateText'

export { longDay, certificateFileName }

// W4 certificate PDF (Sanmeet, 24 Dec 2026): A4 landscape, the organisation's logo
// (or its name), the holder, the course, the issue date, "Issued by <organisation>"
// (no personal signatory), the certificate number, and a QR code + link to the public
// verify page. Certificates never expire, so no validity line unless one is set.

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
    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(ink)
    doc.text(d.organisation, cx, y + 8, { align: 'center' })
    y += 20
  }

  doc.setFont('helvetica', 'normal'); doc.setFontSize(13); doc.setTextColor(accent)
  doc.setCharSpace(2.2)
  doc.text('CERTIFICATE OF COMPLETION', cx, y + 4, { align: 'center' })
  doc.setCharSpace(0)

  doc.setFontSize(11); doc.setTextColor(muted)
  doc.text('This certifies that', cx, y + 18, { align: 'center' })

  doc.setFont('helvetica', 'bold'); doc.setFontSize(28); doc.setTextColor(ink)
  doc.text(d.holder_name, cx, y + 32, { align: 'center', maxWidth: W - 60 })

  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(muted)
  doc.text('has successfully completed', cx, y + 44, { align: 'center' })

  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(ink)
  const titleLines = doc.splitTextToSize(d.course_title, W - 80) as string[]
  doc.text(titleLines.slice(0, 2), cx, y + 56, { align: 'center' })
  let after = y + 56 + (Math.min(titleLines.length, 2) - 1) * 8
  if (d.duration_hours) {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(muted)
    const hrs = Number(d.duration_hours)
    doc.text(`${hrs} hour${hrs === 1 ? '' : 's'}`, cx, after + 8, { align: 'center' })
  }

  // Footer: issued by, date, number (left) · QR + verify link (right)
  const fy = H - 46
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(muted)
  doc.text('Issued by', 26, fy)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(ink)
  doc.text(d.organisation, 26, fy + 6, { maxWidth: 150 })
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
