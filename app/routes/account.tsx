import { CountryApi, UsersApi, UsersV4Api, type UserResponseV3 } from '@accelbyte/sdk-iam'
import { Suspense } from 'react'
import { Await, data, Form, Link, redirect, useFetcher, useNavigation } from 'react-router'
import { Button, ButtonLink } from '~/components/ui/Button'
import { Callout } from '~/components/ui/Callout'
import { Card, CardTitle } from '~/components/ui/Card'
import { Field } from '~/components/ui/Field'
import { SelectField } from '~/components/ui/SelectField'
import { Skeleton } from '~/components/ui/Skeleton'
import { ags, appUrl, forgetMe, getMe } from '~/lib/ags'
import { agsError } from '~/lib/ags-error'
import { getConfigFlag, getValidationRules } from '~/lib/iam-config'
import { useSubmitting } from '~/lib/pending'
import { validateField, type ValidationRules } from '~/lib/validation'
import type { Route } from './+types/account'

export const meta: Route.MetaFunction = () => [{ title: 'Your account · Player Portal' }]

export async function clientLoader() {
  const me = await getMe()
  if (!me) return { me: null, profile: null }
  return { me, profile: loadProfile(me) }
}

async function loadProfile(me: UserResponseV3) {
  const hasName = Boolean(me.uniqueDisplayName || me.displayName)
  const [countries, platforms, rules, uniqueDisplayName] = await Promise.all([
    // The country list only turns a code into a name; show the code if IAM can't list them.
    CountryApi(ags())
      .getCountries_v3()
      .then(({ data }) => data)
      .catch(() => []),
    // Only needed when the account has no name of its own (a headless account).
    hasName
      ? []
      : UsersApi(ags())
          .getPlatforms_ByUserId_v3(me.userId)
          .then(({ data }) => data.data)
          .catch(() => []),
    getValidationRules(),
    getConfigFlag('uniqueDisplayNameEnabled')
  ])
  return { countries, platforms, rules, uniqueDisplayName }
}

/**
 * Profile edits, email change and email verification.
 *
 * Changing the email takes two codes:
 *   1. IAM emails a code to the current address, to prove it's the player.
 *   2. That code and the new address go to IAM, which emails a second code to
 *      the new address. Until the player verifies it, IAM keeps the old address
 *      and shows the new one as pending.
 */
export async function clientAction({ request }: Route.ClientActionArgs) {
  const users = UsersApi(ags())
  const form = await request.formData()

  if (form.get('intent') === 'profile') {
    const displayName = String(form.get('displayName') ?? '').trim()
    const country = String(form.get('country') ?? '')
    const error = validateField('displayName', displayName, await getValidationRules())
    if (error) return data({ result: null, error }, { status: 400 })
    const me = await getMe()
    // Send only what changed: IAM checks the edit limits of every field it receives.
    const uniqueChanged = (await getConfigFlag('uniqueDisplayNameEnabled')) && displayName !== me?.uniqueDisplayName
    const changes = {
      ...(displayName !== me?.displayName ? { displayName } : {}),
      ...(uniqueChanged ? { uniqueDisplayName: displayName } : {}),
      ...(country && country !== me?.country ? { country } : {})
    }
    if (Object.keys(changes).length === 0) return { result: 'saved' as const, error: null }
    try {
      await users.patchUserMe_v3(changes)
    } catch (error) {
      const { status, message } = agsError(error)
      // The SDK throws when IAM's answer doesn't match its schema, even on success (2xx).
      if (status < 200 || status >= 300) return data({ result: null, error: message }, { status })
    }
    if (changes.country) {
      // IAM revokes the player's tokens when their country changes, so they sign in again.
      await fetch(appUrl('/logout'), { method: 'POST', redirect: 'manual' })
      forgetMe()
      throw redirect('/login?notice=country-changed&returnTo=%2Faccount')
    }
    return { result: 'saved' as const, error: null }
  }

  if (form.get('intent') === 'email-code') {
    const me = await getMe()
    try {
      await users.createUserMeCodeRequest_v3({
        emailAddress: me?.emailAddress ?? '',
        context: 'UpdateEmailAddress',
        languageTag: 'en-US'
      })
    } catch (error) {
      const { status, message } = agsError(error)
      return data({ result: null, error: message }, { status })
    }
    return { result: 'code-sent' as const, error: null }
  }

  if (form.get('intent') === 'email-change') {
    const code = String(form.get('code') ?? '').trim()
    const emailAddress = String(form.get('email') ?? '').trim()
    const error = code ? validateField('email', emailAddress, await getValidationRules()) : 'Enter the code from the email.'
    if (error) return data({ result: 'code-sent' as const, error }, { status: 400 })
    try {
      await UsersV4Api(ags()).updateUserMeEmail_v4({ code, emailAddress })
    } catch (error) {
      const { status, message } = agsError(error)
      return data({ result: 'code-sent' as const, error: message }, { status })
    }
    return { result: 'email-changed' as const, error: null }
  }

  if (form.get('intent') === 'send-code') {
    try {
      await users.createUserMeCodeRequest_v3({
        emailAddress: String(form.get('email') ?? ''),
        context: 'UserAccountRegistration',
        languageTag: 'en-US'
      })
    } catch (error) {
      const { status, message } = agsError(error)
      // 409: already verified. The page reloads and shows that.
      if (status === 409) return { result: 'verified' as const, error: null }
      return data({ result: null, error: message }, { status })
    }
    return { result: 'sent' as const, error: null }
  }

  const code = String(form.get('code') ?? '')
    .replace(/\s+/g, '')
    .toUpperCase()
  if (!code) return data({ result: null, error: 'Enter the code from the email.' }, { status: 400 })
  try {
    await users.createUserMeCodeVerify_v3({
      code,
      contactType: 'email',
      languageTag: 'en-US'
    })
  } catch (error) {
    const { status, message } = agsError(error)
    return data({ result: null, error: message }, { status })
  }
  return { result: 'verified' as const, error: null }
}

