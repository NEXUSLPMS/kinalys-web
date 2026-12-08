import { apiClient, uploadScormPackage } from './client'

// Goes through the real Axios client (only the network adapter is replaced),
// so the default JSON header cannot silently turn the file into JSON again.
test('SCORM upload is sent as multipart form data, not JSON', async () => {
  let seen: any = null
  const original = apiClient.defaults.adapter
  apiClient.defaults.adapter = async (config: any) => {
    seen = config
    return { data: { package: { sco_count: 1, version: '1.2' } }, status: 201, statusText: 'Created', headers: {}, config }
  }
  try {
    const file = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], 'pkg.zip', { type: 'application/zip' })
    const out = await uploadScormPackage('c1', file)
    expect(out.package.sco_count).toBe(1)
    expect(seen.data).toBeInstanceOf(FormData)
    expect((seen.data as FormData).get('file')).toBeInstanceOf(File)
    expect(String(seen.headers.getContentType?.() ?? seen.headers['Content-Type'])).not.toMatch(/json/)
  } finally {
    apiClient.defaults.adapter = original
  }
})
