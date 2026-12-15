# Render a leaderboard from public ranking files

The website needs one setting, the index URL. It reads public JSON with
ordinary HTTP GET requests. The publisher calculates eligibility, scores and
ranks. The website needs no R2 credentials, database, private catalog or
ranking model.

Keep discovery and version checks in the data loader. Give the season picker
the available seasons and give the standings view one complete snapshot at a
time. The view can render standings and match details without knowing where
the files live.

## Choose the index

For development, extract the [website kit](https://dbd-dev.shena.dev/ranking/website-kit.zip)
and start with the [local preview](examples/README.md#website-preview).
The kit contains fictional data and can preview changes before they go live.
Download it again when the contract changes.

| Environment | Index setting |
|---|---|
| Production | Use `https://dbd-data.shena.dev/ranking/index.json` from `https://dbd-arena-web.pages.dev`. Coordinate any change of website origin with the publisher so they can update CORS. |
| Local development with live data | Use `/ranking/index.json`. Configure your dev server to proxy the entire `/ranking/` prefix to the production data host, preserving the path. |
| Local review or Pages preview | Serve the [fictional publication](examples/README.md#website-preview) with the website. Preview origins cannot fetch live data through the production CORS policy. |

## Load a season

1. Build the publication menu from index `3.0` alone. For each entry in
   `publications`, show `label` as plain text and use `publication_id` as
   the selection key. Keep the supplied order. An empty list means there is
   nothing published yet. Fetch only the chosen entry's `manifest_path`.
2. Read the selected manifest. Offer its top-level `season` first, then
   `past_seasons[].season` in the supplied order. Use the top-level entry
   for the latest snapshot even when its season has ended. It can stay there
   until the next season publishes.
3. Check the selected entry's `snapshot_schema_version` before downloading
   its `snapshot_path`. A past season can use an older version. Resolve
   each path against the file containing it, including references inside
   the snapshot. Treat IDs as opaque, case-sensitive strings.

Try the following in the browser console on the
[local preview](examples/README.md#website-preview). It shows the request
sequence for the first publication. Pass a season ID from the manifest as
the second argument to load a specific season.

```js
async function readJson(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
  return response.json()
}

async function preview(indexPath, seasonId) {
  const indexUrl = new URL(indexPath, location.href)
  const index = await readJson(indexUrl)
  console.table(index.publications, ["publication_id", "label", "competition_id"])
  const publication = index.publications[0]
  if (!publication) return null

  const manifestUrl = new URL(publication.manifest_path, indexUrl)
  const manifest = await readJson(manifestUrl)
  const entries = [manifest, ...manifest.past_seasons]
  const selected = seasonId === undefined
    ? manifest
    : entries.find(entry => entry.season.season_id === seasonId)
  if (!selected) throw new Error("Season unavailable")

  return readJson(new URL(selected.snapshot_path, manifestUrl))
}

const snapshot = await preview("/examples/ranking/index.json")
```

For production, check the [format versions and cross-file rules](ranking-system-data-schema.md#81-locating-snapshots)
before displaying data. Check the deployment and publication IDs throughout,
then match the snapshot's season, generation time and version against the
**selected entry**. Reject unsupported major versions of the index, manifest
or snapshot. The [public schemas](ranking-system-data-schema.md#9-current-limits)
describe file shapes. Cross-file checks require the loader.

### Group publications by game mode

The production and preview deployments use `dbd-1v1-symmetric` for symmetric
1v1 and `killer` for its killer category. Match the full IDs. Never split an
ID or parse a label. For example, with the index already loaded:

```js
const duels = index.publications
  .filter(entry => entry.competition_id === "dbd-1v1-symmetric")
  .map(entry => ({
    publication: entry,
    killerId: entry.scope.find(item => item.category_id === "killer")?.value_id
  }))
```

Keep unknown competitions in a general list until their mapping is defined.
An empty scope covers the whole competition. When loading a season, check
its competition and scope IDs against the index as described in the
[cross-file rules](ranking-system-data-schema.md#81-locating-snapshots).

During rollout, a cached `2.0` index can still supply a flat menu using
`label`. Enable grouping once `3.0` arrives. Index `1.0` lacks labels too.
Keep version checks separate for the index, manifest and snapshot.

## Render the snapshot

Use `publication.label` for the heading, `season.label` for the season and
`generated_at` for “Last updated”. A null `season.ends_at` means play has
not yet frozen. Render all public strings as plain text. Build lookup maps
from this snapshot's `profiles` and `included_matches`, keyed by their IDs.

Render `boards` and each board's `rows` in order. Show the board label and
an empty state when there are no rows. The [board and row contract](ranking-system-data-schema.md#4-boards-eligibility-and-rows)
defines the values below.

| Display | Source |
|---|---|
| Place | Use `row.rank` verbatim. Preserve ties and skipped ranks, including after filtering or pagination. |
| Competitor | Resolve `row.profile_id` to `profile.display_name`. Names can repeat. A [group](ranking-system-data-schema.md#5-public-profiles) occupies one row. |
| Score | Show `row.display_score` under `board.score_definition.label`. Use its description to explain the scale and supported comparisons. |
| Results | For each `result_metrics` entry, show `metric.label` and `row.result_counts[metric.id]`. Keep zeroes visible. |
| Matches and opponents | Use `row.included_match_ids.length` and `row.opponent_count` respectively. Repeat encounters can make these differ. |
| Rules | Show `methodology_description` and the board description. Read structured eligibility only under a supported extension. |

## Add optional details

Check the schema ID and version on each reference independently. With an
unknown extension or evidence contract, keep the base standings and omit
the details that depend on that contract.

- **Eligibility.** The [DBD extension](ranking-extension-dbd-1.0.md) defines
  `board.eligibility.description` and `row.eligible_match_count`. The entry
  threshold applies to a separate rating. Never filter rows by comparing
  the displayed score with that threshold.
- **Match history.** Follow the row's match IDs into
  [included matches](ranking-system-data-schema.md#6-included-match-summaries).
  Resolve each side's participant IDs through the same profile map. A null
  `played_at` means the time is unknown. List order does not imply chronology.
- **Symmetric 1v1.** Under the [1v1 evidence contract](ranking-evidence-dbd-1v1-symmetric.md),
  match `public_facts.winner_side_id` to the side in that match. Read
  `rounds_won_by_side` by side ID. A player can change seats between duels.

## Refresh and recover

The server sends cache lifetimes in the `Cache-Control` header. Refresh
days can vary between publications.

- Respect HTTP caching. Recheck the index for publication changes and the
  active manifest while the page is visible. Fetch another snapshot only
  when the selected path changes. An unchanged generation time can be
  normal for several days.
- On first-load failure, offer a retry. On refresh failure, keep the last
  good snapshot for that selection with its timestamp and a warning.
  Swap in a replacement only after validation. Discard late responses for
  an earlier selection.
- Save publication and season IDs in website links. Resolve them again on
  load because replaced snapshot URLs can expire. If a requested season is
  unavailable, show a message and offer the available seasons.
