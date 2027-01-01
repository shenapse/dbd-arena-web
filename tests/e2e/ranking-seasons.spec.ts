import { readdirSync, readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

const umbrella = '/preview/leaderboards/';
const preview = '/preview/leaderboards/leaderboard/';
const indexPath = '**/ranking-kit/examples/ranking/index.json';
const manifestPath = '**/publications/wraith/manifest.json';

test('loads the kit, preserves ties, shows match history and restores the selected season', async ({ page }) => {
  const snapshots: string[] = [];
  page.on('request', req => {
    if (req.url().includes('/snapshots/')) snapshots.push(req.url());
  });
  await page.goto(preview);
  const board = page.locator('#standings');
  const rows = board.locator('.standings__item:visible');
  await expect(page.locator('#publications [aria-current="page"]')).toHaveText('The Wraith · 1v1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Wraith · 1v1');
  await expect(page).toHaveTitle(/^The Wraith · 1v1 \|/);
  await expect(page.locator('#banner img')).toBeVisible();
  await expect(board.locator('.ranking__meta').first()).toContainText('Autumn 2026 · In progress');
  await expect(board.getByRole('heading', { name: 'Duel standings' })).toBeVisible();
  await expect(rows.locator('.standing__display-name')).toHaveText(['Echo', 'Echo', '月']);
  await expect(rows.locator('.standing__name .profile-id')).toHaveText(['p-9', 'p-2']);
  await expect(rows.locator('.standing__rank')).toHaveText(['Rank 1 (tied)', 'Rank 1 (tied)', 'Rank 3']);
  await expect(rows.last().locator('.standing__summary > .num:not(.stat--merged)')).toHaveText([
    'Points1100', 'Matches2', 'Wins0', 'Win rate0%', 'Opponents2',
  ]);
  await rows.first().locator('summary').click();
  const detail = rows.first().locator('.standing__matches');
  await expect(detail).toBeVisible();
  await expect(detail).toContainText('Won');
  await expect(detail).toContainText('2–0');
  await expect(detail).toContainText('Unknown');
  await page.locator('#refresh').click();
  await expect(page.locator('#refresh')).toBeEnabled();
  expect(snapshots).toHaveLength(1);
  await board.getByRole('searchbox').fill('月');
  await expect(rows.locator('.standing__rank')).toHaveText(['Rank 3']);
  await page.locator('#season').selectOption('s-8');
  await expect(board).toContainText('No players meet the eligibility requirements in this snapshot.');
  await expect(board.getByRole('heading', { name: 'Duel standings' })).toBeVisible();
  await expect(page).toHaveURL(/publication=pub-42&season=s-8/);
  await page.reload();
  await expect(board.locator('.ranking__meta').first()).toContainText('Summer 2026 · Ended Oct 1, 2026');
  await page.goBack();
  await expect(board).toContainText('Autumn 2026');
});

test('offers recovery for an unavailable season without fetching a different snapshot', async ({ page }) => {
  await page.goto(preview + '?publication=pub-42&season=gone');
  await expect(page.locator('#status')).toContainText('Season unavailable');
  await expect(page.locator('#standings')).toBeEmpty();
  await page.locator('#season').selectOption('s-3');
  await expect(page.locator('#standings')).toContainText('Autumn 2026');
});

test('retries initial errors and preserves the last good selection on refresh failure', async ({ page }) => {
  await page.route(indexPath, route => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto(preview);
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('#standings')).toContainText('Snapshot generated');
  await page.route(manifestPath, route => route.fulfill({ status: 503 }), { times: 1 });
  await page.locator('#refresh').click();
  await expect(page.locator('#status')).toContainText('Refresh failed');
  await expect(page.locator('#standings')).toContainText('Autumn 2026');
  await page.locator('#refresh').click();
  await expect(page.locator('#status')).toBeEmpty();
});

test('an empty index shows a publication empty state', async ({ page }) => {
  await page.route(indexPath, route => route.fulfill({ json: {
    index_version: '2.0', deployment_id: 'example', publications: [],
  } }));
  await page.goto(preview);
  await expect(page.locator('#status')).toContainText('No rankings');
  await expect(page.locator('#publications')).toBeHidden();
});

test('a late snapshot cannot replace the new season', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/snapshots/s-3/*.json', async route => {
    await held;
    await route.continue();
  });
  const request = page.waitForRequest('**/snapshots/s-3/*.json');
  await page.goto(preview);
  await request;
  await page.locator('#season').selectOption('s-8');
  await expect(page.locator('#standings')).toContainText('Summer 2026');
  release();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#standings')).toContainText('Summer 2026');
});

test('uses opaque IDs, preserves menu order and fetches only the selected publication', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', req => { if (req.url().includes('manifest.json')) requests.push(req.url()); });
  await page.route(indexPath, async route => {
    const response = await route.fetch();
    const index = await response.json();
    index.publications.unshift({ publication_id: 'PUB-42', label: '<b>Sample</b>',
      competition_id: 'other', scope: [], manifest_path: 'other/manifest.json' });
    await route.fulfill({ json: index });
  });
  await page.goto(preview + '?publication=pub-42');
  await expect(page.locator('#standings')).toContainText('Autumn 2026');
  await expect(page.locator('#publications a')).toHaveText(['All', '<b>Sample</b>', 'The Wraith · 1v1']);
  await expect(page.locator('#publications b')).toHaveCount(0);
  expect(requests).toHaveLength(1);
  expect(requests[0]).toContain('publications/wraith/manifest.json');
});

test('refresh validates a replacement before displaying it', async ({ page }) => {
  await page.goto(preview);
  const board = page.locator('#standings');
  await expect(board).toContainText('Autumn 2026');
  await page.route(manifestPath, async route => {
    const manifest = await (await route.fetch()).json();
    manifest.snapshot_path = 'new.json';
    await route.fulfill({ json: manifest });
  });
  let valid = false;
  await page.route('**/publications/wraith/new.json', async route => {
    const base = new URL('manifest.json', route.request().url());
    const manifest = await (await page.request.get(base.href)).json();
    const data = await (await page.request.get(new URL(manifest.snapshot_path, base).href)).json();
    data.boards[0].label = '<i>Updated</i>';
    if (!valid) data.season.season_id = 'wrong';
    await route.fulfill({ json: data });
  });
  await page.locator('#refresh').click();
  await expect(page.locator('#status')).toContainText('Refresh failed');
  await expect(board.getByRole('heading', { name: 'Duel standings' })).toBeVisible();
  valid = true;
  await page.locator('#refresh').click();
  await expect(board.locator('.ranking__board h2')).toHaveText('<i>Updated</i>');
  await expect(board.locator('i')).toHaveCount(0);
});

