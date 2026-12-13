// The index-driven leaderboard pages, laid out like the build-time previews
// of each game mode: an umbrella page and one page per leaderboard.
//   - startLeaderboardCards() runs the umbrella page
//     (src/pages/preview/leaderboards/index.astro): one card per publication
//     in the ranking index, showing its current season's leaders
//     (cards-html.ts).
//   - startRankings() runs the leaderboard page
//     (src/pages/preview/leaderboards/leaderboard.astro): discovers the
//     chosen publication's seasons, loads the chosen snapshot and shows it with
//     the killer banner, the killer switcher strip (led by the "All" pill back
//     to the umbrella page) and the leaderboard (leaderboard-html.ts,
//     standings-dom.ts).
import { normalize } from '../balancing/normalize';
import type { BannerSource } from '../killers/banners';
import { renderCardHtml, type CardImage } from './cards-html';
import { discover, loadSeason, seasons, type Choice, type SeasonChoice, type SeasonView } from './discovery';
import { renderLeaderboardHtml } from './leaderboard-html';
import { formatDate, loadLeaderboard, type LeaderboardView } from './snapshot';
import { initStandings } from './standings-dom';

/** "Autumn 2026 · In progress", "Summer 2026 · Ended Oct 1, 2026". */
function seasonText({ label, ends_at }: SeasonView['data']['season']) {
  return `${label} · ${ends_at === null ? 'In progress' : 'Ended ' + formatDate(ends_at)}`;
}

/** Art keyed by normalize() of killer names, for the killer a publication's scope names. */
function artFor<T>(art: Record<string, T>, view: LeaderboardView | undefined): T | undefined {
  const labels = view?.snapshot.publication.scope.map(({ value }) => value.label) ?? [];
  return labels.map((label) => art[normalize(label)] ?? art[normalize('The ' + label)]).find(Boolean);
}

/** The leaderboard page of a publication, relative to the umbrella page. */
function leaderboardHref(base: string, publicationId: string) {
  return base + '?' + new URLSearchParams({ publication: publicationId });
}

/**
 * The umbrella page: a card per publication, in index order, each linking to
 * its leaderboard page. Cards appear as soon as the index is read and fill in
 * as each publication's current season loads; one that fails keeps its link.
 */
export function startLeaderboardCards(root: HTMLElement) {
  const url = new URL(root.dataset.index!, location.href);
  const base = root.dataset.leaderboard!;
  const portraits: Record<string, CardImage> = JSON.parse(root.dataset.portraits ?? '{}');
  const cards = root.querySelector<HTMLElement>('#cards')!;
  const status = root.querySelector<HTMLElement>('#status')!;
  const retry = root.querySelector<HTMLButtonElement>('#retry')!;
  let pending: AbortController | undefined;

  function card(choice: Choice, id: string, view: LeaderboardView | { status: string }) {
    const portrait = 'snapshot' in view ? artFor(portraits, view) : undefined;
    const template = document.createElement('template');
    template.innerHTML = renderCardHtml({
      id, label: choice.label, href: leaderboardHref(base, choice.publication_id), portrait, view,
    });
    return template.content.firstElementChild!;
  }

  async function fill(choice: Choice, id: string, slot: Element, signal: AbortSignal) {
    try {
      const [current] = await seasons(choice, signal);
      const season = await loadSeason(choice, current, signal);
      if (!signal.aborted) slot.replaceWith(card(choice, id, loadLeaderboard(season.data)));
    } catch (error) {
      if (signal.aborted) return;
      console.warn('Ranking request failed', error);
      slot.replaceWith(card(choice, id, { status: 'Could not load these standings.' }));
    }
  }

  async function update() {
    pending?.abort();
    pending = new AbortController();
    const { signal } = pending;
    retry.hidden = true;
    status.textContent = 'Loading rankings…';
    cards.replaceChildren();
    try {
      const choices = await discover(url, signal);
      if (signal.aborted) return;
      status.textContent = choices.length ? '' : 'No rankings have been published yet.';
      const slots = choices.map((choice, i) => card(choice, 'publication-' + i, { status: 'Loading…' }));
      cards.replaceChildren(...slots);
      await Promise.all(choices.map((choice, i) => fill(choice, 'publication-' + i, slots[i], signal)));
    } catch (error) {
      if (signal.aborted) return;
      console.warn('Ranking request failed', error);
      status.textContent = 'Could not load the rankings. Please retry.';
      retry.hidden = false;
    }
  }

  retry.onclick = () => void update();
  void update();
}

export function startRankings(root: HTMLElement) {
  const url = new URL(root.dataset.index!, location.href);
  const umbrella = root.dataset.umbrella!;
  const banners: Record<string, BannerSource> = JSON.parse(root.dataset.banners ?? '{}');
  const heading = document.getElementById('_top');
  const pageTitle = { heading: heading?.textContent ?? '', document: document.title };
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

  /** The page title names the chosen publication, as the per-killer pages name their killer. */
  function showTitle(label: string | undefined) {
    const title = label ?? pageTitle.heading;
    if (heading) heading.textContent = title;
    document.title = title + pageTitle.document.slice(pageTitle.heading.length);
  }

  /**
   * The killer strip: "All" back to the umbrella page, then one pill per
   * publication, the chosen one marked.
   */
  function showPublications(id: string | undefined) {
    current = id;
    const pill = (label: string, href: string) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'lb-switcher__pill';
      link.href = href;
      link.textContent = label;
      item.append(link);
      return { item, link };
    };
    const all = pill('All', umbrella);
    all.item.className = 'lb-switcher__all lb-switcher__all--last';
    const list = publications.querySelector('ul')!;
    list.replaceChildren(all.item, ...choices.map(({ publication_id, label }) => {
      const { item, link } = pill(label, leaderboardHref('', publication_id));
      link.dataset.publication = publication_id;
      if (publication_id === id) link.setAttribute('aria-current', 'page');
      return item;
    }));
    publications.hidden = !choices.length;
    showTitle(choices.find((p) => p.publication_id === id)?.label);
  }

  /** Banner of the killer the publication's scope names, if there is art for it. */
  function showBanner(view: LeaderboardView | undefined) {
    const source = artFor(banners, view);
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
