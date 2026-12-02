import { AccelByte, type AccelByteSDK } from '@accelbyte/sdk'
import { UsersApi, type UserResponseV3 } from '@accelbyte/sdk-iam'
import { agsError } from './ags-error'

/**
 * The AGS SDK for browser code. It calls this site's `/api` proxy
 * (app/server/proxy.server.ts), which adds the player's token.
 *
 *   const { data } = await UsersApi(ags()).getUsersMe_v3()
 */
let sdk: AccelByteSDK | undefined

function meta(name: string): string {
  return document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? ''
}

/** Absolute URL of a path on this site, under the path the app is served from (React Router's basename). */
export function appUrl(path: string): string {
  return `${window.location.origin}${meta('base-path').replace(/\/$/, '')}${path}`
}

export function ags(): AccelByteSDK {
  sdk ??= AccelByte.SDK({
    coreConfig: {
      baseURL: appUrl('/api'),
      namespace: meta('ags-namespace'),
      clientId: meta('ags-client-id'),
      redirectURI: appUrl('/auth/callback')
    }
  })
  return sdk
}

/** Basic auth for this app's public IAM client, for the IAM endpoints that ask for it. */
export function clientAuth() {
  return { axiosConfig: { request: { headers: { Authorization: `Basic ${btoa(`${meta('ags-client-id')}:`)}` } } } }
}

let me: Promise<UserResponseV3 | null> | undefined

/**
 * The signed-in player, or null when signed out. Asked once and kept until
 * `forgetMe()`, which the root route calls on every form submission.
 */
export function getMe(): Promise<UserResponseV3 | null> {
  if (!me) {
    const request = UsersApi(ags())
      .getUsersMe_v3()
      .then(
        ({ data }) => data,
        error => {
          if (agsError(error).status === 401) return null
          throw error
        }
      )
    // Don't keep a failure; the next call asks again.
    request.catch(() => {
      if (me === request) me = undefined
    })
    me = request
  }
  return me
}

export function forgetMe(): void {
  me = undefined
}
