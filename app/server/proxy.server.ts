import type { SignedInUser } from './auth.server'
import { getEnv } from './env.server'
import { isSameOrigin } from './security.server'

/**
 * The browser's way to AGS: `/api/<AGS path>` on this site is forwarded to
 * `AGS_BASE_URL/<AGS path>`, and AGS's answer comes back as it is (status and
 * body). The network tab shows exactly what AGS returned.
 *
 * The server adds the player's access token from the HttpOnly session cookie,
 * so the token never reaches page scripts. AGS only ever sees calls from this
 * server, so the namespace needs no CORS setup and IAM's Referer check never
 * applies. AGS checks the token's permissions on every path.
 */

/** Request headers passed on to AGS. Cookies never are. */
const FORWARDED_REQUEST_HEADERS = ['Accept', 'Accept-Language', 'Authorization', 'Content-Type']

/** Response headers that no longer describe the body once Node's fetch has decoded it, plus IAM's own cookies. */
const DROPPED_RESPONSE_HEADERS = ['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie']

export async function proxyToAgs(request: Request, user: SignedInUser | null): Promise<Response> {
  const env = getEnv()
  const url = new URL(request.url)
  const path = url.pathname.slice(`${env.basePath}/api`.length)

  const isWrite = request.method !== 'GET' && request.method !== 'HEAD'
  if (isWrite && !isSameOrigin(request, env.appUrl)) {
    return new Response('Forbidden', { status: 403 })
  }

  const headers = new Headers()
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }
  // The session's token wins over the page's own Authorization (the client's Basic auth, for registration).
  if (user) headers.set('Authorization', `Bearer ${user.accessToken}`)

  const upstream = await fetch(`${env.agsBaseUrl}${path}${url.search}`, {
    method: request.method,
    headers,
    body: isWrite ? await request.arrayBuffer() : undefined,
    redirect: 'manual'
  })

  const responseHeaders = new Headers(upstream.headers)
  for (const name of DROPPED_RESPONSE_HEADERS) responseHeaders.delete(name)
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: responseHeaders })
}
