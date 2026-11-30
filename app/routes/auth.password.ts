import { safeReturnTo } from '~/lib/return-to'
import { beginSignIn, signInWithPassword } from '~/server/auth.server'
import { getEnv } from '~/server/env.server'
import { isSameOrigin } from '~/server/security.server'
import { clearSession, readSession, saveTokens, savePendingSignIn, setCookieHeaders, type PendingSignIn } from '~/server/session.server'
import type { Route } from './+types/auth.password'

/**
 * Sign in with an email (or username) and password. Used by the sign-in,
 * registration and reset-password pages.
 *
 * Answers `{ returnTo }` with the session cookies set, or `{ error }` with one
 * of the error keys the sign-in page knows.
 */

/** Reuse an authorization request for this long before starting a new one. */
const REQUEST_REUSE_MS = 5 * 60 * 1000

function usablePending(pending: PendingSignIn | undefined): (PendingSignIn & { requestId: string }) | null {
  if (!pending?.requestId || pending.createdAt + REQUEST_REUSE_MS < Date.now()) return null
  return { ...pending, requestId: pending.requestId }
}

export async function action({ request }: Route.ActionArgs) {
  if (!isSameOrigin(request, getEnv().appUrl)) return new Response('Forbidden', { status: 403 })
  const form = await request.formData()
  const loginId = String(form.get('loginId') ?? '').trim()
  const password = String(form.get('password') ?? '')
  const requestIdFromIam = String(form.get('requestId') ?? '')

  let pending = readSession(request).pendingSignIn
  // Redirect flow: /auth/start sent the player to IAM, and IAM sent them to
  // /login with this request ID. Our state and PKCE verifier are already in the session.
  if (requestIdFromIam && pending && !pending.requestId) pending = { ...pending, requestId: requestIdFromIam }
  const signIn = usablePending(pending) ?? (await beginSignIn(safeReturnTo(String(form.get('returnTo') ?? ''))))

  const result = await signInWithPassword(signIn, loginId, password)
  if ('tokens' in result) {
    return Response.json({ returnTo: safeReturnTo(signIn.returnTo) }, { headers: setCookieHeaders(saveTokens(result.tokens)) })
  }
  // Keep the request for a retry, unless IAM no longer knows it.
  const cookies = result.errorKey === 'expired' ? clearSession() : savePendingSignIn(signIn)
  return Response.json(
    { error: result.errorKey },
    { status: result.errorKey === 'credentials' ? 401 : 400, headers: setCookieHeaders(cookies) }
  )
}
