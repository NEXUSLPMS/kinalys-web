import { API_BASE } from './config'

// Typed result instead of throwing, so every screen handles every outcome
// explicitly (no silent fallbacks — the lesson from the customer app's view-as).
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; message: string }

export async function apiGet<T>(path: string, token: string): Promise<ApiResult<T>> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      credentials: 'omit', // bearer token only — no cookies, so no CSRF surface
    })
  } catch {
    return { ok: false, status: 0, error: 'network_error', message: 'Could not reach the MCP service.' }
  }
  let body: any = null
  try { body = await res.json() } catch { /* non-JSON (e.g. Nginx error page) */ }
  if (res.ok) return { ok: true, data: body as T }
  return {
    ok: false,
    status: res.status,
    error: typeof body?.error === 'string' ? body.error : 'http_error',
    message: typeof body?.message === 'string' ? body.message : `Request failed (${res.status}).`,
  }
}

export interface MeResponse {
  admin: { email: string }
  service: string
}
