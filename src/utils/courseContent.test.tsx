import { render, screen } from '@testing-library/react'
import { Markdown, videoEmbed, safeHttps } from './courseContent'

test('Markdown: headings, lists, bold, italic and https links; HTML stays text', () => {
  const { container } = render(<Markdown text={'# Title\nSome **bold** and *it*.\n\n- one\n- two\n\n1. first\n\n[ok](https://a.test/x) [bad](javascript:alert(1)) <img src=x onerror=alert(1)>'} />)
  expect(screen.getByRole('heading', { name: 'Title' })).toBeInTheDocument()
  expect(container.querySelector('strong')?.textContent).toBe('bold')
  expect(container.querySelectorAll('ul li')).toHaveLength(2)
  expect(container.querySelectorAll('ol li')).toHaveLength(1)
  expect(screen.getByRole('link', { name: 'ok' })).toHaveAttribute('href', 'https://a.test/x')
  expect(screen.queryByRole('link', { name: 'bad' })).toBeNull()
  expect(container.querySelector('img')).toBeNull()
  expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
})

test('videos: YouTube and Vimeo become embeds; others and non-https do not', () => {
  expect(videoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  expect(videoEmbed('https://youtu.be/dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  expect(videoEmbed('https://vimeo.com/123456789')).toBe('https://player.vimeo.com/video/123456789')
  expect(videoEmbed('https://example.com/v.mp4')).toBeNull()
  expect(videoEmbed('http://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull()
  expect(safeHttps('javascript:alert(1)')).toBeNull()
})
