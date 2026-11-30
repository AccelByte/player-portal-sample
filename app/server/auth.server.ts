import { createContext, redirect, type RouterContextProvider } from 'react-router'
import { safeReturnTo } from '~/lib/return-to'
import { authenticate, createPkce, exchangeCode, refreshTokens, requestAuthorization, type TokenOutcome } from './iam.server'
import { clearSession, readSession, saveTokens, setCookieHeaders, type AuthTokens, type PendingSignIn } from './session.server'

/** Who is signed in, for the /api proxy and the sign-in routes. */

export type SignedInUser = {
  userId: string
  displayName: string
  accessToken: string
}

type AuthState = {
  user: SignedInUser | null
  /** Set-Cookie values to send when the middleware refreshed the session. */
  setCookies: string[]
}

export const authContext = createContext<AuthState>({ user: null, setCookies: [] })

/** How long a refresh result is reused for requests still carrying the old cookie. */
const REFRESH_REUSE_MS = 30_000

/**
 * IAM revokes a refresh token once it is used, so two requests refreshing the
 * same session at once would sign the player out. Requests on this server that
 * carry the same refresh token share one refresh, and its result is reused for
 * a short while for requests that left the browser before the new cookie
 * arrived.
 */
const refreshes = new Map<string, Promise<AuthTokens | null>>()

function refreshOnce(refreshToken: string): Promise<AuthTokens | null> {
  let pending = refreshes.get(refreshToken)
  if (!pending) {
    pending = refreshTokens(refreshToken)
    refreshes.set(refreshToken, pending)
    const forget = () => setTimeout(() => refreshes.delete(refreshToken), REFRESH_REUSE_MS).unref?.()
    pending.then(forget, forget)
  }
  return pending
}

/** Read the user from the access token. Display only: AGS checks the token itself. */
function userFromToken(accessToken: string): SignedInUser | null {
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString('utf8'))
    if (typeof payload.sub !== 'string') return null
    return { userId: payload.sub, displayName: String(payload.display_name ?? ''), accessToken }
  } catch {
    return null
  }
}

/** Run by the root middleware for every request. */
export async function loadAuth(request: Request): Promise<AuthState> {
  const { accessToken, refreshToken } = readSession(request)
  if (accessToken) return { user: userFromToken(accessToken), setCookies: [] }
  if (!refreshToken) return { user: null, setCookies: [] }

  // The access cookie expires a minute before the token does, so its absence
  // means it's time to refresh.
  const refreshed = await refreshOnce(refreshToken)
  if (!refreshed) {
    // Refresh token expired or revoked: the player is signed out.
    return { user: null, setCookies: clearSession() }
  }
  return { user: userFromToken(refreshed.accessToken), setCookies: saveTokens(refreshed) }
}

export function getUser(context: Readonly<RouterContextProvider>): SignedInUser | null {
  return context.get(authContext).user
}

/**
 * Take the next step after IAM answered a token request during sign-in:
 * signed in, or show an error.
 * Returns a redirect carrying the updated session cookie.
 */
export function continueSignIn(pending: PendingSignIn, outcome: TokenOutcome): Response {
  switch (outcome.kind) {
    case 'tokens':
      // Signed in. Saving the tokens also clears the pending sign-in.
      return redirect(safeReturnTo(pending.returnTo), { headers: setCookieHeaders(saveTokens(outcome.tokens)) })
    case 'error':
      return redirect(`/login?error=${encodeURIComponent(signInErrorKey(outcome.error, outcome.description))}`)
  }
}

/** Map an IAM error to one of the messages the sign-in page knows. */
export function signInErrorKey(error: string, description: string): string {
  const text = `${error} ${description}`.toLowerCase()
  if (text.includes('mfa_required')) return 'mfa'
  if (text.includes('login_queue')) return 'queue'
  if (text.includes('invalid username or password') || text.includes('invalid_grant')) return 'credentials'
  if (text.includes('too many failed')) return 'locked'
  if (text.includes('banned')) return 'banned'
  if (text.includes('disabled') || text.includes('deletion')) return 'disabled'
  if (text.includes('expired') || text.includes('request id not found')) return 'expired'
  if (text.includes('country')) return 'country'
  return 'unknown'
}

/**
 * Start a sign-in: a fresh `state` and PKCE pair, plus an IAM authorization
 * request for a sign-in form to post against.
 */
export async function beginSignIn(returnTo: string): Promise<PendingSignIn & { requestId: string }> {
  const { state, codeVerifier, codeChallenge } = createPkce()
  return {
    state,
    codeVerifier,
    returnTo: safeReturnTo(returnTo),
    createdAt: Date.now(),
    requestId: await requestAuthorization(state, codeChallenge)
  }
}

/** Check an email (or username) and password against a pending sign-in. */
export async function signInWithPassword(
  pending: PendingSignIn,
  loginId: string,
  password: string
): Promise<{ tokens: AuthTokens } | { errorKey: string }> {
  if (!pending.requestId) return { errorKey: 'expired' }
  const result = await authenticate({ loginId, password, requestId: pending.requestId })
  if (result.kind === 'error') return { errorKey: signInErrorKey(result.error, result.description) }
  if (result.state !== pending.state) return { errorKey: 'state' }
  const outcome = await exchangeCode(result.code, pending.codeVerifier)
  if (outcome.kind === 'error') return { errorKey: signInErrorKey(outcome.error, outcome.description) }
  return { tokens: outcome.tokens }
}
