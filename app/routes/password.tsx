import { UsersApi } from '@accelbyte/sdk-iam'
import { useEffect, useRef } from 'react'
import { data, Link, useFetcher } from 'react-router'
import { Button, ButtonLink } from '~/components/ui/Button'
import { Callout } from '~/components/ui/Callout'
import { Card, CardTitle } from '~/components/ui/Card'
import { PasswordField } from '~/components/ui/PasswordField'
import { ags, getMe } from '~/lib/ags'
import { agsError } from '~/lib/ags-error'
import { getValidationRules } from '~/lib/iam-config'
import { validateField } from '~/lib/validation'
import type { Route } from './+types/password'

export const meta: Route.MetaFunction = () => [{ title: 'Change password · Player Portal' }]

export async function clientLoader() {
  const me = await getMe()
  if (!me) return { me: null, rules: {} }
  return { me, rules: await getValidationRules() }
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData()
  const oldPassword = String(form.get('oldPassword') ?? '')
  const newPassword = String(form.get('newPassword') ?? '')
  if (!oldPassword) return data({ changed: false, error: 'Enter your current password.' }, { status: 400 })
  const error = validateField('password', newPassword, await getValidationRules())
  if (error) return data({ changed: false, error }, { status: 400 })
  try {
    await UsersApi(ags()).updateUserMePassword_v3({ oldPassword, newPassword, languageTag: 'en-US' })
  } catch (error) {
    const { status, message } = agsError(error)
    return data({ changed: false, error: message }, { status })
  }
  return { changed: true, error: null }
}

export default function Password({ loaderData }: Route.ComponentProps) {
  const { me, rules } = loaderData
  const fetcher = useFetcher<typeof clientAction>()
  const formRef = useRef<HTMLFormElement>(null)
  const result = fetcher.state === 'idle' ? fetcher.data : null
  const changed = result?.changed === true

  // Clear the password fields once IAM accepts the change.
  useEffect(() => {
    if (changed) formRef.current?.reset()
  }, [changed])

  if (!me) {
    return (
      <Card>
        <CardTitle>Sign in to change your password</CardTitle>
        <div>
          <ButtonLink to="/login?returnTo=%2Faccount%2Fpassword">Sign in</ButtonLink>
        </div>
      </Card>
    )
  }

  if (!me.emailAddress) {
    return (
      <>
        <h1 className="m-0 text-(length:--ab-font-size-32)">Change password</h1>
        <Callout tone="info">
          This account has no email or password yet. You sign in with a linked platform.{' '}
          <Link to="/upgrade">Add an email and password</Link>
        </Callout>
      </>
    )
  }

  return (
    <>
      <h1 className="m-0 text-(length:--ab-font-size-32)">Change password</h1>
      <Card>
        {result?.error ? <Callout tone="error">{result.error}</Callout> : null}
        {changed ? <Callout tone="success">Password changed.</Callout> : null}
        <fetcher.Form ref={formRef} method="post" className="grid gap-5" noValidate>
          <PasswordField label="Current password" name="oldPassword" autoComplete="current-password" required />
          <PasswordField
            label="New password"
            name="newPassword"
            autoComplete="new-password"
            required
            maxLength={rules.password?.maxLength}
            help={rules.password?.hints.join(' ') || undefined}
          />
          <div>
            <Button type="submit" loading={fetcher.state !== 'idle'}>
              Change password
            </Button>
          </div>
        </fetcher.Form>
      </Card>
    </>
  )
}
