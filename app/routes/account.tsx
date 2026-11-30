import { CountryApi, UsersApi } from '@accelbyte/sdk-iam'
import { data, Form, useNavigation } from 'react-router'
import { Button, ButtonLink } from '~/components/ui/Button'
import { Callout } from '~/components/ui/Callout'
import { Card, CardTitle } from '~/components/ui/Card'
import { Field } from '~/components/ui/Field'
import { ags, getMe } from '~/lib/ags'
import { agsError } from '~/lib/ags-error'
import { useSubmitting } from '~/lib/pending'
import type { Route } from './+types/account'

export const meta: Route.MetaFunction = () => [{ title: 'Your account · Player Portal' }]

export async function clientLoader() {
  const me = await getMe()
  // Signed out: render the page with a sign-in prompt instead of redirecting.
  if (!me) return { me: null, countries: [], platforms: [] }
  const hasName = Boolean(me.uniqueDisplayName || me.displayName)
  const [countries, platforms] = await Promise.all([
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
          .catch(() => [])
  ])
  return { me, countries, platforms }
}

/** Email verification: send a new code, or redeem the one the player typed. */
export async function clientAction({ request }: Route.ClientActionArgs) {
  const users = UsersApi(ags())
  const form = await request.formData()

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
    await users.createUserMeCodeVerify_v3({ code, contactType: 'email', languageTag: 'en-US' })
  } catch (error) {
    const { status, message } = agsError(error)
    return data({ result: null, error: message }, { status })
  }
  return { result: 'verified' as const, error: null }
}

export default function Account({ loaderData, actionData }: Route.ComponentProps) {
  const { me, countries, platforms } = loaderData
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

  // A headless account has no name of its own; the linked platform account usually does.
  const displayName = me.uniqueDisplayName || me.displayName || platforms.find(p => p.displayName)?.displayName || null
  const country = countries.find(c => c.code === me.country)?.name ?? me.country
  const email = me.emailAddress
  return (
    <>
      <h1 className="m-0 text-(length:--ab-font-size-32)">Profile</h1>
      <Card>
        <CardTitle>Profile</CardTitle>
        <dl className="m-0 grid gap-4 sm:grid-cols-2">
          <Item label="Display name" value={displayName} />
          <Item label="Email" value={email ? `${email}${me.emailVerified ? '' : ' (not verified)'}` : 'Not set'} />
          <Item label="Country" value={country} />
          <Item label="User ID" value={me.userId} mono />
        </dl>
        {actionData?.result === 'verified' ? <Callout tone="success">Your email is verified.</Callout> : null}
        {email ? null : (
          <Callout tone="info">
            This account has no email or password yet. You sign in with a linked platform. <a href="/upgrade">Add an email and password</a>
          </Callout>
        )}
        {!email || me.emailVerified ? null : (
          <VerifyEmail email={email} result={actionData?.result ?? null} error={actionData?.error ?? null} />
        )}
      </Card>
    </>
  )
}

function Item({ label, value, mono }: { label: string; value: string | null; mono?: boolean }) {
  return (
    <div className="grid gap-1">
      <dt className="text-(length:--ab-font-size-12) text-muted">{label}</dt>
      <dd className={`m-0 break-all ${mono ? 'font-mono text-(length:--ab-font-size-14)' : ''}`}>{value || '—'}</dd>
    </div>
  )
}

/** Code form for an unverified email. IAM emails a code when the account is created. */
function VerifyEmail({ email, result, error }: { email: string; result: 'sent' | 'verified' | null; error: string | null }) {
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
