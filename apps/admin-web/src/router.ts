import { useEffect, useState } from 'react'

// Minimal hash router: #/tenants, #/tenants/new, #/tenants/<uuid>, #/tenants/<uuid>/import, #/tenants/<uuid>/cycles, #/audit?filters, #/errors?ref= | ?tenant_id=.
// Hash-based so Nginx needs nothing special and Back / Reload / bookmarks work.
export type Route =
  | { name: 'tenants' }
  | { name: 'tenant-new' }
  | { name: 'tenant'; id: string }
  | { name: 'tenant-import'; id: string }
  | { name: 'tenant-cycles'; id: string }
  | { name: 'tenant-learning'; id: string }
  | { name: 'tenant-user'; id: string; userId: string }
  | { name: 'audit'; query: Record<string, string> }
  | { name: 'errors'; query: Record<string, string> }
  | { name: 'maintenance' }
  | { name: 'not-found' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function parse(hash: string): Route {
  const [rawPath, rawQuery = ''] = (hash.replace(/^#/, '') || '/tenants').split('?')
  const path = rawPath || '/tenants'
  if (path === '/audit') return { name: 'audit', query: Object.fromEntries(new URLSearchParams(rawQuery)) }
  if (path === '/errors') return { name: 'errors', query: Object.fromEntries(new URLSearchParams(rawQuery)) }
  if (path === '/maintenance') return { name: 'maintenance' }
  if (path === '/' || path === '/tenants') return { name: 'tenants' }
  if (path === '/tenants/new') return { name: 'tenant-new' }
  const m = path.match(/^\/tenants\/([^/]+)$/)
  if (m && UUID.test(m[1])) return { name: 'tenant', id: m[1] }
  const um = path.match(/^\/tenants\/([^/]+)\/users\/([^/]+)$/)
  if (um && UUID.test(um[1]) && UUID.test(um[2])) return { name: 'tenant-user', id: um[1], userId: um[2] }
  const cm = path.match(/^\/tenants\/([^/]+)\/cycles$/)
  if (cm && UUID.test(cm[1])) return { name: 'tenant-cycles', id: cm[1] }
  const lm = path.match(/^\/tenants\/([^/]+)\/learning$/)
  if (lm && UUID.test(lm[1])) return { name: 'tenant-learning', id: lm[1] }
  const im = path.match(/^\/tenants\/([^/]+)\/import$/)
  if (im && UUID.test(im[1])) return { name: 'tenant-import', id: im[1] }
  return { name: 'not-found' }
}

export function navigate(path: string) {
  window.location.hash = path
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash))
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
