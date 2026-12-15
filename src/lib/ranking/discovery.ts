// The only trusted schemas are the reviewed, checked-in publisher files.
// Never compile schemas fetched from a snapshot URL.
import Ajv from 'ajv/dist/2020.js';
import { indexBy, readSymmetricFacts, type RankingSnapshot, type DbdEligibility } from './snapshot';

/** A competition or scope pair by ID, as index 3.0 groups publications. */
export interface ScopeId {
  category_id: string;
  value_id: string;
}

export interface Publication {
  publication_id: string;
  label: string;
  /** Since index 3.0. Absent in a 2.0 index, which a cache can still serve during rollout. */
  competition_id?: string;
  /** Since index 3.0, in the snapshot's scope order. Empty covers the whole competition. */
  scope?: ScopeId[];
  manifest_path: string;
}

interface Index {
  index_version: string;
  deployment_id: string;
  publications: Publication[];
}

/** Index versions this site reads. Each has its checked-in kit schema. */
const INDEX_VERSIONS = ['2.0', '3.0'];

export interface Entry {
  generated_at: string;
  snapshot_schema_version: string;
  snapshot_path: string;
  season: RankingSnapshot['season'];
}

interface Manifest extends Entry {
  deployment_id: string;
  publication_id: string;
  past_seasons: Entry[];
}

const ajv = new Ajv({ strict: false, ownProperties: true });
ajv.addFormat('date-time', (value: string) => Number.isFinite(Date.parse(value)));
ajv.addFormat('uri-reference', (value: string) => !/[\\\s\x00-\x1f]/.test(value));
const schemas = import.meta.glob<object>('../../../docs/ranking-kit/schemas/*.schema.json', {
  eager: true, import: 'default',
});
for (const [file, schema] of Object.entries(schemas)) {
  ajv.addSchema(schema, file.slice(file.lastIndexOf('/') + 1));
}

function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function validate<T>(schema: string, data: unknown): T {
  const check = ajv.getSchema(schema + '.schema.json');
  requireValid(check?.(data), 'Invalid or unsupported ' + schema + ' file.');
  return data as T;
}

function relative(path: string, base: URL) {
  const url = new URL(path, base);
  requireValid(url.origin === base.origin && !url.hash && !url.search && !path.startsWith('/'),
    'Invalid ranking file path.');
  return url;
}

async function read(url: URL, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    credentials: 'omit',
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`Ranking data unavailable (HTTP ${response.status}).`);
  return response.json();
}

export async function discover(url: URL, signal: AbortSignal) {
  const file = await read(url, signal);
  const version = (file as Partial<Index> | null)?.index_version;
  requireValid(typeof version === 'string' && INDEX_VERSIONS.includes(version),
    'Unsupported ranking index version ' + version + '.');
  const index = validate<Index>('ranking-index-' + version, file);
  indexBy(index.publications, p => p.publication_id, 'publication');
  return index.publications.map(p => ({
    ...p, deployment: index.deployment_id, url: relative(p.manifest_path, url),
  }));
}

export type Choice = Awaited<ReturnType<typeof discover>>[number];

export async function seasons(choice: Choice, signal: AbortSignal) {
  const manifest = validate<Manifest>('ranking-manifest-2.0', await read(choice.url, signal));
  requireValid(manifest.deployment_id === choice.deployment && manifest.publication_id === choice.publication_id,
    'Manifest does not match the publication.');
  const entries: Entry[] = [manifest, ...manifest.past_seasons];
  indexBy(entries, e => e.season.season_id, 'season');
  return entries.map((entry, i) => {
    const { starts_at, ends_at } = entry.season;
    requireValid((ends_at === null || Date.parse(ends_at) > Date.parse(starts_at)) &&
      (!i || Date.parse(starts_at) < Date.parse(entries[i - 1].season.starts_at)),
      'Invalid season dates or order.');
    return { ...entry, url: relative(entry.snapshot_path, choice.url) };
  });
}

export type SeasonChoice = Awaited<ReturnType<typeof seasons>>[number];

function checkIdentity(data: RankingSnapshot, choice: Choice, entry: Entry) {
  const { season } = data;
  requireValid(data.deployment_id === choice.deployment &&
    data.publication.publication_id === choice.publication_id &&
    data.generated_at === entry.generated_at && data.schema_version === entry.snapshot_schema_version &&
    season.season_id === entry.season.season_id && season.label === entry.season.label &&
    season.starts_at === entry.season.starts_at && season.ends_at === entry.season.ends_at,
    'Snapshot does not match the selected publication and season.');
  // Index 3.0 cross-file rule: the snapshot's competition and scope match the entry, in order.
  const { competition, scope } = data.publication;
  requireValid(choice.competition_id === undefined || (competition.id === choice.competition_id &&
    scope.length === choice.scope?.length && scope.every(({ category, value }, i) =>
      category.id === choice.scope?.[i].category_id && value.id === choice.scope?.[i].value_id)),
    'Snapshot does not match the competition and scope of the index.');
}

