import { ThirdPartyCredentialApi } from '@accelbyte/sdk-iam'
import { isWebLoginPlatform, WEB_LOGIN_PLATFORMS, type WebLoginPlatform } from '~/lib/platforms'
import { createAgsSdk } from './ags.server'

/** The namespace's sign-in platforms, for /auth/platform/:platformId. Cached for a few minutes. */

const TTL_MS = 5 * 60 * 1000
const cache = new Map<string, { value: Promise<unknown>; expiresAt: number }>()

/**
 * Load a value once per TTL. Concurrent callers share one in-flight load, and a
 * load that fails is dropped so the next call tries again.
 */
export function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  if (hit && hit.expiresAt > Date.now()) return hit.value as Promise<T>
  const value = load()
  cache.set(key, { value, expiresAt: Date.now() + TTL_MS })
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key)
  })
  return value
}

/**
 * Platforms switched on in the namespace that a player can sign in with from
 * a website, in a fixed order. Empty if IAM can't be reached, so the sign-in
 * page still works with a password.
 */
export function getSocialPlatforms(): Promise<WebLoginPlatform[]> {
  // Catch outside the cache, so an IAM error isn't remembered as "no platforms".
  return cached('social-platforms', async () => {
    const { data } = await ThirdPartyCredentialApi(createAgsSdk()).getPlatformsClientsActive_v3()
    const active = new Set(data.filter(p => p.IsActive).map(p => p.PlatformId))
    return (Object.keys(WEB_LOGIN_PLATFORMS) as WebLoginPlatform[]).filter(id => active.has(id))
  }).catch(() => [])
}

/** True if a player may start a sign-in with this platform. */
export async function isSocialPlatform(id: string): Promise<boolean> {
  return isWebLoginPlatform(id) && (await getSocialPlatforms()).includes(id)
}
