# Ranking website kit

The [publisher’s ZIP](https://dbd-dev.shena.dev/ranking/website-kit.zip) contains
the [integration guide](docs/ranking-kit/ranking-website-integration.md), schemas
and fictional preview data. The extracted files live in `docs/ranking-kit/`.

**The kit is the sole source of truth for the ranking publisher’s handoff.**
Accept updates through the sync workflow only. Request missing material from
the publisher through the kit. Keep manually maintained copies out of `docs/ref/`.

The website owns the [per-mode preview and test fixtures](fixtures/ranking/).
Their [legacy 1v4 references](docs/legacy/ranking/) are frozen until the kit
covers those modes and the website has migrated.

## Preview published seasons

Run `npm run dev` and open [/preview/leaderboards/](http://localhost:4321/preview/leaderboards/).
These unlisted pages use JavaScript. They default to the fictional Wraith publication
served from `/ranking-kit/examples/ranking/index.json`. Like the per-mode previews,
the umbrella page shows one card per publication with its current leaders, and
each card leads to that publication's leaderboard page at
`/preview/leaderboards/leaderboard/?publication=<ID>`. Select a season there and
copy the address to share the selection. The 1v4 preview URLs still use the
website fixtures.

## Published 1v1 leaderboards

[/game-modes/1v1-symmetric/leaderboards/](http://localhost:4321/game-modes/1v1-symmetric/leaderboards/)
is published: it is in the sidebar under Leaderboards → 1v1 Leaderboards, linked
from the game mode's overview, searchable and indexed. It reads the live ranking
index in R2 and keeps its symmetric 1v1 publications, one card per killer,
with leaderboard pages at
`/game-modes/1v1-symmetric/leaderboards/leaderboard/?publication=<ID>`. To
tell a publication's game mode, these pages load every publication's current
snapshot. They show only what the index publishes: a season nobody is
eligible for yet shows its empty board and eligibility requirements, and an
index that cannot be read is an error with a retry button. The pages are in
English; `/ja/` and `/ko/` copies keep the sidebar in the reader's language
and say the content is not translated yet.

The sidebar lists one entry per killer under 1v1 Leaderboards, from
`SYMMETRIC_LEADERBOARD_KILLERS` in `astro.config.mjs`. The sidebar is built
ahead of time, so that list is kept by hand: add or drop a killer when the
publisher does.

The dev server and browser-test builds also carry the unlisted
[/preview/leaderboards/1v1-symmetric/](http://localhost:4321/preview/leaderboards/1v1-symmetric/),
the same pages with fictional sample standings from the
[website fixtures](fixtures/ranking/), marked as a sample. Deployable builds
leave it out, with the fictional index it reads.

- A killer the live index does not publish, or every killer when the index
  cannot be read, gets the fixture's whole publication, served by the site as
  a fictional index at `/ranking-samples/1v1-symmetric/index.json`. Live and
  sample killers are listed together, by name.
- A live season in progress that no player is eligible for yet keeps its
  season and shows the fixture's players, matches and scores. The first
  eligible player replaces them.

Set `PUBLIC_RANKING_INDEX_URL` before starting Astro or building the site.
It applies to both the index-wide and the 1v1 pages. The live index admits
browser reads from the production origin only: a new origin, such as a custom
domain, must be agreed with the publisher before the 1v1 pages move to it.

| Environment | Index-wide pages | 1v1 pages |
| --- | --- | --- |
| Local (`npm run dev`) | Bundled kit; `PUBLIC_RANKING_INDEX_URL=/ranking/index.json` reads live data through the dev server proxy | Live data through the dev server proxy |
| Pages preview | Bundled kit | Live index; its CORS policy refuses preview origins, so the pages show the load error |
| Approved production origin `https://dbd-arena-web.pages.dev` | Bundled kit, or `PUBLIC_RANKING_INDEX_URL=https://dbd-data.shena.dev/ranking/index.json` | Live index |

The browser follows index 3.0 or 2.0 and manifest 2.0 paths, then checks the
selected snapshot against the bundled schemas and manifest. With index 3.0, it
also checks the snapshot's competition and scope IDs against the index entry.
Index 2.0 is still read because a cache can serve it during the 3.0 rollout.
It supports snapshots 1.0,
1.1, 2.0 and 3.0. Unknown extensions and evidence formats retain base standings.
When visible, the leaderboard page rechecks the index and manifest every five minutes and
on return to the tab. A failed refresh keeps the selected season’s last valid
standings and timestamp visible.

## Sync the kit

With Python 3.9+ available as `python3`, run either command from the repository root.

| Command | Behavior |
| --- | --- |
| `npm run ranking:check` | Report differences against the working tree. Exit 0 when current, 1 for changes, 2 on failure. |
| `npm run ranking:sync` | Download, validate and replace the managed directory, including removal of obsolete files. |

Keep local notes outside `docs/ranking-kit/`. Review changes with
`git status --short -uall docs/ranking-kit` and `git diff -- docs/ranking-kit`.
Normal builds and tests use local files and do not fetch the ZIP.

The importer accepts Markdown and JSON, checks archive paths and sizes, parses
JSON and follows the preview index through manifests to current and past
snapshots. It checks for corresponding versioned schemas. Review schema changes
for application compatibility before merging. To run the offline importer tests,
use `python3 -B -m unittest discover -s tests/scripts`.

## Automatic updates

[Sync ranking kit](.github/workflows/sync-ranking-kit.yml) runs daily at
00:17 UTC (09:17 JST) or manually from GitHub Actions. It keeps a single
review PR on `chore/sync-ranking-kit` against the default branch. The PR lists
added, changed and removed files. Updates require a human merge.

Under **Settings → Actions → General → Workflow permissions**, allow GitHub
Actions to create pull requests. The workflow uses the built-in GitHub token.
See the [action’s setup notes](https://github.com/peter-evans/create-pull-request#workflow-permissions)
for permissions and CI trigger limitations.
