/**
 * Messages shown to the player for AGS error codes that need more context than
 * the service message gives. IAM codes are 10xxx, GDPR 13xxx, Platform 3xxxx.
 */
const MESSAGES: Record<number, string> = {
  // IAM
  10138: 'That code is wrong. Check the email and try again.',
  10141: 'This email is already verified.',
  10143: 'Your current password is wrong.',
  10148: 'This code was sent for a different request. Request a new one here.',
  10149: "This code wasn't sent to your email. Request a new one.",
  10152: 'That code is wrong or has expired. Request a new one.',
  10153: 'This email is already used by another account.',
  10213: "Accounts from this country aren't allowed.",
  10237: "You can't change your display name right now.",
  10238: "You can't change your country right now.",
  // GDPR
  13122: 'Your password is wrong.',
  13261: "Your data isn't ready yet.",
  13276: "Your account deletion has already started and can't be cancelled.",
  13283: 'Preparing your data failed. Request it again.',
  13303: "You're your studio's only Studio Admin. Assign another Studio Admin in the Admin Portal before deleting your account.",
  // Platform
  31177: 'You already own what this code gives.',
  37142: "This code doesn't exist.",
  37172: 'This code is no longer active.',
  37173: 'This code is no longer active.',
  37174: 'This code has been fully redeemed.',
  37175: 'You already redeemed this code.',
  37179: "You've already redeemed a code from this campaign."
}

/** Turn an AGS answer into text for the player. */
function playerMessage(status: number, errorCode: number, raw: string): string {
  // The deletion request answers a wrong password with the general code 20002.
  const code = raw.includes('validate user IAM with invalid password') ? 13122 : errorCode
  const known = MESSAGES[code]
  if (known) return known
  if (status === 429) return 'Too many attempts. Wait a minute and try again.'
  if (status >= 500) return `The server couldn't finish this request (HTTP ${status}). Try again later.`
  // IAM messages read "unable to <action>: <reason>, userID: <id>"; keep the reason.
  const reason = raw
    .replace(/^unable to [^:]+: /, '')
    .replace(/, userID: \w*/, '')
    .trim()
  return sentence(reason)
}

/** Capitalize and end with a period, like the messages above. */
function sentence(text: string): string {
  const capitalized = text.charAt(0).toUpperCase() + text.slice(1)
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`
}

/** What AGS answered to a failed SDK call: HTTP status, AGS error code and a message for the player. */
export function agsError(error: unknown): {
  status: number
  errorCode: number
  message: string
} {
  const response = (error as { response?: { status?: number; data?: Record<string, unknown> } }).response
  const body = response?.data ?? {}
  const status = response?.status ?? 502
  const errorCode = Number(body.errorCode ?? 0)
  const raw = String(body.errorMessage ?? body.error_description ?? (error as Error).message ?? 'Unknown error')
  return { status, errorCode, message: playerMessage(status, errorCode, raw) }
}