test('the umbrella page shows a card per publication leading to its leaderboard and back', async ({ page }) => {
  await page.goto(umbrella);
  const card = page.locator('#cards .lb-card');
  await expect(card).toHaveCount(1);
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('The Wraith · 1v1');
  await expect(card.locator('.lb-card__season')).toHaveText('Autumn 2026');
  await expect(card.locator('.lb-card__portrait img')).toBeVisible();
  await expect(card.locator('.lb-card__display-name')).toHaveText(['Echo', 'Echo', '月']);
  await expect(card.locator('.lb-card__rank')).toHaveText(['Rank 1 (tied)', 'Rank 1 (tied)', 'Rank 3']);
  await expect(card.locator('.lb-card__count')).toHaveText('3 ranked players');
  await card.click();
  await expect(page).toHaveURL(/\/preview\/leaderboards\/leaderboard\/\?publication=pub-42&season=s-3$/);
  await expect(page.locator('#standings')).toContainText('Autumn 2026');
  await page.locator('#publications').getByRole('link', { name: 'All' }).click();
  await expect(page).toHaveURL(new RegExp(umbrella + '$'));
  await expect(page.locator('#cards .lb-card')).toHaveCount(1);
  await page.goto(preview);
  await page.getByRole('link', { name: '← All leaderboards' }).click();
  await expect(page).toHaveURL(new RegExp(umbrella + '$'));
});

