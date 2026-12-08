import { redirect } from 'react-router'
import { appUrl, forgetMe } from './ags'

const UNKNOWN_ERROR = 'Something went wrong signing you in. Please try again.'

/** Sign-in error keys from /auth/password and /auth/callback, as messages. */
const SIGN_IN_ERRORS: Record<string, string> = {
  credentials: 'Incorrect email or password.',
  locked: 'Too many failed attempts. Wait a few minutes, then try again.',
  banned: 'This account is banned from signing in.',
  disabled: 'This account is disabled or scheduled for deletion.',
  expired: 'Your sign-in took too long. Please try again.',
  country: 'Signing in is not available in your country.',
  mfa: 'This account uses two-factor authentication, which this sample does not support.',
  queue: 'Too many players are signing in right now. Try again in a few minutes.',
  state: 'Sign-in could not be verified. Please try again.'
}

export function signInErrorMessage(key: string): string {
  return SIGN_IN_ERRORS[key] ?? UNKNOWN_ERROR
}

/**
 * Sign out after AGS revoked the player's tokens, and send them to the sign-in
 * page with a notice (see NOTICES in app/routes/login.tsx). Throw the result.
 */
export async function signOutWithNotice(notice: string, returnTo: string): Promise<Response> {
  await fetch(appUrl('/logout'), { method: 'POST', redirect: 'manual' })
  forgetMe()
  return redirect(`/login?notice=${notice}&returnTo=${encodeURIComponent(returnTo)}`)
}

/** Sign in through the server (app/routes/auth.password.ts), which keeps the tokens in HttpOnly cookies. */
export async function signIn(values: {
  loginId: string
  password: string
  returnTo: string
  requestId?: string
}): Promise<{ returnTo: string } | { error: string }> {
  const response = await fetch(appUrl('/auth/password'), { method: 'POST', body: new URLSearchParams(values) })
  const body = (await response.json()) as { returnTo?: string; error?: string }
  if (body.returnTo) return { returnTo: body.returnTo }
  return { error: signInErrorMessage(body.error ?? '') }
}
