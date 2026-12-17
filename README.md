# Player Portal Sample

A sample website for AccelByte Gaming Services (AGS) public cloud: a Login
Website and a Player Portal, built with React Router (framework mode) and the
AGS TypeScript SDK. Pages call AGS from the browser through a small proxy on
this app's server, which adds the player's token. The tokens live in HttpOnly
cookies, so page scripts never see them. There is no database, no Redis and no
secret to configure.

## What it covers

| Area | Pages | AGS docs |
|---|---|---|
| Sign-in | Email or username and password, social login, registration with email verification, forgot and reset password, sign out | [Authentication](https://docs.accelbyte.io/gaming-services/modules/foundations/identity-access/authentication/), [Account integration](https://docs.accelbyte.io/gaming-services/modules/foundations/identity-access/authentication/account-integration/), [Email verification](https://docs.accelbyte.io/gaming-services/modules/foundations/identity-access/accounts/mandatory-email-verification/) |
| Account | Profile (display name, country), change email, change password | |
| Linked accounts | List, link and unlink platforms. A headless account (platform sign-in only) can't unlink, and can add an email and password instead | [How accounts work](https://docs.accelbyte.io/gaming-services/modules/foundations/identity-access/accounts/how-account-works/) |
| Items | Owned items (entitlements) and virtual currency balances | [Entitlements](https://docs.accelbyte.io/gaming-services/modules/online/store-catalog/entitlements/manage-entitlements/), [Wallets](https://docs.accelbyte.io/gaming-services/modules/online/wallets-payments/wallets/manage-wallet/) |
| Redeem code | Redeem a campaign code and see what it granted | [Code redemption](https://docs.accelbyte.io/gaming-services/modules/online/store-catalog/code-redemption/setup-code-redemptions/) |
| Privacy | Request and download a copy of your data, delete your account or cancel the deletion | [Data portability and erasure](https://docs.accelbyte.io/gaming-services/modules/foundations/legal/manage-user-data-portability-and-erasure/) |

Every page uses the [AccelByte Web SDK](https://docs.accelbyte.io/gaming-services/knowledge-base/interfaces-sdks/).

Signed-out players aren't redirected to sign in: each account page shows a
sign-in prompt instead.

## Quick start

Requirements: Node 22.22 or later, and the
[AGS CLI](https://github.com/AccelByte/accelbyte-ags-cli) 0.5.6 or later for the
setup scripts.

1. Install dependencies: `npm install`
2. Sign in to the AGS CLI as an admin of your studio namespace: `ags auth login`
3. Create the IAM client and `.env`:

   ```sh
   scripts/create-iam-client.sh <your-studio-namespace> http://localhost:5173
   ```

   Or [create a **Public** client](https://docs.accelbyte.io/gaming-services/modules/foundations/identity-access/how-to/permissions/create-iam-client/)
   in the Admin Portal with redirect URI `http://localhost:5173/auth/callback`,
   then copy `.env.example` to `.env` and fill it in.
4. Check the setup: `npm run check:ags`
5. Run it: `npm run dev`, then open http://localhost:5173

## Optional AGS setup

Each feature works on its own. Set up the ones you want to try.

- **Email.** Registration, email changes, forgot password and privacy
  requests email the player. Without your own
  [email sender](https://docs.accelbyte.io/gaming-services/getting-started/shared-cloud/email-configuration/),
  AGS sends them from its default name and address. To send from your own
  domain, run
  `npx tsx scripts/create-email-sender.ts <your-studio-namespace> no-reply@yourdomain.com "Your Studio"`.
  It prints DNS records that **you add to your domain yourself**. Run it again
  once they're in, and it verifies the domain.
- **Social login and linking.** Configure the platform's credentials in the
  studio namespace for web login. For Google, set the Redirect URI to
  `<AGS base URL>/iam/v3/platforms/google/authenticate`, and add that address
  to the Authorized redirect URIs in Google Cloud Console. See
  [Google identity](https://docs.accelbyte.io/gaming-services/modules/foundations/identity-access/authentication/google-identity/).
- **Redeem codes.** The Redeem code page suggests `STARTERPACK`, `FREECOINS`,
  `POTIONS` and `GOLDBADGE` (`SAMPLE_CODES` in `app/routes/redeem.tsx`). In a
  fresh studio, run `npx tsx scripts/create-redeem-codes.ts <your-studio-namespace>`.
  It creates the codes and the items they grant,
  plus a store if there is none, and publishes the store. In a studio with its
  own catalog, list your own codes in `SAMPLE_CODES` instead.
- **Privacy.** Data download and account deletion use the GDPR service, which
  emails the player. The player needs an email and password.
- **Studio admins.** Your studio's admins can sign in to your player portal
  with their Admin Portal email and password, since they live in the same
  namespace as your players. Changes they make in it, such as a new email or a
  deletion request, apply to their admin account. The privacy page warns an
  admin before deletion, and the GDPR service refuses to delete the studio's
  only Studio Admin.

## Deploy to AGS Extend

The app runs as an Extend Service Extension app. Extend serves it at
`https://<extend host>/ext-<game-namespace>-<app-name>`, so build the app with
that path in the `BASE_PATH` environment variable. The Dockerfile doesn't build the app: it copies your
local `build` folder.

1. Create the app in a game namespace, on the All-Namespaces VM (`studio-level`):

   ```sh
   ags extend create-app --namespace <game-namespace> --app <app-name> \
     --json '{"scenario":"service-extension","vmSharingConfiguration":"studio-level"}' --wait
   ```

2. Set the variables. The app is deployed in the game namespace, but it signs
   players in and calls AGS in your studio namespace, so the values point at
   two different namespaces:

   | Variable | What it is | Example on AGS Public Cloud |
   |---|---|---|
   | `APP_URL` | Where players reach the app: the origin of the app's `servicePublicURL` (`ags extend get-app-info`), without the path. Its subdomain is the game namespace the app is deployed in. | `https://mystudio-mygame.ext.prod.gamingservices.accelbyte.io` |
   | `AGS_BASE_URL` | The AGS environment the app calls. On AGS Public Cloud each namespace has its own base URL, so its subdomain matches `AGS_NAMESPACE`. | `https://mystudio.prod.gamingservices.accelbyte.io` |
   | `AGS_NAMESPACE` | The studio namespace your players' accounts live in. | `mystudio` |
   | `AGS_CLIENT_ID` | The Public IAM client in the studio namespace, the one you created in Quick start. | |

   ```sh
   ags extend update-var --namespace <game-namespace> --app <app-name> --force --key APP_URL --value https://<extend host>
   ags extend update-var --namespace <game-namespace> --app <app-name> --force --key AGS_BASE_URL --value <AGS base URL>
   ags extend update-var --namespace <game-namespace> --app <app-name> --force --key AGS_NAMESPACE --value <your-studio-namespace>
   ags extend update-var --namespace <game-namespace> --app <app-name> --force --key AGS_CLIENT_ID --value <client ID>
   ```

3. Build the app with the Extend path, upload the image (`--login` signs
   Docker in to the app's registry), then deploy it:

   ```sh
   BASE_PATH=/ext-<game-namespace>-<app-name> npm run build
   ags extend image-upload --namespace <game-namespace> --app <app-name> --image-tag v1 --login
   ags extend deploy-app --namespace <game-namespace> --app <app-name> --json '{"imageTag":"v1"}' --wait
   ```

4. Add `https://<extend host>/ext-<game-namespace>-<app-name>/auth/callback`
   to the IAM client's redirect URIs.

## How it works

```
Browser: clientLoader / clientAction + AGS SDK
   │  /api/<AGS path>, HttpOnly session cookies
   ▼
App server: /api proxy, /auth/* sign-in routes, token refresh
   │  Authorization: Bearer <access token>
   ▼
AGS (IAM, Platform, GDPR, Basic)
```

- **Pages** load and submit data in the browser with the AGS SDK, pointed at
  `<origin>/api`. The network tab shows AGS's own requests and JSON.
- **The `/api` proxy** (`app/server/proxy.server.ts`) adds the token from the
  session cookie and returns AGS's answer unchanged. AGS only sees server
  calls, so it needs no CORS setup.
- **Sign-in runs on the server** (`app/routes/auth.*`), because it holds the
  PKCE verifier and sets the cookies. The IAM client is Public: PKCE replaces
  the client secret.
- **Tokens refresh** on the server before they expire, once per request.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build |
| `npm start` | Serve the production build (reads `.env` if present) |
| `npm run typecheck` | Generate route types and run TypeScript |
| `npm test` | Unit tests |
| `npm run check:ags` | Check IAM is reachable and accepts the client and redirect URI |
| `npm run format` | Format with oxfmt |

## Not covered

This sample shows a few common flows, not every AGS feature. If your namespace
turns these on, add them yourself:

- **Two-factor authentication.** Players with 2FA on see "This account uses
  two-factor authentication, which this sample does not support."
- **Login queue.** When the queue is active, sign-in shows "Too many players are
  signing in right now."
- **Legal documents.** Registration doesn't ask players to accept terms or a
  privacy policy.

## Security notes

- The IAM client is Public: there is no AGS secret. Give it player-level
  permissions only, never admin ones.
- Tokens are in HttpOnly cookies, sent only to this app. The server never
  trusts the cookie's contents for anything AGS doesn't check itself.
- The `/api` proxy accepts writes only from this app's own origin.
- IAM locks an account after too many failed sign-ins, but this app doesn't
  rate-limit requests itself. In production, rate-limit `/auth/password` and
  the `/api` paths used by registration and forgot password at your host or
  proxy, for example Vercel's firewall rules or nginx `limit_req`.
