import { afterEach, describe, expect, it, vi } from 'vitest'

process.env.APP_URL = 'https://portal.example.com'
process.env.AGS_BASE_URL = 'https://example.gamingservices.accelbyte.io'
process.env.AGS_NAMESPACE = 'test'
process.env.AGS_CLIENT_ID = 'client'

const { proxyToAgs } = await import('./proxy.server')

const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/
const token = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.c2lnbmF0dXJl'
const user = { userId: 'user', displayName: 'Player', accessToken: token }
const usersMe = 'https://portal.example.com/api/iam/v3/public/users/me'

/** Replaces fetch with one that records the request and answers like AGS. */
function mockAgs(body = '{"userId":"user"}', status = 200) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => {
    return new Response(body, { status, headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'access_token=x' } })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

function sentHeaders(fetch: ReturnType<typeof mockAgs>): Headers {
  return new Headers(fetch.mock.calls[0]![1].headers)
}

afterEach(() => vi.unstubAllGlobals())

describe('proxyToAgs', () => {
  it('sends the session token to AGS and never back to the browser', async () => {
    const fetch = mockAgs()
    const response = await proxyToAgs(new Request(usersMe, { headers: { Cookie: `session_access=${token}` } }), user)
    expect(fetch.mock.calls[0]![0]).toBe('https://example.gamingservices.accelbyte.io/iam/v3/public/users/me')
    expect(sentHeaders(fetch).get('Authorization')).toBe(`Bearer ${token}`)
    expect(sentHeaders(fetch).get('Cookie')).toBeNull()
    expect(response.headers.get('Set-Cookie')).toBeNull()
    expect(JSON.stringify([...response.headers])).not.toMatch(JWT)
    expect(await response.text()).not.toMatch(JWT)
  })

  it("uses the session token over the page's own Authorization", async () => {
    const fetch = mockAgs()
    await proxyToAgs(new Request(usersMe, { headers: { Authorization: 'Bearer from-the-page' } }), user)
    expect(sentHeaders(fetch).get('Authorization')).toBe(`Bearer ${token}`)
  })

  it("passes the page's Basic auth through when signed out", async () => {
    const fetch = mockAgs()
    await proxyToAgs(new Request(usersMe, { headers: { Authorization: 'Basic Y2xpZW50Og==' } }), null)
    expect(sentHeaders(fetch).get('Authorization')).toBe('Basic Y2xpZW50Og==')
  })

  it("returns AGS's status and body as they are", async () => {
    mockAgs('{"errorCode":20008,"errorMessage":"user not found"}', 404)
    const response = await proxyToAgs(new Request(usersMe), user)
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ errorCode: 20008, errorMessage: 'user not found' })
  })

  it('stays on the AGS host whatever the path', async () => {
    const fetch = mockAgs()
    await proxyToAgs(new Request('https://portal.example.com/api//evil.example/x'), user)
    expect(new URL(fetch.mock.calls[0]![0]).host).toBe('example.gamingservices.accelbyte.io')
  })

  it.each([
    ['another origin', { Origin: 'https://evil.example' }],
    ['no origin', {}]
  ])('refuses writes from %s', async (_, headers: Record<string, string>) => {
    const fetch = mockAgs()
    const response = await proxyToAgs(new Request(usersMe, { method: 'PATCH', headers, body: '{}' }), user)
    expect(response.status).toBe(403)
    expect(fetch).not.toHaveBeenCalled()
  })
})
