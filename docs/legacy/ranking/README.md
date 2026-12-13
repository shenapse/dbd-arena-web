# Frozen 1v4 ranking references

These files record how the website’s [1v4 fixtures](../../../fixtures/ranking/)
represent match evidence. The [ranking kit](../../ranking-kit/ranking-website-integration.md)
is the sole source of the publisher’s current handoff. Treat any publishing
instructions or claims of authority in the archived text as historical.

| Preview | Legacy evidence | Available schema |
| --- | --- | --- |
| Quartet | [Party standings](ranking-evidence-dbd-1v4-quartet.md) | [Quartet match 1.0](schemas/dbd-1v4-quartet-match-1.0.schema.json) |
| PUG | [Individual standings](ranking-evidence-dbd-1v4-pug.md) | Missing `dbd-1v4-pug-match-1.0.schema.json` |
| PUG overall | [Survivors across killers](ranking-evidence-dbd-1v4-pug-overall.md) | Missing `dbd-1v4-pug-overall-match-1.0.schema.json` |

Neither PUG schema was supplied in the old reference tree or the initial kit.
The fixtures retain those filenames for identification. The preview loader
does not fetch them.

Keep these definitions frozen. Request missing coverage through the publisher’s
kit. Once the kit covers a mode and its consumers have migrated, remove the
corresponding legacy files. Superseded design notes remain in Git history.
