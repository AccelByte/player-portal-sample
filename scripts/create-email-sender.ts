/**
 * Sets up an email sender, so AGS sends player emails (sign-up codes,
 * password reset, email change, privacy requests) from your own name and
 * domain instead of its default.
 *
 * First run: creates the sender and prints the DNS records to add to your
 * domain. Add them at your DNS provider, then run it again: it checks them
 * and verifies the domain.
 *
 * Needs the AGS CLI 0.5.6 or later, signed in as an admin of the studio namespace.
 *
 * Run: npx tsx scripts/create-email-sender.ts <studio-namespace> <from-address> "<from-name>"
 *   npx tsx scripts/create-email-sender.ts my-studio no-reply@mystudio.com "My Studio"
 */
import { execFileSync } from 'node:child_process'

const [namespace = '', fromAddress = '', fromName = ''] = process.argv.slice(2)
if (!namespace || !fromAddress || !fromName) {
  console.error('Usage: npx tsx scripts/create-email-sender.ts <studio-namespace> <from-address> "<from-name>"')
  process.exit(1)
}

type DnsRecord = { type: string; host: string; data: string; valid: boolean }
type DomainAuthentication = { domain: string; fromAddress: string; isDomainAuthenticated: boolean; dns: Record<string, DnsRecord> }

/** Runs `ags namespace-config email-senders ...` and returns its JSON, or null when there is no sender yet. */
function emailSenders(method: string, body?: unknown): any {
  const input = body === undefined ? undefined : JSON.stringify(body)
  const jsonArgs = input === undefined ? [] : ['--json', '@-']
  try {
    const out = execFileSync(
      'ags',
      ['--format', 'json', '--yes', 'namespace-config', 'email-senders', method, '--namespace', namespace, ...jsonArgs],
      { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    )
    return out.trim() ? JSON.parse(out) : null
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: string; stderr?: string }
    if (/not found|does not exist/i.test(`${stdout}${stderr}`)) return null
    throw new Error(`ags namespace-config email-senders ${method} failed:\n${stdout || stderr}`)
  }
}

const domain = fromAddress.split('@')[1]
const existing = emailSenders('get')
if (existing && existing.fromAddress.split('@')[1] !== domain) {
  console.error(`${namespace} already sends from ${existing.fromAddress}. AGS doesn't allow changing the domain; delete that sender first.`)
  process.exit(1)
}
if (!existing) {
  emailSenders('create', { fromAddress, fromName })
  console.log(`+ Email sender ${fromName} <${fromAddress}>`)
} else {
  console.log(`✓ Email sender ${existing.fromName} <${existing.fromAddress}>`)
}

let auth: DomainAuthentication = emailSenders('get-domain-authentication')
if (!auth.isDomainAuthenticated && Object.values(auth.dns).every(r => r.valid)) {
  emailSenders('verify-domain')
  auth = emailSenders('get-domain-authentication')
}

if (auth.isDomainAuthenticated) {
  console.log(`✓ Domain ${auth.domain} verified. AGS sends email from ${auth.fromAddress}.`)
} else {
  console.log(`\nAdd these DNS records at your DNS provider for ${auth.domain}, then run this script again to verify:\n`)
  for (const r of Object.values(auth.dns)) {
    console.log(`  ${r.valid ? '✓' : '✗'} ${r.type.toUpperCase()}  ${r.host}  →  ${r.data}`)
  }
  console.log('\nDNS changes can take a while to spread. AGS sends from your address once the domain is verified.')
}
