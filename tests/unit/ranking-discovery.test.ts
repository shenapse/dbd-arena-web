import { afterEach, expect, it, vi } from 'vitest';
import { discover, seasons, loadSeason } from '../../src/lib/ranking/discovery';
import { loadLeaderboard } from '../../src/lib/ranking/snapshot';
import index from '../../docs/ranking-kit/examples/ranking/index.json';
import manifest from '../../docs/ranking-kit/examples/ranking/publications/wraith/manifest.json';
import current from '../../docs/ranking-kit/examples/ranking/publications/wraith/snapshots/s-3/20261108T140000Z.json';
import past from '../../docs/ranking-kit/examples/ranking/publications/wraith/snapshots/s-8/20261001T003000Z.json';

const url = new URL('https://example.com/examples/ranking/index.json');
const signal = new AbortController().signal;

function serve(...files: unknown[]) {
  const fetch = vi.fn(async (_url: URL) => Response.json(files.shift()));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

it('follows the supplied paths and reuses immutable snapshots', async () => {
  const fetch = serve(index, manifest, current, past);
  const [publication] = await discover(url, signal);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(publication.label).toBe('The Wraith · 1v1');
  const [latest, previous] = await seasons(publication, signal);
  const view = await loadSeason(publication, latest, signal);
  expect(loadLeaderboard(view.data).boards[0].standings).toHaveLength(3);
  expect(view.boards[0].eligibility).toBeDefined();
  expect(view.data.season.ends_at).toBeNull();
  expect(await loadSeason(publication, latest, signal, view)).toBe(view);
  expect((await loadSeason(publication, previous, signal)).boards[0].rows).toEqual([]);
  expect(fetch.mock.calls.map(([url]) => url.pathname)).toEqual([
    '/examples/ranking/index.json',
    '/examples/ranking/publications/wraith/manifest.json',
    '/examples/ranking/publications/wraith/snapshots/s-3/20261108T140000Z.json',
    '/examples/ranking/publications/wraith/snapshots/s-8/20261001T003000Z.json',
  ]);
});

it.each([
  { ...index, index_version: '9.0' },
  { ...index, publications: [...index.publications, ...index.publications] },
  { ...index, publications: [{ ...index.publications[0], manifest_path: '//other.example/file' }] },
])('rejects invalid indexes before any manifest request', async file => {
  const fetch = serve(file);
  await expect(discover(url, signal)).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('reads a 2.0 index that a cache still serves during the 3.0 rollout', async () => {
  const legacy = { ...index, index_version: '2.0', publications: index.publications.map(
    ({ competition_id: _, scope: __, ...entry }) => entry) };
  serve(legacy, manifest, current);
  const [publication] = await discover(url, signal);
  expect(publication.competition_id).toBeUndefined();
  const [latest] = await seasons(publication, signal);
  expect((await loadSeason(publication, latest, signal)).boards[0].rows).toHaveLength(3);
});

it.each([
  { ...index, publications: index.publications.map(({ scope: _, ...entry }) => entry) },
  { ...index, publications: index.publications.map(({ competition_id: _, ...entry }) => entry) },
])('rejects a 3.0 index entry without its grouping IDs', async file => {
  serve(file);
  await expect(discover(url, signal)).rejects.toThrow();
});

it.each([
  { competition_id: 'other' },
  { scope: [] },
  { scope: [{ category_id: 'killer', value_id: 'other' }] },
  { scope: [{ category_id: 'other', value_id: 'wraith' }] },
])('rejects a snapshot whose competition or scope differs from the index entry', async patch => {
  serve({ ...index, publications: [{ ...index.publications[0], ...patch }] }, manifest, current);
  const [publication] = await discover(url, signal);
  const [latest] = await seasons(publication, signal);
  await expect(loadSeason(publication, latest, signal)).rejects.toThrow('competition and scope');
});

it.each([
  { ...manifest, manifest_version: '9.0' },
  { ...manifest, deployment_id: 'other' },
  { ...manifest, publication_id: 'PUB-42' },
  { ...manifest, past_seasons: [...manifest.past_seasons, ...manifest.past_seasons] },
])('rejects invalid or mismatched manifests', async file => {
  serve(index, file);
  const [publication] = await discover(url, signal);
  await expect(seasons(publication, signal)).rejects.toThrow();
});

it('checks the chosen version before download and can read an older archived season', async () => {
  const archived = { ...manifest.past_seasons[0], snapshot_schema_version: '2.0' };
  const fetch = serve(index, { ...manifest, snapshot_schema_version: '4.0', past_seasons: [archived] },
    { ...past, schema_version: '2.0', extension_schema: { ...past.extension_schema, schema_version: '1.0' } });
  const [publication] = await discover(url, signal);
  const [latest, previous] = await seasons(publication, signal);
  await expect(loadSeason(publication, latest, signal)).rejects.toThrow('Unsupported snapshot');
  expect(fetch).toHaveBeenCalledTimes(2);
  const view = await loadSeason(publication, previous, signal);
  expect(view.data.schema_version).toBe('2.0');
  expect(view.boards[0].eligibility).toBeDefined();
});

it.each([
  { deployment_id: 'other' },
  { publication: { ...current.publication, publication_id: 'other' } },
  { season: { ...current.season, label: 'wrong' } },
  { generated_at: past.generated_at },
  { profiles: current.profiles.slice(1) },
  { included_matches: current.included_matches.slice(1) },
  { boards: [] },
])('rejects malformed or inconsistent snapshots', async patch => {
  serve(index, manifest, { ...current, ...patch });
  const [publication] = await discover(url, signal);
  const [latest] = await seasons(publication, signal);
  await expect(loadSeason(publication, latest, signal)).rejects.toThrow();
});

it('ignores unknown extension and evidence details independently', async () => {
  serve(index, manifest,
    { ...current, extension_schema: { ...current.extension_schema, schema_version: '7.0' } },
    { ...current, public_facts_schema: { ...current.public_facts_schema, schema_id: 'other' } });
  const [publication] = await discover(url, signal);
  const [latest] = await seasons(publication, signal);
  const base = await loadSeason(publication, latest, signal);
  expect(base.boards[0].rows).toHaveLength(3);
  expect(base.boards[0].eligibility).toBeUndefined();
  expect(base.symmetric).toBe(true);
  const unknown = await loadSeason(publication, latest, signal);
  expect(unknown.symmetric).toBe(false);
  expect(unknown.boards[0].eligibility).toBeDefined();
});
