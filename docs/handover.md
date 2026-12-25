# Handover notes

State on 2026-12-25. The application is deployed at
<https://steam-family.anog.fr>. Its DNS records are described in
[deployment.md](deployment.md#domains).

## Needed from you

1. **Rotate the Steam API key**, then update it on both services. See
   [deployment.md](deployment.md#variables).
2. **Turn on database backups** in Railway if you want them. This setup does not configure any.

## Verified

| What                                                               | Where                                   |
| ------------------------------------------------------------------ | --------------------------------------- |
| Automated tests, including the specification's 20 scenarios        | Locally and in CI                       |
| All pages and actions, with real Steam libraries                   | Locally, with a session created by hand |
| Real container images                                              | Locally                                 |
| Migrations, health, redirect to Steam, rejection of a forged login | Production                              |
| Worker start, database access, summary and exit code               | Production, with no accounts yet        |
| Steam sign-in and collection of a real library                     | Production                              |

Private libraries were also checked against the real Steam API, with accounts that hide their games.

## Findings about Steam

- **The key owner's library is always readable with their own key**, probably because Steam lets a
  key read its owner's data. That account cannot be used to test the private library case.
- **The key also reads "friends only" libraries of its owner's friends.** Changing the key to another
  account's can therefore make some libraries unavailable. Friend lists get no such exception.
- **Borrowed games** are missing from the owned games by default. `include_family_licenses=true`, which
  Steam does not document, adds those that were played, with their total playtime. `game_count` leaves
  them out. This was only checked with members of one Steam family.
- **Some played free games** are listed by neither, such as Team Fortress 2 for one account.
- **The key also returns everything its owner ever played** (`ClientGetLastPlayedTimes`, which Steam
  does not document). The answer names no account, so it is matched by comparing playtime. The
  collection works without it.
- **Zero playtime for every game** means the member hides their total playtime. Steam does not say
  so explicitly. The interface shows "playtime not shared". Someone who really never played anything
  looks the same. The member can change it in their Steam privacy settings.
- **Some games are hidden by default.** The collection sends `skip_unvetted_apps=false`, otherwise a
  few owned games are missing.

## Decisions the specification left open

- Any Steam user can sign in and create families. There is no allowlist and no rate limit, and all
  users share the quota of one Steam key.
- The browser calls the API directly, on a subdomain of the frontend, so that they can share the
  session cookie.
- People can be picked while creating a family. Everyone joins at once, then their libraries are
  collected together, four at a time. The creator's own library is included.
- Only people whose library can be read may be added. The browser asks for each person as they are
  picked. The API itself does not refuse others, because a library can become private at any time.
- The last member of a family cannot leave. Delete the family instead.
- Filtering by several tags shows games that have all of them.
- "Unplayed by me" includes games that only other members own.
- Playtime on borrowed games counts like any other. It is stored in the same table, where `is_owned`
  only decides which games the family has and how many each member owns.
- Snapshot rows use a composite primary key instead of a separate id.
- Added beyond the specification: a name search and sorting by name.

## Known limitations

- Steam's API has no search by display name. Members are found among the signed-in user's Steam
  friends, which needs a public friend list, or by profile link, custom URL name or SteamID64.
- "Friends only" libraries can be read only for Steam friends of the API key's owner. Steam sign-in
  gives no access to a user's data.
- The playtime of some free games is only known for the owner of the API key.
- History grows by about one row per game, per member, per day. Nothing deletes old snapshots.
- `pnpm audit` reports one moderate advisory in `esbuild`, through `drizzle-kit`. It affects
  esbuild's development server, which is not used here, and it is absent from the images.

## Problems met during the work

- The Steam key was pasted twice in a row. Only the 32-character half is valid.
- pnpm 12.3.4 had a critical advisory published on 2026-12-22. The project uses 12.30.1.
- Railway stopped reading `railway.json` on 2026-12-01, so the project uses `.railway/railway.ts`.
