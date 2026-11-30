# Team discussion — 2026-11-25

Two gaps in the studio namespace on Public Cloud, found while building the player portal sample against `bahlil`.

## 1. More login platforms in the studio namespace, starting with Google

**Now:** the Admin Portal can't set up Google in a studio namespace. AAX-4055 covers Facebook, Twitch, Xbox, PlayStation, Steam and Meta Quest only. `bahlil` gets its Google login method through the AGS CLI as a workaround.

**Proposal:** add Google to the login methods a studio namespace can set up in the Admin Portal, plus other common platforms.

**Questions:**
- Which platforms besides Google? Discord, Apple, Epic?
- Is the studio namespace meant to own platform sign-in, or only games?
- Who owns the change: Admin Portal, IAM, or both?
- Does it extend AAX-4055, or need its own work?

## 2. Legal Documents menu in the studio namespace

**Now:** the Admin Portal has no Legal Documents menu in a studio namespace, and Legal refuses to create policies there:

```
Error code 40026: Not allow create legal policy in studio namespace
```

So registration in `bahlil` shows no documents to accept.

**Proposal:** add the Legal Documents menu to the studio namespace and let Legal create policies there.

**Questions:**
- Is the block on purpose (terms belong to each game)?
- If yes, how should players who sign up at the studio level accept terms on Public Cloud? Per game, at first sign-in?
- The sample no longer asks players to accept legal documents at registration (cut from v1 to keep it small, 2026-11-25), so this no longer blocks the sample. It still matters for studios building their own login website on Public Cloud.
