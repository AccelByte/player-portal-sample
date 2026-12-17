import { DataDeletionApi, DataRetrievalApi, type DeletionStatus, type UserPersonalData } from '@accelbyte/sdk-gdpr'
import { Suspense } from 'react'
import { Await, data, Link, useFetcher } from 'react-router'
import { Alert } from '~/components/ui/Alert'
import { Button, ButtonLink } from '~/components/ui/Button'
import { Card, CardTitle } from '~/components/ui/Card'
import { PasswordField } from '~/components/ui/PasswordField'
import { Skeleton } from '~/components/ui/Skeleton'
import { ags, getMe } from '~/lib/ags'
import { agsError } from '~/lib/ags-error'
import { signOutWithNotice } from '~/lib/sign-in'
import type { Route } from './+types/privacy'

/**
 * GDPR: download a copy of your data, and delete your account.
 *
 * Both ask for the player's password. A data request takes a while: GDPR
 * collects the data from every service and emails the player when it's ready.
 * A deletion waits out a grace period (set per namespace) before it runs, and
 * can be cancelled until then.
 */

// IAM's public cloud admin roles: Studio Admin, Game Admin, View Only.
const ADMIN_ROLE_IDS = new Set(['7207e5a98c744efa84770792169cfb85', 'f41fb7c110f5439aa6830eab1fefa3fe', '4066884da46b45f689796786200184e3'])

export const meta: Route.MetaFunction = () => [{ title: 'Privacy · Player Portal' }]

export async function clientLoader() {
  const me = await getMe()
  if (!me?.emailAddress) return { me, privacy: null }
  return { me, privacy: loadPrivacy(me.userId) }
}

async function loadPrivacy(userId: string) {
  const [requests, deletion] = await Promise.all([
    DataRetrievalApi(ags())
      .getRequests_ByUserId(userId)
      .then(({ data }) => data.Data),
    DataDeletionApi(ags())
      .getUsersMeDeletionsStatus()
      .then(({ data }) => data)
  ])
  return { requests, deletion }
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData()
  const intent = form.get('intent')
  const password = String(form.get('password') ?? '')
  const me = await getMe()
  if (!me) return data({ error: 'Sign in first.', done: null }, { status: 401 })

  try {
    if (intent === 'cancel-deletion') {
      await DataDeletionApi(ags()).deleteUserMeDeletion()
      return { error: null, done: 'deletion-cancelled' as const }
    }
    if (!password) return data({ error: 'Enter your password.', done: null }, { status: 400 })
    if (intent === 'delete-account') {
      await DataDeletionApi(ags()).postDeletion_ByUserId(me.userId, { password, languageTag: 'en-US' })
      // GDPR revokes the player's tokens when deletion is requested, so they sign in again to cancel it.
      throw await signOutWithNotice('deletion-requested', '/account/privacy')
    }
    // Download buttons send the date of the request they belong to.
    const requestDate = form.get('requestDate')
    if (typeof requestDate === 'string') {
      const { data: link } = await DataRetrievalApi(ags()).postGenerate_ByUserId_ByRequestDate(me.userId, requestDate, { password })
      // A redirect would leave the fetcher loading forever: a file download never unloads the page.
      window.location.assign(link.URL)
      return { error: null, done: null }
    }
    await DataRetrievalApi(ags()).postRequest_ByUserId(me.userId, { password, languageTag: 'en-US' })
    return { error: null, done: 'data-requested' as const }
  } catch (error) {
    if (error instanceof Response) throw error
    const { status, message } = agsError(error)
    return data({ error: message, done: null }, { status })
  }
}

