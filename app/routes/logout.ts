import { redirect } from 'react-router'
import { getEnv } from '~/server/env.server'
import { revokeToken } from '~/server/iam.server'
import { isSameOrigin } from '~/server/security.server'
import { clearSession, readSession, setCookieHeaders } from '~/server/session.server'
import type { Route } from './+types/logout'

/** Sign out is a POST from this app only, so another site can't sign a player out. */
export async function action({ request }: Route.ActionArgs) {
  if (!isSameOrigin(request, getEnv().appUrl)) return new Response('Forbidden', { status: 403 })
  const { accessToken, refreshToken } = readSession(request)
  await Promise.all([refreshToken && revokeToken(refreshToken), accessToken && revokeToken(accessToken)])
  return redirect('/', { headers: setCookieHeaders(clearSession()) })
}

export function loader() {
  return redirect('/')
}
