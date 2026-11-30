import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Auth0Provider } from '@auth0/auth0-react'
import { AUTH0 } from './config'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Auth0Provider
      domain={AUTH0.domain}
      clientId={AUTH0.clientId}
      authorizationParams={{ redirect_uri: window.location.origin, audience: AUTH0.audience }}
      // Tokens stay in memory only (never localStorage). A page reload re-checks
      // the Auth0 session silently; offline access is off for this API.
      cacheLocation="memory"
      onRedirectCallback={() => {
        // Drop ?code=&state= from the URL and history so Back can't replay the
        // one-time login redirect (the Auth0 error page seen on the customer app).
        window.history.replaceState({}, document.title, window.location.pathname)
      }}
    >
      <App />
    </Auth0Provider>
  </StrictMode>
)