test('an umbrella card that fails to load keeps its link, and index errors can be retried', async ({ page }) => {
  await page.route(indexPath, route => route.fulfill({ status: 503 }), { times: 1 });
  await page.route(manifestPath, route => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto(umbrella);
  await expect(page.locator('#status')).toContainText('Could not load the rankings');
  await page.getByRole('button', { name: 'Retry' }).click();
  const card = page.locator('#cards .lb-card');
  await expect(card.locator('.lb-card__status')).toHaveText('Could not load these standings.');
  await expect(card.getByRole('link')).toHaveAttribute('href', preview + '?publication=pub-42');
  await expect(page.getByRole('button', { name: 'Retry' })).toBeHidden();
});

test('an empty index shows an empty umbrella page', async ({ page }) => {
  await page.route(indexPath, route => route.fulfill({ json: {
    index_version: '2.0', deployment_id: 'example', publications: [],
  } }));
  await page.goto(umbrella);
  await expect(page.locator('#status')).toContainText('No rankings');
  await expect(page.locator('#cards .lb-card')).toHaveCount(0);
});

// The symmetric 1v1 pages read the publisher's live index in R2, mocked here
// with the kit's files (its Wraith publication is a symmetric 1v1 one), and
// keep only the publications whose current season follows the symmetric 1v1
// evidence contract. The 1v4 quartet fixture, served as a second publication,
// is one they must leave out. Every killer the live index does not publish is
// filled in from the website's fictional index (src/lib/ranking/sample-index.ts).
const symmetricUmbrella = '/preview/leaderboards/1v1-symmetric/';
const symmetricPreview = '/preview/leaderboards/1v1-symmetric/leaderboard/';
const live = 'https://dbd-data.shena.dev/ranking/';
const kit = 'docs/ranking-kit/examples/ranking/';
const killers = [
  'The Blight', 'The Cannibal', 'The Clown', 'The Demogorgon', 'The Doctor', 'The Hillbilly',
  'The Mastermind', 'The Nightmare', 'The Pig', 'The Trapper', 'The Wraith',
];

type LiveFiles = Record<string, unknown>;

/** The kit's ranking files, by path under its index. */
function kitFiles(): LiveFiles {
  const files: LiveFiles = {};
  for (const path of readdirSync(kit, { recursive: true, encoding: 'utf8' })) {
    if (path.endsWith('.json')) files[path.replaceAll('\\', '/')] = JSON.parse(readFileSync(kit + path, 'utf8'));
  }
  return files;
}

/** Serves the files as the live index's origin would: anything else is missing. */
async function serveLive(page: Page, files: LiveFiles | null) {
  const cors = { 'access-control-allow-origin': '*' };
  await page.route(live + '**', route => {
    const body = files?.[route.request().url().slice(live.length)];
    return body === undefined
      ? route.fulfill({ status: files ? 404 : 503, headers: cors })
      : route.fulfill({ json: body, headers: cors });
  });
}

/** Adds a publication of the snapshot to the live index, under publications/<dir>/. */
function publish(files: LiveFiles, dir: string, snapshot: any) {
  snapshot.deployment_id = (files['index.json'] as any).deployment_id;
  const { publication_id: id, label, competition, scope } = snapshot.publication;
  (files['index.json'] as any).publications.push({ publication_id: id, label, competition_id: competition.id,
    scope: scope.map(({ category, value }: any) => ({ category_id: category.id, value_id: value.id })),
    manifest_path: `publications/${dir}/manifest.json` });
  files[`publications/${dir}/manifest.json`] = {
    manifest_version: '2.0', deployment_id: snapshot.deployment_id, publication_id: id,
    season: snapshot.season, snapshot_schema_version: snapshot.schema_version,
    generated_at: snapshot.generated_at, snapshot_path: 'snapshot.json', past_seasons: [],
  };
  files[`publications/${dir}/snapshot.json`] = snapshot;
  return id;
}

test.describe('symmetric 1v1 pages', () => {
  test.beforeEach(async ({ page }) => serveLive(page, kitFiles()));

  test('the umbrella page shows every killer, live or sample, leading to its 1v1 leaderboard and back', async ({ page }) => {
    await page.goto(symmetricUmbrella);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('1v1 Symmetric Leaderboards');
    const cards = page.locator('#cards .lb-card');
    await expect(cards.locator('.lb-card__title')).toHaveText(killers);
    await expect(page.locator('#status')).toBeEmpty();
    const wraith = cards.last();
    await expect(wraith.locator('.lb-card__sample')).toHaveCount(0);
    await expect(wraith.locator('.lb-card__portrait img')).toBeVisible();
    await expect(wraith.locator('.lb-card__display-name')).toHaveText(['Echo', 'Echo', '月']);
    await expect(cards.locator('.lb-card__sample')).toHaveCount(killers.length - 1);
    await expect(cards.first().locator('.lb-card__sample')).toHaveText('Fictional sample: not published yet');

    await wraith.click();
    await expect(page).toHaveURL(/\/preview\/leaderboards\/1v1-symmetric\/leaderboard\/\?publication=pub-42&season=s-3$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Wraith 1v1 Leaderboard');
    await expect(page).toHaveTitle(/^The Wraith 1v1 Leaderboard \|/);
    await expect(page.locator('#publications a')).toHaveText(['All', ...killers]);
    await expect(page.locator('#publications [aria-current="page"]')).toHaveText('The Wraith');
    await expect(page.locator('#sample-notice')).toBeHidden();
    const board = page.locator('#standings');
    await expect(board.locator('.ranking__meta').first()).toContainText('DbD Arena 1v1 Symmetric');
    await expect(board).toContainText('This season’s top players in 1v1 matches with The Wraith.');
    await expect(board.locator('.standing__display-name:visible')).toHaveText(['Echo', 'Echo', '月']);
    await page.locator('#publications').getByRole('link', { name: 'All' }).click();
    await expect(page).toHaveURL(new RegExp(symmetricUmbrella + '$'));
    // Without a choice, the leaderboard page shows the first published killer.
    await page.goto(symmetricPreview);
    await expect(page).toHaveURL(/publication=pub-42/);
    await expect(page.locator('#standings')).toContainText('Autumn 2026');
    await page.getByRole('link', { name: '← All symmetric 1v1 leaderboards' }).click();
    await expect(page).toHaveURL(new RegExp(symmetricUmbrella + '$'));
  });

  test('a killer the live index does not publish shows a fictional sample leaderboard, marked as such', async ({ page }) => {
    // The sample's season has a fixed end date, so the test reads it from inside that season.
    await page.clock.setFixedTime('2026-11-20T09:00:00Z');
    await page.goto(symmetricUmbrella);
    await page.locator('#cards .lb-card').filter({ hasText: 'The Blight' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Blight 1v1 Leaderboard');
    const notice = page.locator('#sample-notice');
    await expect(notice).toBeVisible();
    await expect(notice.getByText('This leaderboard is not published yet.')).toBeVisible();
    await expect(notice.getByText('No player meets')).toBeHidden();
    const board = page.locator('#standings');
    await expect(board.locator('.ranking__meta').first()).toContainText('Autumn 2026 · In progress · Ends Jan 1, 2027');
    await expect(board.locator('.standing__display-name:visible')).toHaveCount(7);
    await expect(page.locator('#banner img')).toBeVisible();
    await page.locator('#publications').getByRole('link', { name: 'The Wraith' }).click();
    await expect(board.locator('.standing__display-name:visible')).toHaveText(['Echo', 'Echo', '月']);
    await expect(notice).toBeHidden();
  });

  test('the 1v1 pages leave out publications of other game modes', async ({ page }) => {
    const files = kitFiles();
    const quartet = publish(files, 'nurse', JSON.parse(readFileSync('fixtures/ranking/ranking-snapshot-dbd-1v4-quartet.json', 'utf8')));
    await serveLive(page, files);
    await page.goto(symmetricUmbrella);
    await expect(page.locator('#cards .lb-card .lb-card__title')).toHaveText(killers);
    await expect(page.locator('#status')).toBeEmpty();
    await page.goto(symmetricPreview);
    await expect(page).toHaveURL(/publication=pub-42/);
    await expect(page.locator('#publications a')).toHaveText(['All', ...killers]);
    await page.goto(symmetricPreview + '?publication=' + quartet);
    await expect(page.locator('#status')).toContainText('Publication unavailable');
    await expect(page.locator('#standings')).toBeEmpty();
  });

  for (const [what, files] of [['publishes no 1v1 rankings', { 'index.json': {
    index_version: '2.0', deployment_id: 'dbd', publications: [] } }], ['is unavailable', null]] as const) {
    test(`every killer shows a fictional sample when the live index ${what}`, async ({ page }) => {
      await serveLive(page, files);
      await page.goto(symmetricUmbrella);
      const cards = page.locator('#cards .lb-card');
      await expect(cards.locator('.lb-card__title')).toHaveText(killers);
      await expect(cards.locator('.lb-card__sample')).toHaveCount(killers.length);
      await expect(page.locator('#status')).toBeEmpty();
      await page.goto(symmetricPreview);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Blight 1v1 Leaderboard');
      await expect(page.locator('#sample-notice')).toBeVisible();
      await expect(page.locator('#publications a')).toHaveText(['All', ...killers]);
    });
  }

  test('a 1v1 leaderboard that fails to load can be retried', async ({ page }) => {
    await page.route(live + 'publications/wraith/manifest.json', route => route.fulfill({ status: 503 }), { times: 1 });
    await page.goto(symmetricPreview + '?publication=pub-42');
    await expect(page.locator('#status')).toContainText('Could not load these rankings');
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.locator('#standings')).toContainText('Autumn 2026');
  });

  // A symmetric 1v1 publication can go live before anyone qualifies. The
  // Trapper season served here is the publisher's own snapshot of that state
  // (tests/fixtures/ranking-snapshot-live-trapper-empty.json). While its season
  // is in progress, the pages show the website's fictional Trapper sample
  // instead and say so; the sample publication of The Trapper is not added.
  const trapperSample = ['夜凪', 'Morrow', 'Echo', 'Echo', 'Last Lantern at the Exit Gate', 'Mika'];

  test('a 1v1 season without eligible players shows fictional sample standings, marked as such', async ({ page }) => {
    const files = kitFiles();
    const trapper = publish(files, 'trapper', JSON.parse(readFileSync('tests/fixtures/ranking-snapshot-live-trapper-empty.json', 'utf8')));
    await serveLive(page, files);
    await page.goto(symmetricUmbrella);
    const cards = page.locator('#cards .lb-card');
    await expect(cards.locator('.lb-card__title')).toHaveText(killers);
    const card = cards.filter({ hasText: 'The Trapper' });
    await expect(card.locator('.lb-card__season')).toHaveText('Season 0');
    await expect(card.locator('.lb-card__sample')).toHaveText('Fictional sample: no player is eligible yet');
    await expect(card.locator('.lb-card__display-name')).toHaveText(trapperSample.slice(0, 4));
    await expect(card.locator('.lb-card__portrait img')).toBeVisible();

    await card.click();
    await expect(page).toHaveURL(new RegExp(`publication=${trapper}`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Trapper 1v1 Leaderboard');
    const notice = page.locator('#sample-notice');
    await expect(notice).toBeVisible();
    await expect(notice.getByText('No player meets this season’s eligibility requirements yet.')).toBeVisible();
    await expect(notice.getByText('This leaderboard is not published yet.')).toBeHidden();
    const board = page.locator('#standings');
    await expect(board.locator('.ranking__meta').first()).toContainText('Season 0 · In progress');
    await expect(board.locator('.standing__display-name:visible')).toHaveText(trapperSample);
    await expect(page.locator('#banner img')).toBeVisible();

    await page.locator('#publications').getByRole('link', { name: 'The Wraith' }).click();
    await expect(board.locator('.standing__display-name:visible')).toHaveText(['Echo', 'Echo', '月']);
    await expect(notice).toBeHidden();
  });
});

// The published symmetric 1v1 pages read the same live index as the preview
// pages above but never show fictional samples: only what the index publishes,
// an empty board for a season nobody is eligible for yet, and an error to
// retry when the index cannot be read.
const publishedUmbrella = '/game-modes/1v1-symmetric/leaderboards/';
const publishedLeaderboard = publishedUmbrella + 'leaderboard/';

test.describe('published symmetric 1v1 pages', () => {
  // Browser-test builds serve the fictional index too, so a published page
  // that reached for it would find it.
  let sampleReads: string[];
  test.beforeEach(async ({ page }) => {
    sampleReads = [];
    page.on('request', req => {
      if (req.url().includes('/ranking-samples/')) sampleReads.push(req.url());
    });
    await serveLive(page, kitFiles());
  });
  test.afterEach(() => expect(sampleReads).toEqual([]));

  test('list only the published killers, open to search engines, leading to their leaderboard and back', async ({ page }) => {
    await page.goto(publishedUmbrella);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('1v1 Symmetric Leaderboards');
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    const cards = page.locator('#cards .lb-card');
    await expect(cards.locator('.lb-card__title')).toHaveText(['The Wraith']);
    await expect(page.locator('#status')).toBeEmpty();
    await expect(cards.locator('.lb-card__sample')).toHaveCount(0);

    await cards.first().click();
    await expect(page).toHaveURL(/\/game-modes\/1v1-symmetric\/leaderboards\/leaderboard\/\?publication=pub-42&season=s-3$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Wraith 1v1 Leaderboard');
    await expect(page.locator('#publications a')).toHaveText(['All', 'The Wraith']);
    await expect(page.locator('#sample-notice [data-reason]')).toHaveCount(0);
    await expect(page.locator('#standings .standing__display-name:visible')).toHaveText(['Echo', 'Echo', '月']);
    await page.getByRole('link', { name: '← All symmetric 1v1 leaderboards' }).click();
    await expect(page).toHaveURL(new RegExp(publishedUmbrella + '$'));
  });

  test('a season without eligible players shows its empty board, not samples', async ({ page }) => {
    const files = kitFiles();
    const trapper = publish(files, 'trapper', JSON.parse(readFileSync('tests/fixtures/ranking-snapshot-live-trapper-empty.json', 'utf8')));
    await serveLive(page, files);
    await page.goto(publishedUmbrella);
    const cards = page.locator('#cards .lb-card');
    await expect(cards.locator('.lb-card__title')).toHaveText(['The Wraith', 'The Trapper']);
    const card = cards.filter({ hasText: 'The Trapper' });
    await expect(card.locator('.lb-card__season')).toHaveText('Season 0');
    await expect(card.locator('.lb-card__empty')).toContainText('meet the eligibility requirements yet');
    await expect(card.locator('.lb-card__sample')).toHaveCount(0);
    await expect(card.locator('.lb-card__display-name')).toHaveCount(0);

    await card.click();
    await expect(page).toHaveURL(new RegExp(`publication=${trapper}`));
    const board = page.locator('#standings');
    await expect(board.locator('.ranking__meta').first()).toContainText('Season 0 · In progress');
    await expect(board).toContainText('meet the eligibility requirements in this snapshot');
    await expect(board.locator('.standing__display-name')).toHaveCount(0);
    await expect(page.locator('#sample-notice')).toBeHidden();
  });

  test('an unavailable index is an error to retry, not samples', async ({ page }) => {
    await serveLive(page, null);
    await page.goto(publishedUmbrella);
    await expect(page.locator('#status')).toHaveText('Could not load the rankings. Please retry.');
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
    await expect(page.locator('#cards .lb-card')).toHaveCount(0);

    await page.goto(publishedLeaderboard);
    await expect(page.locator('#status')).toHaveText('Could not load these rankings. Please retry.');
    await expect(page.locator('#standings')).toBeEmpty();

    await serveLive(page, kitFiles());
    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.locator('#standings')).toContainText('Autumn 2026');
  });

  test('mark the chosen killer in the sidebar as the current page', async ({ page }) => {
    const files = kitFiles();
    publish(files, 'trapper', JSON.parse(readFileSync('tests/fixtures/ranking-snapshot-live-trapper-empty.json', 'utf8')));
    await serveLive(page, files);
    const trapper = page.locator(`#starlight__sidebar a[href="${publishedLeaderboard}?publication=dbd-1v1-symmetric-trapper"]`);
    await page.goto(publishedLeaderboard + '?publication=dbd-1v1-symmetric-trapper');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Trapper 1v1 Leaderboard');
    await expect(page.locator('#starlight__sidebar [aria-current="page"]')).toHaveCount(1);
    await expect(trapper).toHaveAttribute('aria-current', 'page');

    await page.locator('#publications').getByRole('link', { name: 'The Wraith' }).click();
    await expect(page).toHaveURL(/publication=pub-42/);
    await expect(page.locator('#starlight__sidebar [aria-current="page"]')).toHaveCount(0);
    await page.goBack();
    await expect(trapper).toHaveAttribute('aria-current', 'page');
  });

  test('are in the sidebar, not linked from the overview, in each locale with an untranslated notice', async ({ page }) => {
    await page.goto('/game-modes/1v1-symmetric/');
    const sidebar = page.locator('#starlight__sidebar');
    const group = sidebar.locator('details').filter({ has: page.locator(':scope > summary', { hasText: /^\s*1v1 Leaderboards\s*$/ }) });
    await expect(group.locator('a')).toHaveText(['Overview', 'Blight', 'Cannibal', 'Clown', 'Demogorgon', 'Doctor',
      'Nightmare', 'Oni', 'Pig', 'Trapper', 'Wesker', 'Wraith']);
    await expect(group.locator(`a[href="${publishedUmbrella}"]`)).toHaveText('Overview');
    await expect(group.getByRole('link', { name: 'Trapper' }))
      .toHaveAttribute('href', publishedLeaderboard + '?publication=dbd-1v1-symmetric-trapper');
    await expect(group.locator('xpath=ancestor::details[1]/summary')).toHaveText(/^\s*Leaderboards\s*$/);
    await expect(page.locator(`.sl-markdown-content a[href="${publishedUmbrella}"]`)).toHaveCount(0);

    await page.goto('/ja/game-modes/1v1-symmetric/leaderboards/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    await expect(page.getByText('このコンテンツはまだ日本語訳がありません。')).toBeVisible();
    await expect(page.locator('#starlight__sidebar [aria-current="page"]')).toHaveText('リーダーボード一覧');
    await expect(page.locator('#cards .lb-card a').first())
      .toHaveAttribute('href', '/ja/game-modes/1v1-symmetric/leaderboards/leaderboard/?publication=pub-42');
    await page.locator('#cards .lb-card').first().click();
    await expect(page).toHaveURL(/\/ja\/game-modes\/1v1-symmetric\/leaderboards\/leaderboard\/\?publication=pub-42/);
    await page.locator('#publications').getByRole('link', { name: 'All' }).click();
    await expect(page).toHaveURL(/\/ja\/game-modes\/1v1-symmetric\/leaderboards\/$/);
  });
});
