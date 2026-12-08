import { data, Form, Link, redirect, useNavigation } from 'react-router'
import { AuthLayout, AuthLayoutLoading } from '~/components/AuthLayout'
import { SocialSignIn } from '~/components/SocialSignIn'
import { Button } from '~/components/ui/Button'
import { Callout } from '~/components/ui/Callout'
import { Field } from '~/components/ui/Field'
import { PasswordField } from '~/components/ui/PasswordField'
import { getMe } from '~/lib/ags'
import { getConfigFlag, getSocialPlatforms } from '~/lib/iam-config'
import { safeReturnTo } from '~/lib/return-to'
import { signIn, signInErrorMessage } from '~/lib/sign-in'
import type { Route } from './+types/login'

export const meta: Route.MetaFunction = () => [{ title: 'Sign in · Player Portal' }]

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url)
  // Empty unless a page asked for one; the redirect flow keeps its own in the session.
  const returnTo = url.searchParams.get('returnTo') ?? ''
  const [me, usernameDisabled, socialPlatforms] = await Promise.all([getMe(), getConfigFlag('usernameDisabled'), getSocialPlatforms()])
  if (me) throw redirect(safeReturnTo(returnTo))
  const errorKey = url.searchParams.get('error')
  return {
    usernameDisabled,
    socialPlatforms,
    returnTo,
    // Set when IAM sent the player here (redirect flow).
    requestId: url.searchParams.get('request_id') ?? '',
    error: errorKey ? signInErrorMessage(errorKey) : null,
    notice: NOTICES[url.searchParams.get('notice') ?? ''] ?? null
  }
}

/** Messages for pages that send the player here with `?notice=`. */
const NOTICES: Record<string, string> = {
  'password-reset': 'Your password was changed. Sign in with your new password.',
  'country-changed': 'Your country was updated. Sign in again to continue.',
  'deletion-requested': 'Your account is scheduled for deletion. Sign in again to cancel it.'
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData()
  const loginId = String(form.get('loginId') ?? '').trim()
  const password = String(form.get('password') ?? '')
  if (!loginId || !password) return data({ error: 'Enter your email and password.', loginId }, { status: 400 })

  const result = await signIn({
    loginId,
    password,
    returnTo: String(form.get('returnTo') ?? ''),
    requestId: String(form.get('requestId') ?? '')
  })
  if ('returnTo' in result) throw redirect(result.returnTo)
  return { error: result.error, loginId }
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const navigation = useNavigation()
  const busy = navigation.state !== 'idle' && navigation.formMethod === 'POST'
  const error = actionData?.error ?? loaderData.error
  const loginLabel = loaderData.usernameDisabled ? 'Email' : 'Email or username'

  return (
    <AuthLayout title="Sign in" intro="Use your game account.">
      {error ? <Callout tone="error">{error}</Callout> : null}
      {!error && loaderData.notice ? <Callout tone="success">{loaderData.notice}</Callout> : null}
      <SocialSignIn platforms={loaderData.socialPlatforms} returnTo={loaderData.returnTo} />
      <Form method="post" className="grid gap-5" noValidate>
        <input type="hidden" name="returnTo" value={loaderData.returnTo} />
        <input type="hidden" name="requestId" value={loaderData.requestId} />
        <Field
          label={loginLabel}
          name="loginId"
          type={loaderData.usernameDisabled ? 'email' : 'text'}
          autoComplete="username"
          defaultValue={actionData?.loginId}
          required
          autoFocus
        />
        <div className="grid gap-2">
          <PasswordField label="Password" name="password" autoComplete="current-password" required />
          <Link to="/forgot-password" className="w-fit text-(length:--ab-font-size-14)">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" loading={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </Form>
      <p className="m-0 text-(length:--ab-font-size-14) text-secondary">
        New here? <Link to="/register">Create an account</Link>
      </p>
    </AuthLayout>
  )
}

export function HydrateFallback() {
  return <AuthLayoutLoading title="Sign in" />
}