export default function Privacy({ loaderData }: Route.ComponentProps) {
  const { me, privacy } = loaderData
  if (!me) {
    return (
      <Card>
        <CardTitle>Sign in to manage your privacy</CardTitle>
        <div>
          <ButtonLink to="/login?returnTo=%2Faccount%2Fprivacy">Sign in</ButtonLink>
        </div>
      </Card>
    )
  }

  return (
    <>
      <h1 className="m-0 text-(length:--ab-font-size-32)">Privacy</h1>
      {me.emailAddress ? (
        <Suspense fallback={<Skeleton />}>
          <Await resolve={privacy}>
            {data =>
              data && (
                <>
                  <DownloadData requests={data.requests} />
                  <DeleteAccount deletion={data.deletion} isAdmin={me.namespaceRoles?.some(r => ADMIN_ROLE_IDS.has(r.roleId)) ?? false} />
                </>
              )
            }
          </Await>
        </Suspense>
      ) : (
        <Alert tone="info">
          Downloading your data and deleting your account ask for your password, and this account has none yet.{' '}
          <Link to="/upgrade">Add an email and password</Link>
        </Alert>
      )}
    </>
  )
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

/** Request a copy of your data, and download the ones that are ready. */
function DownloadData({ requests }: { requests: UserPersonalData[] }) {
  const fetcher = useFetcher<typeof clientAction>()
  const busy = fetcher.state !== 'idle'
  const result = busy ? null : fetcher.data
  const pressed = (name: string, value: string) => busy && fetcher.formData?.get(name) === value

  return (
    <Card>
      <CardTitle>Download your data</CardTitle>
      <p className="m-0 text-secondary">
        Get a copy of the personal data this game keeps about you. Preparing it can take a while; we email you when it's ready. Requesting
        or downloading your data asks for your password.
      </p>
      {result?.error && <Alert tone="error">{result.error}</Alert>}
      {result?.done === 'data-requested' && <Alert tone="success">Request sent. We email you when your data is ready.</Alert>}
      <fetcher.Form method="post" className="grid gap-5" noValidate>
        <PasswordField label="Password" name="password" autoComplete="current-password" required />
        <div>
          <Button type="submit" name="intent" value="request-data" disabled={busy} loading={pressed('intent', 'request-data')}>
            Request my data
          </Button>
        </div>
        {requests.length > 0 && (
          <ul className="m-0 grid list-none gap-3 p-0">
            {requests.map(r => (
              <li
                key={r.RequestDate}
                className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border px-4 py-3"
              >
                <div className="grid gap-1">
                  <span>Requested {formatDate(r.RequestDate)}</span>
                  <span className="text-(length:--ab-font-size-12) text-muted">{r.Status}</span>
                </div>
                {r.Status === 'Completed' && (
                  <Button
                    type="submit"
                    name="requestDate"
                    value={r.RequestDate}
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    loading={pressed('requestDate', r.RequestDate)}
                  >
                    Download
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </fetcher.Form>
    </Card>
  )
}

/** Request account deletion, or cancel one that's waiting. */
function DeleteAccount({ deletion, isAdmin }: { deletion: DeletionStatus | null; isAdmin: boolean }) {
  const fetcher = useFetcher<typeof clientAction>()
  const busy = fetcher.state !== 'idle'
  const result = busy ? null : fetcher.data

  if (deletion?.DeletionStatus) {
    return (
      <Card>
        <CardTitle>Delete your account</CardTitle>
        {result?.error && <Alert tone="error">{result.error}</Alert>}
        <Alert tone="warning">Your account will be deleted on {formatDate(deletion.DeletionDate)}. Until then, you can cancel.</Alert>
        <fetcher.Form method="post">
          <Button type="submit" name="intent" value="cancel-deletion" variant="secondary" loading={busy}>
            Cancel deletion
          </Button>
        </fetcher.Form>
      </Card>
    )
  }

  return (
    <Card>
      <CardTitle>Delete your account</CardTitle>
      <p className="m-0 text-secondary">
        Your account and its data are deleted after a waiting period. You can cancel until then. After that, it can't be undone.
      </p>
      {isAdmin && <Alert tone="warning">This account also signs in to the Admin Portal. Deleting it removes that access.</Alert>}
      {result?.error && <Alert tone="error">{result.error}</Alert>}
      {result?.done === 'deletion-cancelled' && <Alert tone="success">Deletion cancelled. Your account stays.</Alert>}
      <fetcher.Form method="post" className="grid gap-5" noValidate>
        <PasswordField label="Password" name="password" autoComplete="current-password" required />
        <div>
          <Button type="submit" name="intent" value="delete-account" variant="danger" loading={busy}>
            Delete my account
          </Button>
        </div>
      </fetcher.Form>
    </Card>
  )
}
