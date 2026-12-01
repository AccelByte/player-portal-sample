import { createRequestHandler, type ServerBuild } from 'react-router'
import { createServer, type ViteDevServer } from 'vite'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

/**
 * The whole app, run in-process through React Router's request handler, with
 * AGS mocked. Checks what the browser receives.
 */

process.env.APP_URL = 'https://portal.example.com'
process.env.AGS_BASE_URL = 'https://example.gamingservices.accelbyte.io'
process.env.AGS_NAMESPACE = 'test'
process.env.AGS_CLIENT_ID = 'client'

const app = 'https://portal.example.com'
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/
const access = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.c2lnbmF0dXJl'
const refresh = 'refresh-token-value'

let vite: ViteDevServer
let handle: (request: Request) => Promise<Response>

beforeAll(async () => {
  vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
  const build = (await vite.ssrLoadModule('virtual:react-router/server-build')) as ServerBuild
  handle = createRequestHandler(build, 'production')
}, 30_000)

afterAll(() => vite?.close())
afterEach(() => vi.unstubAllGlobals())

/** Replaces fetch for AGS calls; records them. */
function mockAgs(answer: () => Response = () => new Response('{}', { status: 200 })) {
  const fetch = vi.fn(async (_url: string | URL, _init?: RequestInit) => answer())
  vi.stubGlobal('fetch', fetch)
  return fetch
}

function calledPaths(fetch: ReturnType<typeof mockAgs>): string[] {
  return fetch.mock.calls.map(([url]) => new URL(url).pathname)
}

/** Base64url JSON, as the session cookie stores a sign-in in progress. */
function pendingSignIn(state: string): string {
  const pending = { state, codeVerifier: 'verifier', returnTo: '/account', createdAt: Date.now() }
  return Buffer.from(JSON.stringify(pending)).toString('base64url')
}

describe('pages', () => {
  const signedIn = `session_access=${access}; session_refresh=${refresh}`
  const paths = ['/', '/login', '/register', '/account', '/account/items', '/account/redeem', '/account/privacy']

  it.each(paths.flatMap(p => [p, `${p === '/' ? '/_root' : p}.data`]))('%s never contains a token', async path => {
    mockAgs()
    const response = await handle(new Request(`${app}${path}`, { headers: { Cookie: signedIn } }))
    const body = await response.text()
    expect(body).not.toMatch(JWT)
    expect(body).not.toContain(refresh)
    expect(response.headers.get('Set-Cookie') ?? '').not.toMatch(JWT)
  })

  it('sends the security headers', async () => {
    mockAgs()
    const response = await handle(new Request(`${app}/account`))
    expect(response.headers.get('X-Frame-Options')).toBe('DENY')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(response.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(response.headers.get('Strict-Transport-Security')).toContain('max-age=')
  })
})

describe('/auth/callback', () => {
  it.each([
    ['no sign-in in progress', ''],
    ['a different state', `session_signin=${pendingSignIn('expected-state')}`]
  ])('refuses a code with %s', async (_, cookie) => {
    const fetch = mockAgs()
    const response = await handle(new Request(`${app}/auth/callback?code=abc&state=attacker-state`, { headers: { Cookie: cookie } }))
    expect(response.status).toBe(302)
    expect(response.headers.get('Location')).toBe('/login?error=state')
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('cross-origin posts', () => {
  it.each(['/auth/password', '/logout'])('%s refuses another origin', async path => {
    const fetch = mockAgs()
    const response = await handle(
      new Request(`${app}${path}`, {
        method: 'POST',
        headers: {
          Origin: 'https://evil.example',
          Cookie: `session_access=${access}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: 'loginId=a&password=b'
      })
    )
    expect(response.status).toBeGreaterThanOrEqual(400)
    expect(response.headers.get('Set-Cookie')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('/logout', () => {
  function signOut() {
    return handle(
      new Request(`${app}/logout`, {
        method: 'POST',
        headers: { Origin: app, Cookie: `session_access=${access}; session_refresh=${refresh}` }
      })
    )
  }

  it('revokes both tokens and clears the cookies', async () => {
    const fetch = mockAgs()
    const response = await signOut()
    expect(calledPaths(fetch)).toEqual(['/iam/v3/oauth/revoke', '/iam/v3/oauth/revoke'])
    const revoked = fetch.mock.calls.map(([, init]) => new URLSearchParams(String(init?.body)).get('token'))
    expect(revoked.sort()).toEqual([access, refresh].sort())
    expect(response.headers.getSetCookie().filter(c => c.includes('Max-Age=0'))).toHaveLength(3)
  })

  it('still clears the cookies when IAM is unreachable', async () => {
    mockAgs(() => {
      throw new TypeError('fetch failed')
    })
    const response = await signOut()
    expect(response.status).toBe(302)
    expect(response.headers.getSetCookie().filter(c => c.includes('Max-Age=0'))).toHaveLength(3)
  })
})
