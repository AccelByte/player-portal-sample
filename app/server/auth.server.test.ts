import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.APP_URL = 'https://portal.example.com'
process.env.AGS_BASE_URL = 'https://example.gamingservices.accelbyte.io'
process.env.AGS_NAMESPACE = 'test'
process.env.AGS_CLIENT_ID = 'client'

const token = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.c2lnbmF0dXJl'
const tokens = { accessToken: token, refreshToken: 'new-refresh', expiresIn: 3600, refreshExpiresIn: 86_400 }

const refreshTokens = vi.fn()
vi.mock('./iam.server', () => ({ refreshTokens }))

const { loadAuth } = await import('./auth.server')

function request(cookie: string): Request {
  return new Request('https://portal.example.com/', { headers: { Cookie: cookie } })
}

/** Names of the cookies a Set-Cookie list clears (Max-Age=0). */
function cleared(setCookies: string[]): string[] {
  return setCookies.filter(c => c.includes('Max-Age=0')).map(c => c.split('=')[0]!)
}

beforeEach(() => {
  refreshTokens.mockReset()
  refreshTokens.mockResolvedValue(tokens)
})

describe('loadAuth', () => {
  it('uses a valid access token without refreshing', async () => {
    const auth = await loadAuth(request(`session_access=${token}; session_refresh=refresh-a`))
    expect(auth.user?.userId).toBe('user')
    expect(auth.setCookies).toEqual([])
    expect(refreshTokens).not.toHaveBeenCalled()
  })

  it('gives no user for a malformed access token', async () => {
    const auth = await loadAuth(request('session_access=not-a-jwt'))
    expect(auth.user).toBeNull()
  })

  it('refreshes once for concurrent requests with the same refresh token', async () => {
    const results = await Promise.all([1, 2, 3].map(() => loadAuth(request('session_refresh=refresh-b'))))
    expect(refreshTokens).toHaveBeenCalledTimes(1)
    for (const auth of results) expect(auth.user?.userId).toBe('user')
  })

  it('reuses a finished refresh for a request still carrying the old cookie', async () => {
    await loadAuth(request('session_refresh=refresh-c'))
    const late = await loadAuth(request('session_refresh=refresh-c'))
    expect(refreshTokens).toHaveBeenCalledTimes(1)
    expect(late.user?.userId).toBe('user')
  })

  it('signs the player out when the refresh fails', async () => {
    refreshTokens.mockResolvedValue(null)
    const auth = await loadAuth(request('session_refresh=refresh-d'))
    expect(auth.user).toBeNull()
    expect(cleared(auth.setCookies).sort()).toEqual(['session_access', 'session_refresh', 'session_signin'])
  })
})
