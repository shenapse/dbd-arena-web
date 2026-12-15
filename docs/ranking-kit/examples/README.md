# Ranking examples

## Website preview

Start at [the fixture index](ranking/index.json) to exercise the
[website loading flow](../ranking-website-integration.md#load-a-season).
This fictional Wraith publication uses index `3.0`, manifest `2.0`,
snapshot `3.0` and DBD extension `1.1`. The publication ID differs from
the folder name. Follow the supplied paths.

Extract the ZIP. From the folder containing `ranking-website-integration.md`,
run a local server bound to the loopback address.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open the [local index](http://127.0.0.1:8000/examples/ranking/index.json)
and try the guide's console example there. For a website running on another
port, serve the fixture through the website's dev server to keep reads on
the same origin.

| Selection | Expected rendering |
|---|---|
| Publication menu | The index places “The Wraith · 1v1” in the 1v1 group with killer ID `wraith` before any manifest or snapshot loads. |
| Current season | Autumn 2026 has no end time. Two distinct players named Echo tie for first. 月 is third with zero wins. Each Echo has three duels against two opponents. One duel has an unknown time. |
| Past season | Summer 2026 has an end time and an empty board. Keep the season and board headings visible. |

For a Pages preview, stage only the public example files in the website's
static root. Preserve these paths relative to the extracted folder so
snapshot references and schema dependencies resolve.

- `examples/ranking/` and `schemas/`
- [Base contract](../ranking-system-data-schema.md), [extension](../ranking-extension-dbd-1.0.md)
  and [1v1 evidence](../ranking-evidence-dbd-1v1-symmetric.md) at the root

Set the preview index to `/examples/ranking/index.json`.
