// The website's fictional symmetric 1v1 ranking index, built from its per-killer
// fixtures (fixtures/ranking/ranking-snapshot-dbd-1v1-symmetric-*.json) and
// served at SYMMETRIC_MODE.fallbackIndex (./modes.ts) by
// src/pages/ranking-samples/1v1-symmetric/[...path].ts in builds that carry
// samples (RANKING_SAMPLES in ./publications.ts). The symmetric 1v1 preview
// pages read the live ranking index first and fall back to this one, killer by
// killer, for every killer the live index does not publish (./browser.ts).
//
// It follows the publisher's index and manifest contracts, so the pages read
// it with the same discovery code: one publication per fixture, ordered by
// killer, each with a manifest and its fixture as the current season's
// snapshot. Build time only: the fixtures are bundled eagerly.
import { fail, type RankingSnapshot } from './snapshot';

const fixtures = import.meta.glob<RankingSnapshot>(
  '../../../fixtures/ranking/ranking-snapshot-dbd-1v1-symmetric-*.json',
  { eager: true, import: 'default' },
);

/** Files of the sample index, by path relative to its index.json. */
export function sampleIndexFiles(): Record<string, unknown> {
  const snapshots = Object.values(fixtures)
    .map((snapshot) => {
      const { publication } = snapshot;
      if (publication.scope.length !== 1) fail(`sample "${publication.publication_id}" must name one killer`);
      return { snapshot, killer: publication.scope[0].value };
    })
    .sort((a, b) => a.killer.label.localeCompare(b.killer.label, 'en'));
  if (!snapshots.length) fail('no symmetric 1v1 sample fixtures found');
  const deployment = snapshots[0].snapshot.deployment_id;
  const files: Record<string, unknown> = {};
  const publications = snapshots.map(({ snapshot, killer }) => {
    const { publication_id, label, competition, scope } = snapshot.publication;
    if (snapshot.deployment_id !== deployment) fail(`sample "${publication_id}" is from a different deployment`);
    const dir = `publications/${killer.id}/`;
    if (`${dir}manifest.json` in files) fail(`two samples name the killer "${killer.id}"`);
    files[`${dir}manifest.json`] = {
      manifest_version: '2.0',
      deployment_id: deployment,
      publication_id,
      season: snapshot.season,
      snapshot_schema_version: snapshot.schema_version,
      generated_at: snapshot.generated_at,
      snapshot_path: 'snapshot.json',
      past_seasons: [],
    };
    files[`${dir}snapshot.json`] = snapshot;
    return {
      publication_id, label, competition_id: competition.id,
      scope: scope.map(({ category, value }) => ({ category_id: category.id, value_id: value.id })),
      manifest_path: `${dir}manifest.json`,
    };
  });
  files['index.json'] = { index_version: '3.0', deployment_id: deployment, publications };
  return files;
}