export default function Account({ loaderData, actionData }: Route.ComponentProps) {
  const { me, profile } = loaderData
  if (!me) {
    return (
      <>
        <h1 className="m-0 text-(length:--ab-font-size-32)">Profile</h1>
        <Card>
          <CardTitle>Sign in to see your account</CardTitle>
          <p className="m-0 text-secondary">Your profile, linked platforms and privacy settings are here once you sign in.</p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to="/login?returnTo=%2Faccount">Sign in</ButtonLink>
            <ButtonLink to="/register" variant="secondary">
              Create an account
            </ButtonLink>
          </div>
        </Card>
      </>
    )
  }

  return (
    <>
      <h1 className="m-0 text-(length:--ab-font-size-32)">Profile</h1>
      <Suspense fallback={<Skeleton />}>
        <Await resolve={profile}>{data => (data ? <Profile me={me} actionData={actionData} {...data} /> : null)}</Await>
      </Suspense>
    </>
  )
}

type ProfileProps = Awaited<ReturnType<typeof loadProfile>> & {
  me: UserResponseV3
  actionData: Route.ComponentProps['actionData']
}

function Profile({ me, actionData, countries, platforms, rules, uniqueDisplayName }: ProfileProps) {
  // A headless account has no name of its own; the linked platform account usually does.
  const displayName = me.uniqueDisplayName || me.displayName || platforms.find(p => p.displayName)?.displayName || null
  const email = me.emailAddress
  // After an email change, IAM keeps the old address until the new one is verified.
  const unverified = me.newEmailAddress || (me.emailVerified ? null : email)
  return (
    <Card>
      <CardTitle>Profile</CardTitle>
      <EditProfile
        displayName={displayName ?? ''}
        country={me.country}
        countries={countries}
        rules={rules}
        uniqueDisplayName={uniqueDisplayName}
      />
      <dl className="m-0 grid gap-4 border-t border-border pt-6 sm:grid-cols-2">
        <Item label="Email" value={email ? `${email}${email === unverified ? ' (not verified)' : ''}` : 'Not set'}>
          {email ? <ChangeEmailButton /> : null}
        </Item>
        {me.newEmailAddress ? <Item label="New email" value={`${me.newEmailAddress} (not verified)`} /> : null}
        <Item label="User ID" value={me.userId} mono />
      </dl>
      {email ? <ChangeEmail email={email} rules={rules} /> : null}
      {actionData?.result === 'verified' ? <Callout tone="success">Your email is verified.</Callout> : null}
      {email ? null : (
        <Callout tone="info">
          This account has no email or password yet. You sign in with a linked platform.{' '}
          <Link to="/upgrade">Add an email and password</Link>
        </Callout>
      )}
      {unverified ? <VerifyEmail email={unverified} result={actionData?.result ?? null} error={actionData?.error ?? null} /> : null}
    </Card>
  )
}

type EditProfileProps = {
  displayName: string
  country: string
  countries: { code: string; name: string }[]
  rules: ValidationRules
  uniqueDisplayName: boolean
}

