import { apiClient, errorRef } from './client'

function failWith(status: number, data: unknown) {
  apiClient.defaults.adapter = async (config: any) => {
    const err: any = new Error('Request failed')
    err.config = config
    err.response = { status, data, headers: {}, config, statusText: '' }
    throw err
  }
}

test('a recorded failure shows its reference in the message the page displays', async () => {
  failWith(500, { error: 'server_error', message: 'Something went wrong on our side. Please try again.', ref: 'K7F2-9QXA' })
  const err: any = await apiClient.get('/x').catch((e) => e)
  expect(errorRef(err)).toBe('K7F2-9QXA')
  expect(err.response.data.message).toBe('Something went wrong on our side. Please try again. (ref: K7F2-9QXA)')
})

test('no ref, or a malformed one, leaves the message untouched', async () => {
  failWith(404, { error: 'no_active_cycle', message: 'No active cycle.' })
  const a: any = await apiClient.get('/x').catch((e) => e)
  expect(a.response.data.message).toBe('No active cycle.')
  failWith(500, { error: 'x', message: 'm', ref: '<script>' })
  const b: any = await apiClient.get('/x').catch((e) => e)
  expect(errorRef(b)).toBeNull()
  expect(b.response.data.message).toBe('m')
})
