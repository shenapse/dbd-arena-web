# Ranking website kit

The [publisher’s ZIP](https://dbd-dev.shena.dev/ranking/website-kit.zip) contains
the [integration guide](docs/ranking-kit/ranking-website-integration.md), schemas
and fictional preview data. The extracted files live in `docs/ranking-kit/`.

**The kit is the sole source of truth for the ranking publisher’s handoff.**
Accept updates through the sync workflow only. Request missing material from
the publisher through the kit. Keep manually maintained copies out of `docs/ref/`.

The website owns the [preview and test fixtures](fixtures/ranking/).
Their [legacy 1v4 references](docs/legacy/ranking/) are frozen until the kit
covers those modes and the website has migrated.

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
