import { ConfigApi, CountryApi, InputValidationsApi, ThirdPartyCredentialApi, UsersApi } from '@accelbyte/sdk-iam'
import { ags } from './ags'
import { agsError } from './ags-error'
import { WEB_LOGIN_PLATFORMS, type WebLoginPlatform } from './platforms'
import type { FieldName, ValidationRules } from './validation'

/** Namespace settings that shape the sign-in and registration forms, from IAM's public endpoints. */

export type RegistrationConfig = {
  usernameDisabled: boolean
  uniqueDisplayNameEnabled: boolean
  mandatoryEmailVerification: boolean
}

export async function getConfigFlag(key: string): Promise<boolean> {
  const { data } = await ConfigApi(ags()).getConfig_ByConfigKey_v3(key)
  return (data.result as Record<string, unknown> | undefined)?.[key] === true
}

export async function getRegistrationConfig(): Promise<RegistrationConfig> {
  const [usernameDisabled, uniqueDisplayNameEnabled, mandatoryEmailVerification] = await Promise.all([
    getConfigFlag('usernameDisabled'),
    getConfigFlag('uniqueDisplayNameEnabled'),
    getConfigFlag('mandatoryEmailVerificationEnabled')
  ])
  return { usernameDisabled, uniqueDisplayNameEnabled, mandatoryEmailVerification }
}

const FIELDS: FieldName[] = ['email', 'password', 'username', 'displayName']

export async function getValidationRules(): Promise<ValidationRules> {
  const { data } = await InputValidationsApi(ags()).getInputValidations_v3({ languageCode: 'en-US' })
  const rules: ValidationRules = {}
  for (const { field, validation } of data.data ?? []) {
    if (!FIELDS.includes(field as FieldName)) continue
    rules[field as FieldName] = {
      minLength: validation.minLength ?? 0,
      maxLength: validation.maxLength ?? 256,
      regex: validation.regex ?? '',
      hints: (validation.description?.message ?? []).filter(Boolean)
    }
  }
  return rules
}

export async function getCountries() {
  const { data } = await CountryApi(ags()).getCountries_v3()
  return data.sort((a, b) => a.name.localeCompare(b.name))
}

/** Active platforms a player can sign in with from a website. Empty if IAM can't list them. */
export async function getSocialPlatforms(): Promise<WebLoginPlatform[]> {
  try {
    const { data } = await ThirdPartyCredentialApi(ags()).getPlatformsClientsActive_v3()
    const active = new Set(data.filter(p => p.IsActive).map(p => p.PlatformId))
    return (Object.keys(WEB_LOGIN_PLATFORMS) as WebLoginPlatform[]).filter(id => active.has(id))
  } catch {
    return []
  }
}

/** True if a username or unique display name is free. IAM answers 404 when nobody has it. */
export async function isAvailable(field: 'username' | 'uniqueDisplayName', query: string): Promise<boolean> {
  try {
    await UsersApi(ags()).getUsersAvailability_v3({ field, query })
    return false
  } catch (error) {
    if (agsError(error).status === 404) return true
    throw error
  }
}
