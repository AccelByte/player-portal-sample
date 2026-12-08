import { UsersApi } from '@accelbyte/sdk-iam'
import { Suspense } from 'react'
import { Await, data, Form, Link, redirect, useNavigation } from 'react-router'
import { PlatformLogo } from '~/components/PlatformLogo'
import { Button, ButtonLink, Spinner } from '~/components/ui/Button'
import { Callout } from '~/components/ui/Callout'
import { Card, CardTitle } from '~/components/ui/Card'
import { Skeleton } from '~/components/ui/Skeleton'
import { ags, getMe } from '~/lib/ags'
import { agsError } from '~/lib/ags-error'
import { getSocialPlatforms } from '~/lib/iam-config'
import { WEB_LOGIN_PLATFORMS, isWebLoginPlatform } from '~/lib/platforms'
import type { Route } from './+types/linked'

/**
 * Linked platforms: list, link, unlink.
 *
 * Linking goes through IAM's web link flow:
 *   1. The action asks IAM for the platform's login URL and sends the browser there.
 *   2. The platform sends the player back to IAM, which links the account.
 *   3. IAM sends the browser to our redirect URI (/auth/callback, already
 *      registered on the client) with a `request_id`. The callback forwards it
 *      here, and the loader asks IAM how the link went.
 *
 * A headless account (no email and password) signs in only through its linked
 * platforms, so it can't unlink: that could lock the player out.
 */

export const meta: Route.MetaFunction = () => [{ title: 'Linked accounts · Player Portal' }]

function platformName(id: string): string {
  return isWebLoginPlatform(id) ? WEB_LOGIN_PLATFORMS[id] : id
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const me = await getMe()
  if (!me) return { me: null, accounts: null }
  const requestId = new URL(request.url).searchParams.get('request_id')
  return { me, accounts: loadAccounts(me.userId, requestId) }
}

async function loadAccounts(userId: string, requestId: string | null) {
  const users = UsersApi(ags())
  const [{ data: linked }, socialPlatforms, linkStatus] = await Promise.all([
    users.getPlatforms_ByUserId_v3(userId),
    getSocialPlatforms(),
    requestId ? users.getAsyncStatus_ByRequestId_v3(requestId).then(({ data }) => data) : null
  ])
  return { linked: linked.data, socialPlatforms, linkStatus }
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const users = UsersApi(ags())
  const form = await request.formData()
  const platformId = String(form.get('platformId') ?? '')

  if (form.get('intent') === 'link') {
    const { clientId, redirectURI } = ags().assembly().coreConfig
    const { data: link } = await users.getWebLinkMeUsers_ByPlatformId_v3(platformId, { clientId, redirectUri: redirectURI })
    throw redirect(link.third_party_url)
  }

  const me = await getMe()
  if (!me?.emailAddress) return data({ error: 'Upgrade your account before you unlink a platform.' }, { status: 400 })
  try {
    await users.deleteAllMeUser_ByPlatformId_v3(platformId)
  } catch (error) {
    const { status, message } = agsError(error)
    return data({ error: message }, { status })
  }
  // Drops the link's request_id from the URL, so its "Account linked." message goes away.
  throw redirect('/account/linked-accounts')
}

export default function Linked({ loaderData, actionData }: Route.ComponentProps) {
  const { me, accounts } = loaderData
  if (!me) {
    return (
      <Card>
        <CardTitle>Sign in to see your linked accounts</CardTitle>
        <div>
          <ButtonLink to="/login?returnTo=%2Faccount%2Flinked-accounts">Sign in</ButtonLink>
        </div>
      </Card>
    )
  }

  return (
    <>
      <h1 className="m-0 text-(length:--ab-font-size-32)">Linked accounts</h1>
      <Suspense fallback={<Skeleton />}>
        <Await resolve={accounts}>
          {data => (data ? <Accounts headless={!me.emailAddress} error={actionData?.error ?? null} {...data} /> : null)}
        </Await>
      </Suspense>
    </>
  )
}

type AccountsProps = Awaited<ReturnType<typeof loadAccounts>> & { headless: boolean; error: string | null }

function Accounts({ headless, error, linked: platforms, socialPlatforms, linkStatus }: AccountsProps) {
  // Which button is busy: match the intent and the platform, so only the
  // pressed button shows a spinner.
  const navigation = useNavigation()
  const busy = (intent: string, platformId: string) =>
    navigation.formData?.get('intent') === intent && navigation.formData?.get('platformId') === platformId

  const linked = platforms
    .filter(p => p.platformId)
    .map(p => ({ id: p.platformId!, name: platformName(p.platformId!), account: p.displayName || p.emailAddress || p.platformUserId }))
  const linkedIds = new Set(linked.map(p => p.id))
  const available = socialPlatforms.filter(id => !linkedIds.has(id)).map(id => ({ id, name: platformName(id) }))
  return (
    <>
      {error ? <Callout tone="error">{error}</Callout> : null}
      {linkStatus?.status === 'SUCCESS' ? <Callout tone="success">Account linked.</Callout> : null}
      {linkStatus && linkStatus.status !== 'SUCCESS' ? (
        <Callout tone="error">{linkStatus.error?.errorMessage ?? `Linking ended with status ${linkStatus.status}.`}</Callout>
      ) : null}
      {headless ? (
        <Callout tone="info">
          You sign in only with a linked account, so you can't unlink one yet. <Link to="/upgrade">Add an email and password</Link> first.
        </Callout>
      ) : null}

      <Card className="gap-0 p-0 sm:p-0">
        {linked.length === 0 ? <p className="m-0 p-6 text-secondary">You have no linked accounts.</p> : null}
        <ul className="m-0 list-none p-0">
          {linked.map(p => (
            <li key={p.id} className="flex items-center gap-4 border-b border-border px-6 py-4 last:border-b-0">
              <PlatformLogo platformId={p.id} size={24} />
              <div className="grid min-w-0 flex-1">
                <strong>{p.name}</strong>
                <span className="truncate text-(length:--ab-font-size-14) text-secondary">{p.account}</span>
              </div>
              {headless ? null : (
                <Form method="post">
                  <input type="hidden" name="platformId" value={p.id} />
                  <Button type="submit" name="intent" value="unlink" variant="link" loading={busy('unlink', p.id)}>
                    Unlink
                  </Button>
                </Form>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {available.length > 0 ? (
        <section className="grid gap-3">
          <h2 className="m-0 text-(length:--ab-font-size-18)">Link another account</h2>
          <div className="flex flex-wrap gap-3">
            {available.map(p => (
              <Form method="post" key={p.id}>
                <input type="hidden" name="platformId" value={p.id} />
                <button
                  type="submit"
                  name="intent"
                  value="link"
                  aria-label={`Link ${p.name}`}
                  title={p.name}
                  disabled={busy('link', p.id)}
                  className="grid size-12 cursor-pointer place-items-center rounded-card border border-border-strong bg-surface hover:bg-surface-hover disabled:opacity-70"
                >
                  {busy('link', p.id) ? <Spinner size={20} /> : <PlatformLogo platformId={p.id} size={24} />}
                </button>
              </Form>
            ))}
          </div>
        </section>
      ) : null}
    </>
  )
}
