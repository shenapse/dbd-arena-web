// Fictional sample standings for a symmetric 1v1 season nobody qualifies for
// yet (src/lib/ranking/samples.ts). The live-like snapshots below follow the
// shape the publisher serves: envelope 3.0 with the DBD ranking extension.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { withSample } from '../../src/lib/ranking/samples';
import { loadLeaderboard, type RankingSnapshot } from '../../src/lib/ranking/snapshot';

const fixture = (killer: string): RankingSnapshot =>
  JSON.parse(readFileSync(`fixtures/ranking/ranking-snapshot-dbd-1v1-symmetric-${killer}.json`, 'utf8'));

/** A publication's season as the publisher serves it, with no eligible player unless `withRows`. */
function live(killer: string, { endsAt = null as string | null, withRows = false } = {}): RankingSnapshot {
  const base = fixture(killer);
  return {
    ...base,
    schema_version: '3.0',
    extension_schema: {
      schema_id: 'dbd-ranking',
      schema_version: '1.1',
      schema_path: 'schemas/dbd-ranking-1.1.schema.json',
      documentation_path: 'ranking-extension-dbd-1.0.md',
      description: 'DBD ranking eligibility requirements.',
    },
    deployment_id: 'dbd',
    publication: { ...base.publication, publication_id: `dbd-1v1-symmetric-${killer}` },
    season: { season_id: 's-live', label: 'Season 0', starts_at: '2026-11-28T05:44:21+00:00', ends_at: endsAt },
    boards: base.boards.map((board) => ({
      ...board,
      eligibility: { ...(board.eligibility as object), minimum_rating_value: 100 },
      rows: withRows ? board.rows : [],
    })),
    profiles: withRows ? base.profiles : [],
    included_matches: withRows ? base.included_matches : [],
  };
}

describe('withSample', () => {
  it('fills an in-progress Trapper season without eligible players with fictional standings', async () => {
    const { view, sample } = await withSample(loadLeaderboard(live('trapper')));
    expect(sample).toBe('no-eligible-player');
    const [board] = view.boards;
    expect(board.standings.map((s) => s.profile.display_name)).toEqual(
      fixture('trapper').boards[0].rows.map((row) => fixture('trapper').profiles.find((p) => p.profile_id === row.profile_id)!.display_name),
    );
    expect(board.standings[0].matches.length).toBeGreaterThan(0);
    // Everything but the evidence stays the publication's own.
    expect(view.snapshot.publication.publication_id).toBe('dbd-1v1-symmetric-trapper');
    expect(view.snapshot.season.label).toBe('Season 0');
    expect(board.eligibility?.minimum_rating_value).toBe(100);
  });

  it('shows real standings as they are', async () => {
    const real = loadLeaderboard(live('trapper', { withRows: true }));
    await expect(withSample(real)).resolves.toEqual({ view: real, sample: false });
  });

  it('keeps the empty board of an ended season', async () => {
    const ended = loadLeaderboard(live('trapper', { endsAt: '2027-01-01T00:00:00+00:00' }));
    await expect(withSample(ended)).resolves.toEqual({ view: ended, sample: false });
  });

  it.each(['blight', 'cannibal', 'clown', 'demogorgon', 'doctor', 'hillbilly', 'mastermind', 'nightmare', 'pig', 'wraith'])(
    'has a sample for The %s', async (killer) => {
      const { view, sample } = await withSample(loadLeaderboard(live(killer)));
      expect(sample).toBe('no-eligible-player');
      expect(view.boards[0].standings.length).toBeGreaterThan(0);
    });

  it('keeps the empty board of a killer without a sample', async () => {
    const snapshot = live('trapper');
    snapshot.publication.scope[0].value = { id: 'nurse', label: 'The Nurse', description: 'The Nurse.' };
    const nurse = loadLeaderboard(snapshot);
    await expect(withSample(nurse)).resolves.toEqual({ view: nurse, sample: false });
  });

  it('skips a sample that does not fit the publication', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const snapshot = live('trapper');
    snapshot.result_metrics = [...snapshot.result_metrics, { id: 'draws', label: 'Draws', description: 'Draws.' }];
    const view = loadLeaderboard(snapshot);
    await expect(withSample(view)).resolves.toEqual({ view, sample: false });
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
