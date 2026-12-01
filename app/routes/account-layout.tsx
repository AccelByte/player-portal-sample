import { Form, Link, NavLink, Outlet } from 'react-router'
import { Button } from '~/components/ui/Button'
import { cx } from '~/components/ui/cx'
import { getMe } from '~/lib/ags'
import { useSubmitting } from '~/lib/pending'
import type { Route } from './+types/account-layout'

/** The account area's sections. Add a page here and in routes.ts. */
const NAV = [
  { to: '/account', label: 'Profile' },
  { to: '/account/password', label: 'Change password' },
  { to: '/account/linked-accounts', label: 'Linked accounts' },
  { to: '/account/items', label: 'Items' },
  { to: '/account/redeem', label: 'Redeem code' },
  { to: '/account/privacy', label: 'Privacy' }
]

export async function clientLoader() {
  return { signedIn: Boolean(await getMe()) }
}

export default function AccountLayout({ loaderData }: Route.ComponentProps) {
  return (
    <Shell signedIn={loaderData.signedIn}>
      <Outlet />
    </Shell>
  )
}

/** Shown while the first page load asks AGS who is signed in. */
export function HydrateFallback() {
  return (
    <Shell signedIn={false}>
      <div className="h-40 animate-pulse rounded-(--ab-radius-8) bg-surface-hover" aria-busy="true" aria-label="Loading" />
    </Shell>
  )
}

/** Shell for the account pages: a top bar, a narrow sidebar and the page. */
function Shell({ signedIn, children }: { signedIn: boolean; children: React.ReactNode }) {
  const signingOut = useSubmitting({ action: '/logout' })

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-(--ab-width-content) items-center justify-between gap-4 px-(--ab-gutter) py-4">
          <Link to="/" aria-label="Home">
            <img src="/logo.svg" alt="AccelByte" width={130} height={28} />
          </Link>
          {signedIn ? (
            <Form method="post" action="/logout" reloadDocument>
              <Button type="submit" variant="secondary" size="sm" loading={signingOut}>
                Sign out
              </Button>
            </Form>
          ) : null}
        </div>
      </header>

      <div className="mx-auto grid max-w-(--ab-width-content) gap-8 px-(--ab-gutter) py-10 md:grid-cols-[12rem_1fr]">
        {signedIn ? (
          <div className="grid content-start">
            {/* A row of tabs on small screens, a column on wider ones. */}
            <nav className="-mx-(--ab-gutter) flex gap-1 overflow-x-auto px-(--ab-gutter) md:mx-0 md:flex-col md:px-0">
              {NAV.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end
                  className={({ isActive }) =>
                    cx(
                      'rounded-control px-3 py-2 text-(length:--ab-font-size-14) whitespace-nowrap no-underline',
                      isActive ? 'bg-surface-hover font-bold text-text' : 'text-secondary hover:text-text'
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
        ) : (
          <div className="hidden md:block" />
        )}
        <main className="grid min-w-0 content-start gap-6">{children}</main>
      </div>
    </div>
  )
}
