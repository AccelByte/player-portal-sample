import type { ReactNode } from 'react'
import { Link } from 'react-router'
import logo from '~/assets/logo.svg'

/** Narrow centred page for sign-in, registration and 2FA. */
export function AuthLayout({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-(--ab-width-form) content-center gap-8 px-(--ab-gutter) py-12">
      <Link to="/" aria-label="Home" className="w-fit">
        <img src={logo} alt="AccelByte" width={160} height={34} />
      </Link>
      <section className="grid gap-6 rounded-card border border-border bg-surface p-6 sm:p-8">
        <header className="grid gap-2">
          <h1 className="m-0 text-(length:--ab-font-size-32)">{title}</h1>
          {intro ? <p className="m-0 text-secondary">{intro}</p> : null}
        </header>
        {children}
      </section>
    </main>
  )
}

/** AuthLayout with a placeholder, for a page's HydrateFallback. */
export function AuthLayoutLoading({ title }: { title: string }) {
  return (
    <AuthLayout title={title}>
      <div className="h-48 animate-pulse rounded-(--ab-radius-8) bg-surface-hover" aria-busy="true" aria-label="Loading" />
    </AuthLayout>
  )
}
