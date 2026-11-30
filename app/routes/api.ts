import { getUser } from '~/server/auth.server'
import { proxyToAgs } from '~/server/proxy.server'
import type { Route } from './+types/api'

/** `/api/*`: AGS for the browser, answered as AGS answers. See proxy.server.ts. */
export function loader({ request, context }: Route.LoaderArgs) {
  return proxyToAgs(request, getUser(context))
}

export function action({ request, context }: Route.ActionArgs) {
  return proxyToAgs(request, getUser(context))
}
