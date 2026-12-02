import { UsersApi } from '@accelbyte/sdk-iam'
import { useState, type SubmitEvent } from 'react'
import { data, Form, Link, redirect, useNavigation } from 'react-router'
import { AuthLayout, AuthLayoutLoading } from '~/components/AuthLayout'
import { Button } from '~/components/ui/Button'
import { Callout } from '~/components/ui/Callout'
import { Field } from '~/components/ui/Field'
import { PasswordField } from '~/components/ui/PasswordField'
import { ags, getMe } from '~/lib/ags'
import { agsError } from '~/lib/ags-error'
import { getValidationRules } from '~/lib/iam-config'
import { signIn } from '~/lib/sign-in'
import { validateField, type ValidationRules } from '~/lib/validation'
import type { Route } from './+types/forgot-password'

/**
 * Forgot and reset password, in two steps on one page:
 *   1. The player enters their email. IAM emails them a reset code.
 *   2. The player enters the code and a new password, and is signed in.
 *
 * The same module also serves /login/reset-password, the page the link in
 * IAM's reset email opens (IAM builds it as "<login website URL>reset-password
 * ?code=…&email=…"). That link only reaches this app when the studio's login
 * website URL is set to "https://<host>/login/"; otherwise it opens the
 * AccelByte login site, and the player types the code here instead.
 */

export const meta: Route.MetaFunction = () => [{ title: 'Reset your password · Player Portal' }]

type Step = 'email' | 'reset'
type FieldErrors = Partial<Record<'email' | 'code' | 'password', string>>

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const [me, rules] = await Promise.all([getMe(), getValidationRules()])
  if (me) throw redirect('/account')
  const url = new URL(request.url)
  const email = url.searchParams.get('email') ?? url.searchParams.get('login_id') ?? ''
  const code = url.searchParams.get('code') ?? ''
  return { rules, email, code, step: (email && code ? 'reset' : 'email') as Step }
}

function checkReset(values: { code: string; password: string }, rules: ValidationRules): FieldErrors {
  const errors: FieldErrors = {}
  if (!values.code) errors.code = 'Enter the code from the email.'
  const password = validateField('password', values.password, rules)
  if (password) errors.password = password
  return errors
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData()
  const email = String(form.get('email') ?? '').trim()
  const users = UsersApi(ags())

  if (form.get('intent') !== 'reset') {
    try {
      await users.createUserForgot_ByNS_v3({ emailAddress: email, languageTag: 'en-US' })
    } catch (error) {
      const { status, message } = agsError(error)
      if (status === 404) {
        return data(
          { step: 'email' as Step, email, fieldErrors: { email: 'No account uses this email.' } as FieldErrors, error: null },
          { status }
        )
      }
      return data({ step: 'email' as Step, email, fieldErrors: {} as FieldErrors, error: message }, { status })
    }
    return { step: 'reset' as Step, email, fieldErrors: {} as FieldErrors, error: null }
  }

  const code = String(form.get('code') ?? '').replace(/\s+/g, '')
  const password = String(form.get('password') ?? '')
  try {
    await users.createUserReset_v3({ emailAddress: email, code, newPassword: password })
  } catch (error) {
    const { status, message } = agsError(error)
    return data({ step: 'reset' as Step, email, fieldErrors: {} as FieldErrors, error: message }, { status })
  }

  // Sign in with the new password. If that can't finish here (2FA, for
  // example), the sign-in page explains and they sign in again.
  const result = await signIn({ loginId: email, password, returnTo: '/account' })
  throw redirect('returnTo' in result ? result.returnTo : '/login?notice=password-reset')
}

export default function ForgotPassword({ loaderData, actionData }: Route.ComponentProps) {
  const { rules } = loaderData
  const navigation = useNavigation()
  const busy = navigation.state !== 'idle' && navigation.formMethod === 'POST'
  const step = actionData?.step ?? loaderData.step
  const email = actionData?.email ?? loaderData.email
  const [clientErrors, setClientErrors] = useState<FieldErrors>({})
  const errors: FieldErrors = { ...actionData?.fieldErrors, ...clientErrors }
  // The code came in the email link, so there is nothing to type.
  const codeFromLink = step === 'reset' && !actionData && loaderData.code

  let intro: string | undefined = 'Enter the email on your account and we will send you a reset code.'
  if (step === 'reset') intro = codeFromLink ? undefined : `We sent a reset code to ${email}. Enter it with your new password.`

  let submitLabel = busy ? 'Sending…' : 'Send reset code'
  if (step === 'reset') submitLabel = busy ? 'Saving…' : 'Save password and sign in'

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    const form = new FormData(event.currentTarget)
    const found: FieldErrors =
      step === 'email'
        ? { email: validateField('email', String(form.get('email') ?? '').trim(), rules) ?? undefined }
        : checkReset({ code: String(form.get('code') ?? '').trim(), password: String(form.get('password') ?? '') }, rules)
    const hasErrors = Object.values(found).some(Boolean)
    setClientErrors(hasErrors ? found : {})
    if (hasErrors) event.preventDefault()
  }

  return (
    <AuthLayout title={step === 'email' ? 'Reset your password' : 'Choose a new password'} intro={intro}>
      {actionData?.error ? <Callout tone="error">{actionData.error}</Callout> : null}

      {/* A new key per step, so fields and client errors from the email step don't carry over. */}
      <Form key={step} method="post" className="grid gap-5" noValidate onSubmit={onSubmit} onChange={() => setClientErrors({})}>
        <input type="hidden" name="intent" value={step === 'email' ? 'send' : 'reset'} />
        {step === 'email' ? (
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={email}
            required
            autoFocus
            maxLength={rules.email?.maxLength}
            error={errors.email}
          />
        ) : (
          <ResetFields email={email} codeFromLink={codeFromLink || null} errors={errors} rules={rules} />
        )}
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
      </Form>

      <p className="m-0 text-(length:--ab-font-size-14) text-secondary">
        {step === 'reset' ? (
          <>
            No code? <Link to="/forgot-password">Send a new one</Link> ·{' '}
          </>
        ) : null}
        <Link to="/login">Back to sign in</Link>
      </p>
    </AuthLayout>
  )
}

type ResetFieldsProps = { email: string; codeFromLink: string | null; errors: FieldErrors; rules: ValidationRules }

/** The reset step: the code (unless the email link brought it) and the new password. */
function ResetFields({ email, codeFromLink, errors, rules }: ResetFieldsProps) {
  return (
    <>
      <input type="hidden" name="email" value={email} />
      {codeFromLink ? (
        <input type="hidden" name="code" value={codeFromLink} />
      ) : (
        <Field
          label="Reset code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          className="[&_input]:font-mono [&_input]:tracking-[0.2em]"
          required
          autoFocus
          error={errors.code}
        />
      )}
      <PasswordField
        label="New password"
        name="password"
        autoComplete="new-password"
        required
        autoFocus={Boolean(codeFromLink)}
        maxLength={rules.password?.maxLength}
        error={errors.password}
        help={rules.password?.hints.join(' ') || undefined}
      />
    </>
  )
}

export function HydrateFallback() {
  return <AuthLayoutLoading title="Reset your password" />
}
