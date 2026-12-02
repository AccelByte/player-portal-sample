import { CurrencyApi, EntitlementApi, WalletApi, type EntitlementInfo } from '@accelbyte/sdk-platform'
import { Suspense } from 'react'
import { Await, Link } from 'react-router'
import { ButtonLink } from '~/components/ui/Button'
import { Card, CardTitle } from '~/components/ui/Card'
import { Skeleton } from '~/components/ui/Skeleton'
import { ags, getMe } from '~/lib/ags'
import type { Route } from './+types/items'

/** What the player owns: items (entitlements) and virtual currency balances. */

export const meta: Route.MetaFunction = () => [{ title: 'Items · Player Portal' }]

export async function clientLoader() {
  const me = await getMe()
  if (!me) return { signedIn: false, owned: null }
  return { signedIn: true, owned: loadOwned(me.userId) }
}

async function loadOwned(userId: string) {
  const [items, currencies] = await Promise.all([
    EntitlementApi(ags())
      .getEntitlements_ByUserId(userId, { limit: 100 })
      .then(({ data }) => (data.data ?? []).filter(e => e.status === 'ACTIVE')),
    CurrencyApi(ags())
      .getCurrencies({ currencyType: 'VIRTUAL' })
      .then(({ data }) => data)
  ])
  const wallets = await Promise.all(
    currencies.map(c =>
      WalletApi(ags())
        .getUserMeWallet_ByCurrencyCode(c.currencyCode)
        .then(({ data }) => data)
    )
  )
  return { items, wallets }
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })
}

function itemDetail(item: EntitlementInfo): string {
  const granted = `Granted ${formatDate(item.grantedAt ?? item.createdAt)}`
  if (item.type === 'CONSUMABLE') return `${item.useCount ?? 0} left · ${granted}`
  return granted
}

export default function Items({ loaderData }: Route.ComponentProps) {
  const { signedIn, owned } = loaderData
  if (!signedIn) {
    return (
      <Card>
        <CardTitle>Sign in to see your items</CardTitle>
        <div>
          <ButtonLink to="/login?returnTo=%2Faccount%2Fitems">Sign in</ButtonLink>
        </div>
      </Card>
    )
  }

  return (
    <>
      <h1 className="m-0 text-(length:--ab-font-size-32)">Items</h1>
      <Suspense fallback={<Skeleton />}>
        <Await resolve={owned}>{data => (data ? <Owned {...data} /> : null)}</Await>
      </Suspense>
    </>
  )
}

function Owned({ items, wallets }: Awaited<ReturnType<typeof loadOwned>>) {
  return (
    <>
      {wallets.length > 0 ? (
        <Card>
          <CardTitle>Wallet</CardTitle>
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
            {wallets.map(w => (
              <li key={w.currencyCode} className="grid gap-1 rounded-control border border-border px-4 py-3">
                <span className="text-(length:--ab-font-size-24)">{w.balance}</span>
                <span className="text-(length:--ab-font-size-12) text-muted">{w.currencyCode}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <Card>
        <CardTitle>Items</CardTitle>
        {items.length > 0 ? (
          <ul className="m-0 grid list-none gap-3 p-0">
            {items.map(item => (
              <li key={item.id} className="grid gap-1 rounded-control border border-border px-4 py-3">
                <span>{item.name || item.itemId}</span>
                <span className="text-(length:--ab-font-size-12) text-muted">{itemDetail(item)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-secondary">
            No items yet. Have a code? <Link to="/account/redeem">Redeem it</Link>
          </p>
        )}
      </Card>
    </>
  )
}
