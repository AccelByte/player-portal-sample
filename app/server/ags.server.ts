import { AccelByte, type AccelByteSDK } from '@accelbyte/sdk'
import { getEnv, getRedirectUri } from './env.server'

/**
 * The AGS SDK for server code: sign-in, refresh and the health check. Pages
 * use app/lib/ags.ts, which goes through the /api proxy.
 *
 * Usage:
 *   const sdk = createAgsSdk({ accessToken });
 *   const { data } = await UsersApi(sdk).getUsersMe_v3();
 */
export function createAgsSdk(options: { accessToken?: string } = {}): AccelByteSDK {
  const env = getEnv()
  // A new SDK instance per request: the token is per player, so an instance
  // must never be shared between requests.
  const sdk = AccelByte.SDK({
    coreConfig: {
      baseURL: env.agsBaseUrl,
      clientId: env.agsClientId,
      namespace: env.agsNamespace,
      redirectURI: getRedirectUri()
    },
    axiosConfig: {
      request: {
        timeout: 15_000,
        // Browser-only setting; IAM's own cookies are never used here.
        withCredentials: false
      }
    }
  })
  if (options.accessToken) sdk.setToken({ accessToken: options.accessToken })
  return sdk
}

/**
 * Basic auth for this app's IAM client, for the IAM endpoints that ask for it
 * (revoke). The client is public, so the password part is empty. Pass it per
 * call: OAuth20Api(sdk, clientAuth()).postOauthRevoke_v3({...})
 */
export function clientAuth() {
  const basic = Buffer.from(`${getEnv().agsClientId}:`).toString('base64')
  return { axiosConfig: { request: { headers: { Authorization: `Basic ${basic}` } } } }
}
