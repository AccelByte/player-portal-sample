import { UsersApi } from '@accelbyte/sdk-iam'
import { Form } from 'react-router'
import logo from '~/assets/logo.svg'
import { Button, ButtonLink } from '~/components/ui/Button'
import { Card, CardTitle } from '~/components/ui/Card'
import { ags, getMe } from '~/lib/ags'
import { useSubmitting } from '~/lib/pending'
import type { Route } from './+types/home'

export const meta: Route.MetaFunction = () => [{ title: 'Player Portal' }, { name: 'description', content: 'Manage your account.' }]

export async function clientLoader() {
  const me = await getMe()
  if (!me) return { me: null, platforms: [] }
  // A headless account has no name of its own; the linked platform account usually does.
  if (me.uniqueDisplayName || me.displayName) return { me, platforms: [] }
  const { data } = await UsersApi(ags())
    .getPlatforms_ByUserId_v3(me.userId)
    .catch(() => ({ data: { data: [] } }))
  return { me, platforms: data.data }
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { me, platforms } = loaderData
  let greeting: string | null = null
  if (me) {
    const name = me.uniqueDisplayName || me.displayName || platforms.find(p => p.displayName)?.displayName
    greeting = name ? `Signed in as ${name}.` : "You're signed in."
  }
  return <HomeCard signedIn={Boolean(me)}>{greeting ? <p className="m-0 w-full text-secondary">{greeting}</p> : null}</HomeCard>
}

export function HydrateFallback() {
  return <HomeCard signedIn={null} />
}

/** `signedIn` is null while the first page load asks AGS. */
function HomeCard({ signedIn, children }: { signedIn: boolean | null; children?: React.ReactNode }) {
  const signingOut = useSubmitting({ action: '/logout' })
  return (
    <main className="mx-auto grid min-h-dvh max-w-(--ab-width-form) content-center gap-8 px-(--ab-gutter) py-16">
      <img src={logo} alt="AccelByte" width={160} height={34} />
      <Card>
        <CardTitle>Player Portal</CardTitle>
        <p className="m-0 text-secondary">Sign in to manage your account, linked platforms, codes and privacy settings.</p>
        {signedIn === null ? <div className="h-11 animate-pulse rounded-(--ab-radius-8) bg-surface-hover" aria-busy="true" /> : null}
        {signedIn === true ? (
          <div className="flex flex-wrap items-center gap-3">
            {children}
            <ButtonLink to="/account">Go to your account</ButtonLink>
            <Form method="post" action="/logout" reloadDocument>
              <Button type="submit" variant="secondary" loading={signingOut}>
                Sign out
              </Button>
            </Form>
          </div>
        ) : null}
        {signedIn === false ? (
          <div className="flex flex-wrap gap-3">
            <ButtonLink to="/login">Sign in</ButtonLink>
            <ButtonLink to="/register" variant="secondary">
              Create an account
            </ButtonLink>
          </div>
        ) : null}
      </Card>
    </main>
  )
}