function resolveSnapshot(data: RankingSnapshot, url: URL) {
  const profiles = indexBy(data.profiles, p => p.profile_id, 'profile');
  const matches = indexBy(data.included_matches, m => m.match_id, 'match');
  const sides = indexBy(data.side_definitions, s => s.id, 'side');
  const outcomes = indexBy(data.public_outcomes, o => o.id, 'outcome');
  const roles = indexBy(data.role_definitions, r => r.id, 'role');
  const metrics = indexBy(data.result_metrics, m => m.id, 'metric');
  indexBy(data.boards, b => b.board_id, 'board');

  const ext = data.extension_schema;
  const facts = data.public_facts_schema;
  for (const ref of [ext, facts]) {
    if (!ref) continue;
    relative(ref.schema_path, url);
    relative(ref.documentation_path, url);
  }
  const dbd = ext?.schema_id === 'dbd-ranking' && ['1.0', '1.1'].includes(ext.schema_version);
  if (dbd) validate('dbd-ranking-' + ext.schema_version, data);
  const symmetric = facts.schema_id === 'dbd-1v1-symmetric' && facts.schema_version === '1.0';
  if (symmetric) {
    requireValid(data.publication.scope.length === 1 && data.boards.length === 1 &&
      sides.size === 2 && roles.size === 0 && outcomes.size === 1 && metrics.size === 2,
      'Invalid symmetric duel definitions.');
  }
  const members = new Map<string, string>();
  for (const profile of profiles.values()) {
    if (!profile.group_members) continue;
    indexBy(profile.group_members, m => m.profile_id, 'group member');
    for (const member of profile.group_members) {
      const name = members.get(member.profile_id);
      requireValid(!name || name === member.display_name, 'Inconsistent group member name.');
      members.set(member.profile_id, member.display_name);
    }
  }
  for (const match of matches.values()) {
    requireValid(outcomes.has(match.outcome_id), 'Unknown match outcome.');
    indexBy(match.sides, side => side.side_id, 'match side');
    const participants = match.sides.flatMap(s => s.participants);
    indexBy(participants, p => p.profile_id, 'match participant');
    requireValid(match.sides.every(s => sides.has(s.side_id)) &&
      participants.every(p => profiles.has(p.profile_id) && p.role_ids.every(id => roles.has(id))),
      'Unknown match participant, side or role.');
    if (symmetric) {
      validate('dbd-1v1-symmetric-1.0', match.public_facts);
      const duel = readSymmetricFacts(match);
      requireValid(match.sides.length === 2 && match.sides.every(s => s.participants.length === 1) &&
        participants.every(p => profiles.get(p.profile_id)?.kind === 'participant') &&
        duel.rounds_won_by_side[duel.winner_side_id] === 2, 'Invalid duel result.');
    }
  }

  const ratings = new Map<string, DbdEligibility['rating']>();
  const baseFields = new Set(['rank', 'profile_id', 'display_score', 'result_counts', 'opponent_count', 'included_match_ids']);
  const boards = data.boards.map(board => {
    indexBy(board.rows, r => r.profile_id, 'standing');
    const eligibility = dbd || data.schema_version.startsWith('1.')
      ? board.eligibility as DbdEligibility : undefined;
    requireValid(eligibility || ext || board.eligibility === undefined, 'Missing eligibility extension.');
    if (eligibility) {
      const { rating } = eligibility;
      const existing = ratings.get(rating.id);
      requireValid(!existing || (rating.label === existing.label && rating.description === existing.description),
        'Inconsistent entry rating.');
      ratings.set(rating.id, rating);
    }
    const rows = board.rows.map((row, i) => {
      requireValid(eligibility || ext || Object.keys(row).every(key => baseFields.has(key)),
        'Missing row extension.');
      const profile = profiles.get(row.profile_id);
      const previous = board.rows[i - 1];
      requireValid(profile && (!previous || previous.display_score >= row.display_score) &&
        row.rank === (previous?.display_score === row.display_score ? previous.rank : i + 1),
        'Invalid profile, rank or score order.');
      const counts = Object.keys(row.result_counts);
      requireValid(counts.length === metrics.size && counts.every(id => metrics.has(id)), 'Invalid result counts.');
      if (eligibility) {
        requireValid(row.eligible_match_count === row.included_match_ids.length &&
          row.eligible_match_count >= eligibility.minimum_eligible_match_count, 'Invalid eligible match count.');
      }
      if (symmetric) {
        const total = Object.values(row.result_counts).reduce((a, b) => a + b, 0);
        requireValid(profile.kind === 'participant' && total === row.included_match_ids.length,
          'Invalid duel standing.');
      }
      const opponents = new Set<string>();
      const history = row.included_match_ids.map(id => {
        const match = matches.get(id);
        const own = match?.sides.find(s => s.participants.some(p => p.profile_id === row.profile_id));
        requireValid(match && own, 'Missing match or participant.');
        for (const side of match.sides) {
          if (side !== own) for (const player of side.participants) opponents.add(player.profile_id);
        }
        return { match, own };
      });
      requireValid(opponents.size === row.opponent_count, 'Invalid opponent count.');
      return { row, profile, history };
    });
    return { board, eligibility, rows };
  });
  return { data, url, boards, profiles, symmetric };
}

export type SeasonView = ReturnType<typeof resolveSnapshot>;

export async function loadSeason(choice: Choice, entry: SeasonChoice, signal: AbortSignal, previous?: SeasonView) {
  const version = entry.snapshot_schema_version;
  requireValid(['1.0', '1.1', '2.0', '3.0'].includes(version), 'Unsupported snapshot version ' + version + '.');
  if (previous) {
    requireValid(Date.parse(entry.generated_at) >= Date.parse(previous.data.generated_at),
      'An older snapshot cannot replace the current standings.');
  }
  if (previous?.url.href === entry.url.href) {
    checkIdentity(previous.data, choice, entry);
    return previous;
  }
  const data = validate<RankingSnapshot>('ranking-snapshot-' + version, await read(entry.url, signal));
  checkIdentity(data, choice, entry);
  return resolveSnapshot(data, entry.url);
}
