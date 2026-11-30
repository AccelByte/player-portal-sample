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

export function ags(): AccelByteSDK {
  sdk ??= AccelByte.SDK({
    coreConfig: {
      baseURL: `${window.location.origin}/api`,
      namespace: meta('ags-namespace'),
      clientId: meta('ags-client-id'),
      redirectURI: `${window.location.origin}/auth/callback`
    }
  })
  return sdk
}

/** Basic auth for this app's public IAM client, for the IAM endpoints that ask for it. */
export function clientAuth() {
  return { axiosConfig: { request: { headers: { Authorization: `Basic ${btoa(`${meta('ags-client-id')}:`)}` } } } }
}

let pendingMe: Promise<UserResponseV3 | null> | undefined

/** The signed-in player, or null when signed out. Loaders in the same navigation share one request. */
export function getMe(): Promise<UserResponseV3 | null> {
  pendingMe ??= UsersApi(ags())
    .getUsersMe_v3()
    .then(
      ({ data }) => data,
      error => {
        if (agsError(error).status === 401) return null
        throw error
      }
    )
    .finally(() => {
      pendingMe = undefined
    })
  return pendingMe
}
