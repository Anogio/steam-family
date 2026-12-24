# Handover notes

State on 2026-12-24. The application is deployed and running at
<https://web-production-d28b343d.up.railway.app>.

## Needed from you

1. **Sign in with Steam** on the live site and create a family. This is the one step that could not
   be tested, because it needs a real Steam account. It is also the first time production collects a
   real library.
2. **Rotate the Steam API key**, then update it on both services. See
   [deployment.md](deployment.md#variables).
3. **Decide who may sign in.** Any Steam user can currently sign in and create families, because the
   specification does not restrict it. There is no allowlist and no rate limit, and all users share
   the quota of one Steam key.
4. **Turn on database backups** in Railway if you want them. This setup does not configure any.

## Verified

| What                                                               | Where                                   |
| ------------------------------------------------------------------ | --------------------------------------- |
| 114 automated tests, including the specification's 20 scenarios    | Locally and in CI                       |
| All pages and actions, with real Steam libraries                   | Locally, with a session created by hand |
| Real container images                                              | Locally                                 |
| Migrations, health, redirect to Steam, rejection of a forged login | Production                              |
| Worker start, database access, summary and exit code               | Production, with no accounts yet        |

Not verified: a completed Steam login, collection of a real library in production, and a genuinely
private library against the real Steam API. Private libraries are covered by tests with a fake Steam.

## Findings about Steam

- **The key owner's library is always readable with their own key**, probably because Steam lets a
  key read its owner's data. That account cannot be used to test the private library case.
- **Zero playtime for every game** means the member hides their total playtime. Steam does not say
  so explicitly. The interface shows "playtime not shared". Someone who really never played anything
  looks the same. The member can change it in their Steam privacy settings.
- **Some games are hidden by default.** The collection sends `skip_unvetted_apps=false`, otherwise a
  few owned games are missing.

## Decisions the specification left open

- The browser reaches the API through the frontend, at `/api`. Railway domains cannot share cookies
  between services, and this also keeps the backend private.
- The creator's own library is collected when a family is created.
- The last member of a family cannot leave. Delete the family instead.
- Filtering by several tags shows games that have all of them.
- Snapshot rows use a composite primary key instead of a separate id.
- Added beyond the specification: a "Collect now" button, a name search and sorting by name.

## Known limitations

- Members are added by SteamID64 only. Accepting profile links would be a useful next step.
- History grows by about one row per game, per member, per day. Nothing deletes old snapshots.
- `pnpm audit` reports one moderate advisory in `esbuild`, through `drizzle-kit`. It affects
  esbuild's development server, which is not used here, and it is absent from the images.
- Railway deploys a push to `main` even if CI fails.

## Problems met during the work

- The Steam key was pasted twice in a row. Only the 32-character half is valid.
- pnpm 12.3.4 had a critical advisory published on 2026-12-22. The project uses 12.30.1.
- Railway stopped reading `railway.json` on 2026-12-01, so the project uses `.railway/railway.ts`.