/** Display name and country. A fetcher keeps its result apart from the email form's. */
function EditProfile({ displayName, country, countries, rules, uniqueDisplayName }: EditProfileProps) {
  const fetcher = useFetcher<typeof clientAction>()
  const saving = fetcher.state !== 'idle'
  const result = saving ? null : fetcher.data

  return (
    <fetcher.Form method="post" className="grid gap-5" noValidate>
      {result?.error ? <Callout tone="error">{result.error}</Callout> : null}
      {result?.result === 'saved' ? <Callout tone="success">Profile saved.</Callout> : null}
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <Field
          label="Display name"
          name="displayName"
          autoComplete="nickname"
          defaultValue={displayName}
          required
          maxLength={rules.displayName?.maxLength}
          help={uniqueDisplayName ? 'Other players see this name. It must be unique.' : 'Other players see this name.'}
        />
        {/* The country list comes from IAM; without it, the country can't be changed here. */}
        {countries.length > 0 ? (
          <SelectField label="Country" name="country" defaultValue={country}>
            {countries.map(c => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </SelectField>
        ) : null}
      </div>
      <div>
        <Button type="submit" name="intent" value="profile" loading={saving}>
          Save
        </Button>
      </div>
    </fetcher.Form>
  )
}

function Item({ label, value, mono, children }: { label: string; value: string | null; mono?: boolean; children?: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <dt className="text-(length:--ab-font-size-12) text-muted">{label}</dt>
      <dd className={`m-0 flex flex-wrap items-center gap-x-3 break-all ${mono ? 'font-mono text-(length:--ab-font-size-14)' : ''}`}>
        {value || '—'}
        {children}
      </dd>
    </div>
  )
}

/** The button and the form below share one fetcher, found by its key. */
const CHANGE_EMAIL = 'change-email'

/** "Change" next to the email: sends a code to the current address. */
function ChangeEmailButton() {
  const fetcher = useFetcher<typeof clientAction>({ key: CHANGE_EMAIL })
  const sending = fetcher.state !== 'idle' && fetcher.formData?.get('intent') === 'email-code'
  return (
    <fetcher.Form method="post" className="inline">
      <Button type="submit" name="intent" value="email-code" variant="link" loading={sending}>
        Change
      </Button>
    </fetcher.Form>
  )
}

/** Shown once the code is sent: the code and the new email. */
function ChangeEmail({ email, rules }: { email: string; rules: ValidationRules }) {
  const fetcher = useFetcher<typeof clientAction>({ key: CHANGE_EMAIL })
  const busy = fetcher.state !== 'idle'
  const sending = busy && fetcher.formData?.get('intent') === 'email-code'
  const result = busy ? null : fetcher.data
  // Stay open while the new email is being sent, so the form doesn't flicker.
  const open = fetcher.formData?.get('intent') === 'email-change' || fetcher.data?.result === 'code-sent'

  if (!open) return result?.error ? <Callout tone="error">{result.error}</Callout> : null
  return (
    <section className="grid gap-4 border-t border-border pt-6">
      <div className="grid gap-1">
        <h3 className="m-0 text-(length:--ab-font-size-18)">Change email</h3>
        <p className="m-0 text-(length:--ab-font-size-14) text-secondary">
          Enter the code we sent to {email}, and your new email. Then we send a code to the new email.
        </p>
      </div>
      {result?.error ? <Callout tone="error">{result.error}</Callout> : null}
      <fetcher.Form method="post" className="grid gap-5" noValidate>
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <Field
            label="Code"
            name="code"
            autoComplete="one-time-code"
            className="[&_input]:font-mono [&_input]:tracking-[0.2em]"
            required
            autoFocus
          />
          <Field label="New email" name="email" type="email" autoComplete="email" required maxLength={rules.email?.maxLength} />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" name="intent" value="email-change" loading={busy && !sending}>
            Change email
          </Button>
          <Button type="submit" name="intent" value="email-code" variant="link" disabled={busy} loading={sending}>
            Send a new code
          </Button>
        </div>
      </fetcher.Form>
    </section>
  )
}

/** Code form for an unverified email. IAM emails a code when the account is created. */
function VerifyEmail({ email, result, error }: { email: string; result: string | null; error: string | null }) {
  const navigation = useNavigation()
  const busy = navigation.state !== 'idle' && navigation.formMethod === 'POST'
  const verifying = useSubmitting({ intent: 'verify' })
  const sending = useSubmitting({ intent: 'send-code' })

  return (
    <section className="grid gap-4 border-t border-border pt-6">
      <div className="grid gap-1">
        <h3 className="m-0 text-(length:--ab-font-size-18)">Verify your email</h3>
        <p className="m-0 text-(length:--ab-font-size-14) text-secondary">
          Enter the code we sent to {email}. Codes expire after 5 minutes.
        </p>
      </div>
      {error ? <Callout tone="error">{error}</Callout> : null}
      {result === 'sent' ? <Callout tone="success">New code sent. Check your email.</Callout> : null}
      <Form method="post" className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end" noValidate>
        <Field
          label="Verification code"
          name="code"
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          required
          className="[&_input]:font-mono [&_input]:tracking-[0.2em] [&_input]:uppercase"
        />
        <Button type="submit" name="intent" value="verify" disabled={busy} loading={verifying}>
          Verify
        </Button>
      </Form>
      <Form method="post">
        <input type="hidden" name="email" value={email} />
        <Button type="submit" name="intent" value="send-code" variant="link" disabled={busy} loading={sending}>
          Send a new code
        </Button>
      </Form>
    </section>
  )
}
