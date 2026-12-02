import { FulfillmentApi, type FulfillmentResult } from '@accelbyte/sdk-platform'
import { useEffect, useState } from 'react'
import { data, Link, useFetcher } from 'react-router'
import { Button, ButtonLink } from '~/components/ui/Button'
import { Callout } from '~/components/ui/Callout'
import { Card, CardTitle } from '~/components/ui/Card'
import { Field } from '~/components/ui/Field'
import { ags, getMe } from '~/lib/ags'
import { agsError } from '~/lib/ags-error'
import type { Route } from './+types/redeem'

/** Redeem a code from a Platform campaign and list what it granted. */

export const meta: Route.MetaFunction = () => [{ title: 'Redeem code · Player Portal' }]

/** Codes set up in the sample's namespace. Every deployment's namespace needs them too. */
const SAMPLE_CODES = ['STARTERPACK', 'FREECOINS', 'POTIONS', 'GOLDBADGE']

export async function clientLoader() {
  return { signedIn: Boolean(await getMe()) }
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData()
  const code = String(form.get('code') ?? '').trim()
  if (!code) return data({ granted: null, error: 'Enter a code.' }, { status: 400 })
  const me = await getMe()
  if (!me) return data({ granted: null, error: 'Sign in to redeem a code.' }, { status: 401 })
  try {
    const { data: result } = await FulfillmentApi(ags()).createFulfillmentCode_ByUserId(me.userId, { code })
    return { granted: grantedItems(result), error: null }
  } catch (error) {
    const { status, message } = agsError(error)
    return data({ granted: null, error: message }, { status })
  }
}

/** One line per item, currency or subscription the code granted. */
function grantedItems(result: FulfillmentResult): string[] {
  const items = (result.entitlementSummaries ?? []).map(e => e.name || e.itemId || 'An item')
  const credits = (result.creditSummaries ?? []).map(c => `${c.amount} ${c.currencyCode ?? ''}`.trim())
  const subscriptions = (result.subscriptionSummaries ?? []).map(s => `Subscription ${s.itemId}`)
  return [...items, ...credits, ...subscriptions]
}

export default function Redeem({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof clientAction>()
  const [code, setCode] = useState('')
  const result = fetcher.state === 'idle' ? fetcher.data : null
  const granted = result?.granted

  // Clear the code once it's redeemed, ready for the next one.
  useEffect(() => {
    if (granted) setCode('')
  }, [granted])

  if (!loaderData.signedIn) {
    return (
      <Card>
        <CardTitle>Sign in to redeem a code</CardTitle>
        <div>
          <ButtonLink to="/login?returnTo=%2Faccount%2Fredeem">Sign in</ButtonLink>
        </div>
      </Card>
    )
  }

  return (
    <>
      <h1 className="m-0 text-(length:--ab-font-size-32)">Redeem code</h1>
      <Card>
        {result?.error ? <Callout tone="error">{result.error}</Callout> : null}
        {granted ? <Redeemed items={granted} /> : null}
        <fetcher.Form method="post" className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end" noValidate>
          <Field
            label="Code"
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            value={code}
            onChange={e => setCode(e.target.value)}
            className="[&_input]:font-mono [&_input]:tracking-widest"
          />
          <Button type="submit" loading={fetcher.state !== 'idle'}>
            Redeem
          </Button>
        </fetcher.Form>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-(length:--ab-font-size-14) text-secondary">Try a sample code:</span>
          {SAMPLE_CODES.map(c => (
            <Button key={c} type="button" variant="secondary" size="sm" className="font-mono" onClick={() => setCode(c)}>
              {c}
            </Button>
          ))}
        </div>
      </Card>
    </>
  )
}

/** Success message with what the code granted. */
function Redeemed({ items }: { items: string[] }) {
  return (
    <Callout tone="success">
      Code redeemed.
      {items.length > 0 ? (
        <>
          {' '}
          You got:
          <ul className="mt-2 mb-0 list-disc pl-5">
            {items.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </>
      ) : null}{' '}
      <Link to="/account/items">See your items</Link>
    </Callout>
  )
}
