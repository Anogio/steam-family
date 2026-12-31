# Steam Family Library

Combine the Steam libraries of a group of people, see who owns and plays what, and organize the
games with shared tags. A family here is managed in the application. It is unrelated to Steam's own
Steam Families feature.

## Structure

| Path                  | Content                                                              |
| --------------------- | -------------------------------------------------------------------- |
| `apps/web`            | Next.js frontend. It renders pages.                                  |
| `apps/backend`        | NestJS API, the daily collection worker and the database migrations. |
| `packages/api-types`  | Types of the API's answers, shared by both.                          |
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

The advisor also needs an OpenAI API key, in `OPENAI_API_KEY`. Without it, everything else works and
the advisor says that it is not available.

| Command                                      | Purpose                                                          |
| -------------------------------------------- | ---------------------------------------------------------------- |
| `pnpm test`                                  | Unit and integration tests. Integration tests need `pnpm db:up`. |
| `pnpm lint`, `pnpm format`, `pnpm typecheck` | Static checks                                                    |
| `pnpm db:generate --name <change>`           | Create a migration after changing `src/database/schema`          |
| `pnpm --filter @steam-family/backend worker` | Run the daily collection once (after a build)                    |

Integration tests create their own databases and never touch your development data.

## How collection works

- The daily worker collects the library of every member.
- Adding people reads their libraries first, and saves them right away. An account whose library cannot
  be read is refused. Only the creator of a family may keep their own library private.
- A successful collection replaces what is known about the account's games in one transaction. A
  failed one changes nothing. The family library shows these current games.
- A game gets an `added_at` date when it first becomes owned. The games of an account's first
  successful collection get none, because nobody knows when they were bought. A game that disappears
  is kept as `removed`, so that it does not look new if it comes back.
- Total playtime is also saved once per UTC day. A later collection on the same day replaces it.
- The worker exits with code 1 if any collection failed unexpectedly. Private libraries are expected
  and do not count as failures.

## How the library works

- It lists the games that a member owns or has played. Borrowed games count like any other playtime.
- Demos and tools are left out.
- The search, filters and sort are kept in the address, so the back button, a reload and a shared link
  show the same games.
- "Unplayed by me" includes games that only other members own.
- Members can write one comment per game, of up to 10,000 characters, with an optional grade from 1 to
  10. Cards show the first 500 characters. Comments belong to the family, and stay when their author
  leaves.
- "Top rated" sorts by the average of those grades, not by the Steam review score. Games with only
  ungraded comments come next, and games without comments last.
- "Most played by me" sorts by the playtime of the user, then by total playtime.
- "Most distinct players" sorts by how many members have played a game, then by total playtime.
- "Discover" shows 3 random games that the user never played and that have a comment, unless their
  average grade is below 6. Searching, filtering or sorting goes back to the normal list. The selection
  is not stored, and is not in the address.
- The library has four views, "Games", "New", "Wishlist" and "Advisor". "New" lists comments and the games that are new to the
  family, newest first, with the same cards as "Games". It can show only one of the two. A game is new
  when every member who owns or owned it got it after joining. Dates are those of the collection that
  found the game, up to a day late. Free games appear when someone first plays them, and games that
  were hidden on Steam appear when their owner shows them again.
- "Wishlist" merges the Steam wishlists of the members, without the games that are in the library. The
  biggest discounts come first, and unreleased games last. Demos, tools and hardware are left out.
  Prices are those of the French store.
- Wishlists and prices are not stored. They come from Steam when someone opens the page, and the API
  remembers them for 10 minutes.
- Wishlisted games can have tags and comments, but no grade. Both stay when someone buys the game. The
  number of games next to a tag only counts the library.
- Filtering by several tags shows the games that have all of them.
- Tag changes show at once and are saved in the background. A change that cannot be saved, even after
  a few attempts, is taken back with a message.
- The API searches, filters, sorts and returns 100 games at a time. With "Group by tag", each group
  is a list of its own, so a game with several tags appears in several groups.
- The site can be installed as an app on phones and computers. It still needs a connection.
- Any Steam user can sign in and create families. Every member has the same rights. The last one cannot
  leave: they delete the family instead.
- A user can be in several families. The site opens the one they joined first, and the family's name in
  the header switches to another.
- The playtime of past days is kept, although nothing shows it yet. It grows by about one row per
  played game, per member, per day.

## How the advisor works

- It is a conversation with a language model, GPT-6 Luna, that helps the user pick their next game. It
  is told to refuse anything else.
- It has three tools, and all only read. `searchGames` is the search of "Games", with the same filters
  and sorts, and can also keep to the games that the user owns. `listWishlist` lists the wishlist of
  the user. They run the same code as the pages. `getSteamDetails` reads the store's summary, tags,
  play modes and device support of games, live from Steam.
- The API gives the tools the user and the family. The model cannot choose them, so it never reaches
  another family.
- Conversations are not stored. The browser keeps the current one while the user stays in the family,
  sends all of it with each question, and loses it on reload. The database only counts the questions
  of each user per day.
- OpenAI receives the questions, and what the tools return: names, playtimes, comments, grades, tags
  and wishlists. The API asks OpenAI not to store the conversations.
- `apps/backend/src/advisor/advisor-limits.ts` holds the limits on the length of a conversation, on searches per
  question, and on questions per day, for each user and for everyone together.
- The answers name the suggested games with their Steam identifiers, and the page shows their cards.
  Identifiers that are neither in the library nor in the wishlist are ignored.

## What to know about Steam

- **Private libraries** come back as an empty object. They are reported as unavailable, never as
  empty.
- **Private playtime.** With "Always keep my total playtime private" enabled, Steam lists the games
  but reports zero minutes for each, without saying so. When every game of a member has zero
  minutes, the interface says "not shared" instead of showing zeros. Someone who never played
  anything looks the same.
- **Borrowed games** are only listed with `include_family_licenses=true`, which Steam does not
  document. It adds the ones that were played, and `game_count` leaves them out.
- **Some games stay missing**, such as demos, betas and a few free games like Team Fortress 2.
  `skip_unvetted_apps=false` avoids losing more.
- **The API key sees more than the public does:** its owner's library, even a private one, and the
  "friends only" libraries of its owner's friends. With another account's key, some of these become
  unavailable. Friend lists get no such exception.
- **Private wishlists** come back as an empty object, like empty ones. Only the `x-eresult` header
  tells them apart, with the code 15.
- **Prices.** What the store calls the best purchase option can be a bundle with other games. The
  site shows the price of the game alone, unless it is only sold in a bundle.
- **Reviews** come from the store's API, which is public but undocumented. They are not stored. If
  Steam does not answer, games show without them.
- **Covers, release dates, and whether something is a game,** come from the same API. They are saved, and refreshed
  weekly by the daily collection and when a member is added. Games that left the store have no cover.
- **Installed sizes** come from the catalog that Steam's desktop client uses, read every day without
  an account through `steam-user`. They are for Windows, in English and without extra content. No size
  shows when Steam lists variants of the same files without saying which one a player gets. A new game
  gets its size with the next daily collection.
- **There is no search by display name.** People are found among the signed-in user's Steam friends,
  which needs a public friend list, or by profile link, custom URL name or SteamID64.
- All users share the quota of one key.

## Deployment

See [docs/deployment.md](docs/deployment.md).
