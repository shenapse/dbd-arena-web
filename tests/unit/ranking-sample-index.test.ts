// The website's fictional symmetric 1v1 index (src/lib/ranking/sample-index.ts),
// read with the same discovery code as the publisher's: every sample must pass
// it, so the 1v1 pages can show it for killers the live index does not publish.
import { afterEach, expect, it, vi } from 'vitest';
import { discover, loadSeason, seasons } from '../../src/lib/ranking/discovery';
import { sampleIndexFiles } from '../../src/lib/ranking/sample-index';
import { loadLeaderboard } from '../../src/lib/ranking/snapshot';

const base = new URL('https://example.com/ranking-samples/1v1-symmetric/');
const signal = new AbortController().signal;

afterEach(() => vi.unstubAllGlobals());

it('publishes one valid symmetric 1v1 leaderboard per killer, ordered by killer', async () => {
  const files = sampleIndexFiles();
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    const path = url.href.slice(base.href.length);
    return path in files ? Response.json(files[path]) : new Response(null, { status: 404 });
  }));
  const choices = await discover(new URL('index.json', base), signal);
  const killers = [];
  for (const choice of choices) {
    const [current, ...past] = await seasons(choice, signal);
    expect(past).toEqual([]);
    const view = loadLeaderboard((await loadSeason(choice, current, signal)).data);
    expect(view.format).toBe('symmetric');
    expect(view.boards[0].standings.length).toBeGreaterThanOrEqual(4);
    killers.push(view.snapshot.publication.scope[0].value.label);
  }
  expect(killers).toEqual([
    'The Blight', 'The Cannibal', 'The Clown', 'The Demogorgon', 'The Doctor', 'The Hillbilly',
    'The Mastermind', 'The Nightmare', 'The Pig', 'The Trapper', 'The Wraith',
  ]);
});
