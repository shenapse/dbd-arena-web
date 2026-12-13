import { readFileSync } from 'node:fs';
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
      manifest_path: 'other/manifest.json' });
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

// The symmetric 1v1 pages read the same index but keep only the publications
// whose current season follows the symmetric 1v1 evidence contract. The 1v4
// quartet fixture, served as a second publication, is one they must leave out.
const symmetricUmbrella = '/preview/leaderboards/1v1-symmetric/';
const symmetricPreview = '/preview/leaderboards/1v1-symmetric/leaderboard/';

async function addQuartetPublication(page: Page) {
  const quartet = JSON.parse(readFileSync('fixtures/ranking/ranking-snapshot-dbd-1v4-quartet.json', 'utf8'));
  quartet.deployment_id = 'website-preview';
  await page.route(indexPath, async route => {
    const index = await (await route.fetch()).json();
    index.publications.unshift({ publication_id: quartet.publication.publication_id, label: 'Nurse quartet',
      manifest_path: 'publications/nurse/manifest.json' });
    await route.fulfill({ json: index });
  });
  await page.route('**/publications/nurse/manifest.json', route => route.fulfill({ json: {
    manifest_version: '2.0', deployment_id: quartet.deployment_id,
    publication_id: quartet.publication.publication_id, season: quartet.season,
    snapshot_schema_version: quartet.schema_version, generated_at: quartet.generated_at,
    snapshot_path: 'snapshot.json', past_seasons: [],
  } }));
  await page.route('**/publications/nurse/snapshot.json', route => route.fulfill({ json: quartet }));
  return quartet.publication.publication_id as string;
}

test('the 1v1 umbrella page shows a card per killer leading to its 1v1 leaderboard and back', async ({ page }) => {
  await page.goto(symmetricUmbrella);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1v1 Symmetric Leaderboards');
  const card = page.locator('#cards .lb-card');
  await expect(card).toHaveCount(1);
  await expect(card.getByRole('heading', { level: 2 })).toHaveText('The Wraith');
  await expect(card.locator('.lb-card__portrait img')).toBeVisible();
  await expect(card.locator('.lb-card__display-name')).toHaveText(['Echo', 'Echo', '月']);
  await expect(page.locator('#status')).toBeEmpty();
  await card.click();
  await expect(page).toHaveURL(/\/preview\/leaderboards\/1v1-symmetric\/leaderboard\/\?publication=pub-42&season=s-3$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Wraith 1v1 Leaderboard');
  await expect(page).toHaveTitle(/^The Wraith 1v1 Leaderboard \|/);
  await expect(page.locator('#publications a')).toHaveText(['All', 'The Wraith']);
  await expect(page.locator('#publications [aria-current="page"]')).toHaveText('The Wraith');
  const board = page.locator('#standings');
  await expect(board.locator('.ranking__meta').first()).toContainText('DbD Arena 1v1 Symmetric');
  await expect(board).toContainText('This season’s top players in 1v1 matches with The Wraith.');
  await expect(board.locator('.standing__display-name:visible')).toHaveText(['Echo', 'Echo', '月']);
  await page.locator('#publications').getByRole('link', { name: 'All' }).click();
  await expect(page).toHaveURL(new RegExp(symmetricUmbrella + '$'));
  await page.goto(symmetricPreview);
  await expect(page.locator('#standings')).toContainText('Autumn 2026');
  await page.getByRole('link', { name: '← All symmetric 1v1 leaderboards' }).click();
  await expect(page).toHaveURL(new RegExp(symmetricUmbrella + '$'));
});

test('the 1v1 pages leave out publications of other game modes', async ({ page }) => {
  const quartet = await addQuartetPublication(page);
  await page.goto(umbrella);
  // Both publications load: the quartet one is left out below for its mode, not for an error.
  await expect(page.locator('#cards .lb-card__season')).toHaveCount(2);
  await page.goto(symmetricUmbrella);
  await expect(page.locator('#status')).toBeEmpty();
  await expect(page.locator('#cards .lb-card .lb-card__title')).toHaveText(['The Wraith']);
  await page.goto(symmetricPreview);
  await expect(page).toHaveURL(/publication=pub-42/);
  await expect(page.locator('#publications a')).toHaveText(['All', 'The Wraith']);
  await page.goto(symmetricPreview + '?publication=' + quartet);
  await expect(page.locator('#status')).toContainText('Publication unavailable');
  await expect(page.locator('#standings')).toBeEmpty();
});

test('the 1v1 pages say when no 1v1 rankings are published', async ({ page }) => {
  await page.route(indexPath, route => route.fulfill({ json: {
    index_version: '2.0', deployment_id: 'example', publications: [],
  } }));
  await page.goto(symmetricUmbrella);
  await expect(page.locator('#status')).toHaveText('No 1v1 symmetric rankings have been published yet.');
  await page.goto(symmetricPreview);
  await expect(page.locator('#status')).toHaveText('No 1v1 symmetric rankings have been published yet.');
});

test('a 1v1 leaderboard that fails to load can be retried', async ({ page }) => {
  await page.route(manifestPath, route => route.fulfill({ status: 503 }), { times: 1 });
  await page.goto(symmetricPreview + '?publication=pub-42');
  await expect(page.locator('#status')).toContainText('Could not load these rankings');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('#standings')).toContainText('Autumn 2026');
});

