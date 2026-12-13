// The index-driven leaderboard page (src/pages/preview/leaderboards/index.astro):
// discovers publications and seasons from the ranking index, loads the chosen
// snapshot and shows it with the same design as the build-time previews
// (leaderboard-html.ts, standings-dom.ts, the killer banner and the killer
// switcher strip).
import { normalize } from '../balancing/normalize';
import type { BannerSource } from '../killers/banners';
import { discover, loadSeason, seasons, type Choice, type SeasonChoice, type SeasonView } from './discovery';
import { renderLeaderboardHtml } from './leaderboard-html';
import { formatDate, loadLeaderboard, type LeaderboardView } from './snapshot';
import { initStandings } from './standings-dom';

/** "Autumn 2026 · In progress", "Summer 2026 · Ended Oct 1, 2026". */
function seasonText({ label, ends_at }: SeasonView['data']['season']) {
  return `${label} · ${ends_at === null ? 'In progress' : 'Ended ' + formatDate(ends_at)}`;
}

export function startRankings(root: HTMLElement) {
  const url = new URL(root.dataset.index!, location.href);
  const banners: Record<string, BannerSource> = JSON.parse(root.dataset.banners ?? '{}');
  const publications = root.querySelector<HTMLElement>('#publications')!;
  const season = root.querySelector<HTMLSelectElement>('#season')!;
  const status = root.querySelector<HTMLElement>('#status')!;
  const refresh = root.querySelector<HTMLButtonElement>('#refresh')!;
  const standings = root.querySelector<HTMLElement>('#standings')!;
  const banner = root.querySelector<HTMLElement>('#banner')!;
  const bannerImage = banner.querySelector('img')!;
  let choices: Choice[] = [];
  let current: string | undefined;
  let entries: SeasonChoice[] = [];
  let previous: SeasonView | undefined;
  let pending: AbortController | undefined;

  function select(input: HTMLSelectElement, options: [string, string][], id: string | null) {
    input.replaceChildren(...options.map(([key, label]) => new Option(label, key)));
    if (id !== null) input.value = id;
    input.disabled = !options.length;
    if (input.selectedIndex < 0 && options.length) {
      input.add(new Option('Choose an option', '', true, true), 0);
      input.options[0].disabled = true;
    }
  }

  /** The killer strip: one pill per publication, the chosen one marked. */
  function showPublications(id: string | undefined) {
    current = id;
    const list = publications.querySelector('ul')!;
    list.replaceChildren(...choices.map(({ publication_id, label }) => {
      const item = document.createElement('li');
      const pill = document.createElement('a');
      pill.className = 'lb-switcher__pill';
      pill.href = '?' + new URLSearchParams({ publication: publication_id });
      pill.textContent = label;
      pill.dataset.publication = publication_id;
      if (publication_id === id) pill.setAttribute('aria-current', 'page');
      item.append(pill);
      return item;
    }));
    publications.hidden = !choices.length;
  }

  /** Banner of the killer the publication's scope names, if there is art for it. */
  function showBanner(view: LeaderboardView | undefined) {
    const labels = view?.snapshot.publication.scope.map(({ value }) => value.label) ?? [];
    const source = labels.map((label) => banners[normalize(label)] ?? banners[normalize('The ' + label)]).find(Boolean);
    banner.hidden = !source;
    if (!source || bannerImage.getAttribute('src') === source.src) return;
    bannerImage.srcset = source.srcset;
    bannerImage.sizes = source.sizes;
    bannerImage.src = source.src;
    bannerImage.style.cssText = source.style ?? '';
  }

  /**
   * Point the URL at a publication and season. A new choice is a fresh page:
   * the board pages and the row fragment of the previous one do not apply.
   */
  function link(publicationId: string, seasonId?: string, push = false) {
    const page = new URL(location.href);
    if (push) {
      page.hash = '';
      for (const key of [...page.searchParams.keys()]) if (key.startsWith('page')) page.searchParams.delete(key);
    }
    page.searchParams.set('publication', publicationId);
    if (seasonId === undefined) page.searchParams.delete('season');
    else page.searchParams.set('season', seasonId);
    if (push) history.pushState(null, '', page);
    else history.replaceState(history.state, '', page);
  }

  function show(content?: HTMLElement, view?: LeaderboardView) {
    standings.replaceChildren(...(content ? [content] : []));
    showBanner(view);
    initStandings(standings);
  }

  function clear() {
    previous = undefined;
    show();
  }

  function render(season: SeasonView) {
    const view = loadLeaderboard(season.data);
    const ranking = document.createElement('div');
    ranking.className = 'ranking ranking--js';
    ranking.innerHTML = renderLeaderboardHtml(view, {
      boardIntroduction: season.data.boards.map((board) => board.description),
      season: seasonText(season.data.season),
    });
    show(ranking, view);
  }

  // Selection changes can reuse the menus already fetched. Refreshes always
  // rediscover both files, using the browser's ordinary HTTP cache.
  async function update(from: 'index' | 'publication' | 'season' = 'index') {
    pending?.abort();
    pending = new AbortController();
    const { signal } = pending;
    const params = new URLSearchParams(location.search);
    const pubId = params.get('publication');
    const seasonId = params.get('season');
    if (previous && (previous.data.publication.publication_id !== pubId ||
        previous.data.season.season_id !== seasonId)) clear();

    refresh.disabled = true;
    status.textContent = previous ? '' : 'Loading rankings…';
    if (from !== 'season' && !previous) select(season, [], null);
    if (from === 'index' && !previous) {
      choices = [];
      showPublications(undefined);
    }
    try {
      if (from === 'index') {
        const next = await discover(url, signal);
        if (signal.aborted) return;
        choices = next;
      }
      // Without a choice in the URL, the first publication is shown.
      showPublications(pubId ?? choices[0]?.publication_id);
      const choice = choices.find(p => p.publication_id === current);
      if (!choice) {
        clear();
        select(season, [], null);
        status.textContent = choices.length ? 'Publication unavailable. Choose another publication.' :
          'No rankings have been published yet.';
        return;
      }
      if (previous && previous.data.deployment_id !== choice.deployment) clear();
      if (from !== 'season') {
        const next = await seasons(choice, signal);
        if (signal.aborted) return;
        entries = next;
        select(season, entries.map(e => [e.season.season_id, e.season.label]), seasonId);
      }
      const entry = entries.find(e => e.season.season_id === season.value);
      if (!entry) {
        clear();
        status.textContent = 'Season unavailable. Choose another season.';
        return;
      }
      link(choice.publication_id, entry.season.season_id);
      const view = await loadSeason(choice, entry, signal, previous);
      if (signal.aborted) return;
      if (view !== previous) render(view);
      previous = view;
      status.textContent = '';
      refresh.textContent = 'Refresh';
    } catch (error) {
      if (signal.aborted) return;
      console.warn('Ranking request failed', error);
      status.textContent = previous ? 'Refresh failed. Showing the last available standings.' :
        'Could not load these rankings. Please retry.';
      refresh.textContent = 'Retry';
    } finally {
      if (!signal.aborted) {
        pending = undefined;
        refresh.disabled = false;
      }
    }
  }

  publications.addEventListener('click', (event) => {
    const pill = (event.target as Element).closest<HTMLAnchorElement>('a[data-publication]');
    // Let the browser open a new tab or window as usual.
    if (!pill || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (pill.dataset.publication === current && !pending) return;
    link(pill.dataset.publication!, undefined, true);
    void update('publication');
  });
  season.onchange = () => {
    link(current!, season.value, true);
    void update('season');
  };
  refresh.onclick = () => void update();
  window.addEventListener('popstate', () => void update());
  const recheck = () => {
    if (!document.hidden && !pending) void update();
  };
  document.addEventListener('visibilitychange', recheck);
  window.setInterval(recheck, 5 * 60 * 1000);
  void update();
}
