# Steam Family Library

Combine the Steam libraries of a group of people, see who owns and plays what, and organize the
games with shared tags. A family here is managed in the application. It is unrelated to Steam's own
Steam Families feature.

## Structure

| Path                  | Content                                                              |
| --------------------- | -------------------------------------------------------------------- |
| `apps/web`            | Next.js frontend. It renders pages.                                  |
| `apps/backend`        | NestJS API, the daily collection worker and the database migrations. |
| `.railway/railway.ts` | The Railway project: services, variables, cron schedule.             |

```text
Browser ──┬── Web (Next.js) ──┐
          │                   │ private network
          └───────────── Backend (NestJS) ── PostgreSQL
                              │                  │
                            Steam ──── Worker (daily cron)
```

Browsers load pages from the frontend and send every action straight to the API. The API must run on
a subdomain of the frontend's host: the session cookie covers that host and its subdomains, because
the frontend's server also needs it to render pages. The API accepts browser requests from the
frontend's origin only.

## Local development

You need Node.js 26, pnpm 12, Docker, and a
[Steam Web API key](https://steamcommunity.com/dev/apikey).

```bash
pnpm install
cp env.example apps/backend/.env   # then fill in STEAM_API_KEY and SESSION_SECRET
pnpm db:up                         # PostgreSQL in Docker, on port 5442
pnpm db:migrate
pnpm dev                           # web on :3000, API on :3001
```

| Command                                      | Purpose                                                          |
| -------------------------------------------- | ---------------------------------------------------------------- |
| `pnpm test`                                  | Unit and integration tests. Integration tests need `pnpm db:up`. |
| `pnpm lint`, `pnpm format`, `pnpm typecheck` | Static checks                                                    |
| `pnpm db:generate --name <change>`           | Create a migration after changing `src/database/schema`          |
| `pnpm --filter @steam-family/backend worker` | Run the daily collection once (after a build)                    |

Integration tests create their own databases and never touch your development data.

## How collection works

- `CollectLibraries` is the only code that collects a library. The daily worker calls it for every
  member. Adding a member or creating a family calls it in the background, and only if the account
  has no successful collection from the last 24 hours.
- A background collection lives in the API process. If the process stops, the daily worker catches up.
- A PostgreSQL advisory lock stops two processes from collecting the same account at once.
- Each account has at most one snapshot per UTC day. A successful collection replaces that day's
  snapshot in one transaction. A failed one changes nothing.
- The family library is computed from each current member's latest snapshot.
- The worker exits with code 1 if any collection failed unexpectedly. Private libraries are expected
  and do not count as failures.

## Steam API limitations

- **Private libraries** come back as an empty object. They are reported as unavailable, never as
  empty.
- **Private playtime.** With "Always keep my total playtime private" enabled, Steam lists the games
  but reports zero minutes for each, without saying so. When every game of a member has zero
  minutes, the interface says "not shared" instead of showing zeros.
- **The API key owner's library** is always visible to their own key, even when it is private to
  everyone else.

## Deployment

See [docs/deployment.md](docs/deployment.md). Open points are in [docs/handover.md](docs/handover.md).
