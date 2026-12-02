import { isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration, useHref, useRouteLoaderData } from 'react-router'
import type { Route } from './+types/root'
import favicon from './assets/favicon.png'
import interFont from './assets/fonts/inter-variable.woff2'
import { forgetMe } from './lib/ags'
import { authContext, loadAuth } from './server/auth.server'
import { getEnv } from './server/env.server'
import { applySecurityHeaders } from './server/security.server'
import { setsSessionCookie } from './server/session.server'
import './styles/app.css'

/**
 * Runs for every document and data request: loads the signed-in player
 * (refreshing their tokens when due), then adds the security headers to
 * whatever the route returns.
 */
export const middleware: Route.MiddlewareFunction[] = [
  async ({ request, context }, next) => {
    const auth = await loadAuth(request)
    context.set(authContext, auth)

    const response = (await next()) as Response
    // A route that set the session itself (sign-in, sign-out) wins over a refresh.
    if (auth.setCookies.length > 0 && !setsSessionCookie(response.headers)) {
      for (const cookie of auth.setCookies) response.headers.append('Set-Cookie', cookie)
    }
    applySecurityHeaders(response.headers, getEnv().isHttps)
    return response
  }
]

/** A form submission may change the player (verify email, unlink, sign in), so ask AGS again after it. */
export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  ({ request }) => {
    if (request.method !== 'GET') forgetMe()
  }
]

export function loader() {
  const { agsNamespace, agsClientId } = getEnv()
  return { agsNamespace, agsClientId }
}

// These never change, so don't ask the server again on navigations.
export const shouldRevalidate = () => false

export const links: Route.LinksFunction = () => [
  { rel: 'icon', href: favicon, type: 'image/png' },
  {
    rel: 'preload',
    href: interFont,
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous'
  }
]

export function Layout({ children }: { children: React.ReactNode }) {
  const root = useRouteLoaderData<typeof loader>('root')
  const basePath = useHref('/')
  return (
    <html lang="en" data-ab-theme="dark">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Read by app/lib/ags.ts. */}
        {root ? <meta name="ags-namespace" content={root.agsNamespace} /> : null}
        {root ? <meta name="ags-client-id" content={root.agsClientId} /> : null}
        <meta name="base-path" content={basePath} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App() {
  return <Outlet />
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = 'Something went wrong'
  let detail = 'Please try again in a moment.'
  if (isRouteErrorResponse(error)) {
    title = error.status === 404 ? 'Page not found' : `Error ${error.status}`
    detail = error.status === 404 ? 'This page does not exist.' : error.statusText || detail
  }
  // Never show stack traces or AGS error bodies to players; they can contain
  // internal details. Server logs have the full error.
  return (
    <main className="mx-auto max-w-(--ab-width-form) px-(--ab-gutter) py-16">
      <h1 className="text-(length:--ab-font-size-32)">{title}</h1>
      <p className="text-secondary">{detail}</p>
      <Link to="/">Go to the home page</Link>
    </main>
  )
}
