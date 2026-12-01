# Player Portal Sample

A sample website for AccelByte Gaming Services (AGS) public cloud: a Login
Website and a Player Portal, built with React Router (framework mode) and the
AGS TypeScript SDK. Pages call AGS from the browser through a small proxy on
this app's server, which adds the player's token. The tokens live in HttpOnly
cookies, so page scripts never see them. There is no database, no Redis and no
secret to configure.

## What it covers

| Area | Pages |
|---|---|
| Sign-in | Email or username and password, social login, registration with email verification, forgot and reset password, sign out |
| Account | Profile (display name, country), change email, change password |
| Linked accounts | List, link and unlink platforms. A headless account (platform sign-in only) can't unlink, and can add an email and password instead |
| Items | Owned items (entitlements) and virtual currency balances |
| Redeem code | Redeem a campaign code and see what it granted |
| Privacy | Request and download a copy of your data, delete your account or cancel the deletion |

Pages render signed out. Only the actions need a signed-in player.

## Quick start

Requirements: Node 22.22 or later.

1. Install dependencies: `npm install`
2. Create the IAM client and `.env`. With the
   [AGS CLI](https://github.com/AccelByte/ags-cli) signed in (`ags auth login`)
   as an admin of your namespace:

   ```sh
   scripts/create-iam-client.sh <your-namespace> http://localhost:5173
   ```

   Or create a **Public** client in the Admin Portal with redirect URI
   `http://localhost:5173/auth/callback`, then copy `.env.example` to `.env`
   and fill it in.
3. Check the setup: `npm run check:ags`
4. Run it: `npm run dev`, then open http://localhost:5173

## Optional AGS setup

Each feature works on its own. Set up the ones you want to try.

- **Social login and linking.** Configure the platform's credentials in the
  namespace for web login. For Google, set the Redirect URI to
  `<AGS base URL>/iam/v3/platforms/google/authenticate`, and add that address
  to the Authorized redirect URIs in Google Cloud Console.
- **Redeem codes.** The Redeem code page suggests `STARTERPACK`, `FREECOINS`,
  `POTIONS` and `GOLDBADGE` (`SAMPLE_CODES` in `app/routes/redeem.tsx`). To
  create them, with the items and campaigns they grant, run
  `npx tsx scripts/create-redeem-codes.ts <your-namespace>` with the AGS CLI
  signed in. The namespace needs a published store. Or change the list to your
  own codes.
- **Privacy.** Data download and account deletion use the GDPR service, which
  emails the player. The namespace needs email set up, and the player needs an
  email and password.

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
