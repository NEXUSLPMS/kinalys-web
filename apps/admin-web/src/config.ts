// Kinalys MCP frontend — Auth0 settings. None of these are secrets: they are
// public identifiers that every browser sees. The protection is server-side
// (apps/admin checks audience, client, claim and the platform_admins allowlist).
export const AUTH0 = {
  domain: 'dev-zb6uoyfyk6iqoje2.us.auth0.com',
  clientId: 'y5qJS4lC1bvmN1jMdRwpjq5t2L55BzI3', // "Kinalys MCP" SPA — staff connection only
  audience: 'https://admin-api.kinalys.io', // MCP API — never the customer API
} as const

// Same-origin API (Nginx proxies /api → apps/admin). No CORS involved.
export const API_BASE = '/api'
