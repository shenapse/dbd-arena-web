// Fictional standings for a season nobody qualifies for yet. A symmetric 1v1
// publication can be live in the ranking index before any player meets its
// eligibility requirements, which leaves its board empty. While its season is
// in progress, the index-driven preview pages that show samples (data-samples
// in ./browser.ts, RANKING_SAMPLES in ./publications.ts) show sample players,
// matches and scores in its place, and say so; the first real row ends the
// substitution. An ended season keeps its empty board: that is its record.
//
// Samples are the website's fictional per-killer 1v1 fixtures,
// fixtures/ranking/ranking-snapshot-dbd-1v1-symmetric-<scope value ID>.json,
// loaded only when needed. A sample is used for the publication whose single
// scope selection has the same category and value IDs, and only if it has
// rows. Only its evidence (rows, profiles and matches) is used: the season,
// boards, score definitions and eligibility stay the publication's own.
//
// The same fixtures also stand in for killers the ranking index does not
// publish at all, as whole publications (./sample-index.ts); ShownView says
// which of the two a sample is.
import { loadLeaderboard, type LeaderboardView, type RankingSnapshot } from './snapshot';

const PREFIX = 'ranking-snapshot-dbd-1v1-symmetric-';
const fixtures = import.meta.glob<RankingSnapshot>(
  '../../../fixtures/ranking/ranking-snapshot-dbd-1v1-symmetric-*.json',
  { import: 'default' },
);
const samples = new Map(
  Object.entries(fixtures).map(([path, load]) => [path.slice(path.lastIndexOf(PREFIX) + PREFIX.length, -'.json'.length), load]),
);

/**
 * Why a leaderboard shows fictional sample data: its season has no eligible
 * player yet, or the ranking index does not publish its killer at all.
 */
export type SampleReason = 'no-eligible-player' | 'unpublished';

export interface ShownView {
  view: LeaderboardView;
  /** Set when the rows, profiles and matches are fictional sample data. */
  sample: SampleReason | false;
}

const scopeKey = ({ publication }: RankingSnapshot) =>
  publication.scope.length === 1 ? `${publication.scope[0].category.id}/${publication.scope[0].value.id}` : null;

/** Whether a season would show the sample: in progress, symmetric 1v1, and with no rows on any board. */
export function wantsSample({ snapshot, format, boards }: LeaderboardView): boolean {
  return format === 'symmetric' && snapshot.season.ends_at === null && boards.every((b) => b.standings.length === 0);
}

/**
 * The view to show for a season: its own, or with sample evidence when
 * wantsSample() and a matching sample exists. A sample that does not fit
 * the publication (another killer, other boards, metrics or seats) is
 * skipped, with a warning, and the real empty board is shown.
 */
export async function withSample(view: LeaderboardView): Promise<ShownView> {
  const shown: ShownView = { view, sample: false };
  if (!wantsSample(view)) return shown;
  const real = view.snapshot;
  const key = scopeKey(real);
  const load = key && samples.get(real.publication.scope[0].value.id);
  if (!load) return shown;
  try {
    const sample = await load();
    if (scopeKey(sample) !== key) throw new Error(`sample scope ${scopeKey(sample)} is not ${key}`);
    if (sample.boards.length !== real.boards.length) throw new Error('sample boards do not match');
    if (sample.boards.every((b) => b.rows.length === 0)) return shown;
    return {
      view: loadLeaderboard({
        ...real,
        boards: real.boards.map((board, i) => ({ ...board, rows: sample.boards[i].rows })),
        profiles: sample.profiles,
        included_matches: sample.included_matches,
      }),
      sample: 'no-eligible-player',
    };
  } catch (error) {
    console.warn('Sample standings unavailable', error);
    return shown;
  }
}
