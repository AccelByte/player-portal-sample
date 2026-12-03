/**
 * Sets up the redeem codes the Redeem code page suggests (SAMPLE_CODES in
 * app/routes/redeem.tsx): the COIN currency, three items in category
 * /portal-sample, published, and one campaign with one code each. Anything
 * that already exists is kept, so it's safe to run again.
 *
 * Meant for a fresh studio: it creates a store if there is none and publishes
 * every change in the draft store. In a studio with its own catalog, list your
 * own codes in SAMPLE_CODES instead.
 *
 * Needs the AGS CLI signed in as an admin of the studio namespace.
 *
 * Run: npx tsx scripts/create-redeem-codes.ts <studio-namespace>
 */
import { execFileSync } from 'node:child_process'

const namespace = process.argv[2] ?? ''
if (!namespace) {
  console.error('Usage: npx tsx scripts/create-redeem-codes.ts <studio-namespace>')
  process.exit(1)
}

const CURRENCY = 'COIN'
const CATEGORY = '/portal-sample'

const ITEMS = {
  coins: {
    sku: 'portal-sample-coins',
    name: 'Portal Sample Coins',
    title: '100 Coins',
    itemType: 'COINS',
    entitlementType: 'CONSUMABLE',
    useCount: 100,
    targetCurrencyCode: CURRENCY
  },
  potion: {
    sku: 'portal-sample-potion',
    name: 'Portal Sample Potion',
    title: 'Potion',
    itemType: 'INGAMEITEM',
    entitlementType: 'CONSUMABLE',
    useCount: 1
  },
  badge: {
    sku: 'portal-sample-badge',
    name: 'Portal Sample Gold Badge',
    title: 'Gold Badge',
    itemType: 'INGAMEITEM',
    entitlementType: 'DURABLE'
  }
}

type ItemKey = keyof typeof ITEMS

const CODES: { code: string; campaign: string; items: [ItemKey, number][] }[] = [
  {
    code: 'STARTERPACK',
    campaign: 'Portal sample starter pack',
    items: [
      ['coins', 1],
      ['potion', 3],
      ['badge', 1]
    ]
  },
  { code: 'FREECOINS', campaign: 'Portal sample coins', items: [['coins', 1]] },
  { code: 'POTIONS', campaign: 'Portal sample potions', items: [['potion', 3]] },
  { code: 'GOLDBADGE', campaign: 'Portal sample gold badge', items: [['badge', 1]] }
]

/** Runs `ags platform ...` and returns its JSON, or null when AGS answers not found. */
function ags(args: string[], body?: unknown): any {
  const input = body === undefined ? undefined : JSON.stringify(body)
  const jsonArgs = input === undefined ? [] : ['--json', '@-']
  try {
    const out = execFileSync('ags', ['--format', 'json', '--yes', 'platform', ...args, '--namespace', namespace, ...jsonArgs], {
      input,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe']
    })
    return out.trim() ? JSON.parse(out) : null
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: string; stderr?: string }
    if (/does not exist|not found/i.test(`${stdout}${stderr}`)) return null
    throw new Error(`ags platform ${args.join(' ')} failed:\n${stdout || stderr}`)
  }
}

type Store = { storeId: string; title: string; published: boolean; defaultRegion: string; defaultLanguage: string }

// Items go in the draft store, like Admin Portal edits, then get published.
const stores: Store[] = ags(['stores', 'list'])
let store = stores.find(s => !s.published)
let unpublished = false
if (store) {
  console.log(`✓ Store ${store.title}`)
} else {
  store = ags(['stores', 'create'], {
    title: 'Player portal sample',
    defaultLanguage: 'en',
    defaultRegion: 'US',
    supportedLanguages: ['en'],
    supportedRegions: ['US']
  }) as Store
  console.log(`+ Store ${store.title}`)
}
const storeId: string = store.storeId
const region: string = store.defaultRegion
const language: string = store.defaultLanguage

const currencies: { currencyCode: string }[] = ags(['currencies', 'list'])
if (currencies.some(c => c.currencyCode === CURRENCY)) {
  console.log(`✓ Currency ${CURRENCY}`)
} else {
  ags(['currencies', 'create'], { currencyCode: CURRENCY, currencySymbol: 'C', currencyType: 'VIRTUAL', decimals: 0 })
  console.log(`+ Currency ${CURRENCY}`)
}

if (ags(['categories', 'get', '--store-id', storeId, '--category-path', CATEGORY])) {
  console.log(`✓ Category ${CATEGORY}`)
} else {
  ags(['categories', 'create', '--store-id', storeId], {
    categoryPath: CATEGORY,
    localizationDisplayNames: { [language]: 'Portal sample' }
  })
  unpublished = true
  console.log(`+ Category ${CATEGORY}`)
}

const itemIds = {} as Record<ItemKey, string>
for (const [key, { title, ...item }] of Object.entries(ITEMS) as [ItemKey, (typeof ITEMS)[ItemKey]][]) {
  const existing = ags(['items', 'get-by-sku', '--store-id', storeId, '--sku', item.sku])
  if (existing) {
    itemIds[key] = existing.itemId
    console.log(`✓ Item ${item.name}`)
    continue
  }
  const created = ags(['items', 'create', '--store-id', storeId], {
    ...item,
    categoryPath: CATEGORY,
    status: 'ACTIVE',
    listable: false,
    purchasable: false,
    sellable: false,
    localizations: { [language]: { title } },
    regionData: { [region]: [{ currencyCode: CURRENCY, currencyNamespace: namespace, currencyType: 'VIRTUAL', price: 0 }] }
  })
  itemIds[key] = created.itemId
  unpublished = true
  console.log(`+ Item ${item.name}`)
}

if (unpublished) {
  ags(['catalog-changes', 'publish-all', '--store-id', storeId])
  console.log(`+ Published store ${store.title}`)
}

for (const { code, campaign, items } of CODES) {
  const found: { id: string; name: string }[] = ags(['campaigns', 'list', '--name', campaign]).data ?? []
  let campaignId = found.find(c => c.name === campaign)?.id
  if (!campaignId) {
    campaignId = ags(['campaigns', 'create'], {
      name: campaign,
      description: "Sample code for the player portal sample's Redeem code page. Anyone can redeem it any number of times.",
      type: 'REDEMPTION',
      redeemType: 'ITEM',
      status: 'ACTIVE',
      maxRedeemCountPerCampaignPerUser: -1,
      maxRedeemCountPerCode: -1,
      maxRedeemCountPerCodePerUser: -1,
      maxSaleCount: -1,
      items: items.map(([key, quantity]) => ({ itemId: itemIds[key], itemName: ITEMS[key].name, quantity }))
    }).id as string
    console.log(`+ Campaign ${campaign}`)
  }
  const codes: { value: string }[] = ags(['campaign-codes', 'list', '--campaign-id', campaignId]).data ?? []
  if (codes.some(c => c.value === code)) {
    console.log(`✓ Code ${code}`)
  } else {
    ags(['campaign-codes', 'create', '--campaign-id', campaignId], { codeValue: code, quantity: 1, batchName: 'Portal sample' })
    console.log(`+ Code ${code}`)
  }
}