// A symmetric 1v1 publication can go live before anyone qualifies. The Trapper
// season served here is the publisher's own snapshot of that state
// (tests/fixtures/ranking-snapshot-live-trapper-empty.json), moved into the
// kit's deployment. While its season is in progress, the pages show the
// website's fictional Trapper sample instead and say so.
async function addEmptyTrapperPublication(page: Page) {
  const trapper = JSON.parse(readFileSync('tests/fixtures/ranking-snapshot-live-trapper-empty.json', 'utf8'));
  trapper.deployment_id = 'website-preview';
  const id = trapper.publication.publication_id as string;
  await page.route(indexPath, async route => {
    const index = await (await route.fetch()).json();
    index.publications.push({ publication_id: id, label: trapper.publication.label,
      manifest_path: 'publications/trapper/manifest.json' });
    await route.fulfill({ json: index });
  });
  await page.route('**/publications/trapper/manifest.json', route => route.fulfill({ json: {
    manifest_version: '2.0', deployment_id: trapper.deployment_id, publication_id: id,
    season: trapper.season, snapshot_schema_version: trapper.schema_version,
    generated_at: trapper.generated_at, snapshot_path: 'snapshots/current.json', past_seasons: [],
  } }));
  await page.route('**/publications/trapper/snapshots/current.json', route => route.fulfill({ json: trapper }));
  return id;
}

const trapperSample = ['夜凪', 'Morrow', 'Echo', 'Echo', 'Last Lantern at the Exit Gate', 'Mika'];

test('a 1v1 season without eligible players shows fictional sample standings, marked as such', async ({ page }) => {
  const trapper = await addEmptyTrapperPublication(page);
  await page.goto(symmetricUmbrella);
  const cards = page.locator('#cards .lb-card');
  await expect(cards.locator('.lb-card__title')).toHaveText(['The Wraith', 'The Trapper']);
  await expect(cards.first().locator('.lb-card__sample')).toHaveCount(0);
  const card = cards.last();
  await expect(card.locator('.lb-card__season')).toHaveText('Season 0');
  await expect(card.locator('.lb-card__sample')).toHaveText('Fictional sample: no player is eligible yet');
  await expect(card.locator('.lb-card__display-name')).toHaveText(trapperSample.slice(0, 4));
  await expect(card.locator('.lb-card__portrait img')).toBeVisible();

  await card.click();
  await expect(page).toHaveURL(new RegExp(`publication=${trapper}`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Trapper 1v1 Leaderboard');
  await expect(page.locator('#sample-notice')).toBeVisible();
  await expect(page.locator('#sample-notice')).toContainText('Fictional sample standings');
  const board = page.locator('#standings');
  await expect(board.locator('.ranking__meta').first()).toContainText('Season 0 · In progress');
  await expect(board.locator('.standing__display-name:visible')).toHaveText(trapperSample);
  await expect(page.locator('#banner img')).toBeVisible();

  await page.locator('#publications').getByRole('link', { name: 'The Wraith' }).click();
  await expect(board.locator('.standing__display-name:visible')).toHaveText(['Echo', 'Echo', '月']);
  await expect(page.locator('#sample-notice')).toBeHidden();
});
