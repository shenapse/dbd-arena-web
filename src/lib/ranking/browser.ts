// The index-driven leaderboard pages, laid out like the build-time previews
// of each game mode: an umbrella page and one page per leaderboard.
//   - startLeaderboardCards() runs an umbrella page
//     (src/components/IndexLeaderboardCards.astro): one card per publication
//     in the ranking index, showing its current season's leaders
//     (cards-html.ts).
//   - startRankings() runs a leaderboard page
//     (src/components/IndexLeaderboard.astro): discovers the chosen
//     publication's seasons, loads the chosen snapshot and shows it with the
//     killer banner, the killer switcher strip (led by the "All" pill back to
//     the umbrella page) and the leaderboard (leaderboard-html.ts,
//     standings-dom.ts).
// Both pages cover every publication in the index unless the page names a
// game mode in data-mode (modes.ts). Then they keep only the publications
// whose current season follows that mode's evidence contract, name each by the
// killer its scope names and use the mode's page copy. Telling the mode needs
// each publication's current snapshot, so a mode's leaderboard page loads
// those too, not just the chosen one. A mode's pages read the live ranking
// index. Only a page with data-samples, a preview page of a build that may
// carry them (RANKING_SAMPLES in publications.ts), shows fictional samples:
// with a fallback index (symmetric 1v1) it also reads the website's fictional
// one and adds its publication for every killer the live index does not
// publish, and a symmetric 1v1 season in progress that no player qualifies
// for yet shows fictional sample standings instead. Both kinds of sample are
// marked as such (samples.ts, sample-index.ts). Elsewhere an empty board
// stays empty and an unreadable index is an error to retry.
import { normalize } from '../balancing/normalize';
import type { BannerSource } from '../killers/banners';
import { renderCardHtml, type CardImage } from './cards-html';
import { discover, loadSeason, seasons, type Choice, type SeasonChoice, type SeasonView } from './discovery';
import { renderLeaderboardHtml } from './leaderboard-html';
import { modeFor } from './modes';
import { withSample, type SampleReason, type ShownView } from './samples';
import { formatDate, loadLeaderboard, type LeaderboardFormat, type LeaderboardView } from './snapshot';
import { initStandings } from './standings-dom';

/**
 * "Autumn 2026 · In progress", "Summer 2026 · Ended Oct 1, 2026". A season
 * with a planned end, as envelope 1.x requires, is in progress until then:
 * "Autumn 2026 · In progress · Ends Jan 1, 2027".
 */
function seasonText({ label, ends_at }: SeasonView['data']['season']) {
  if (ends_at === null) return `${label} · In progress`;
  return Date.parse(ends_at) > Date.now()
    ? `${label} · In progress · Ends ${formatDate(ends_at)}`
    : `${label} · Ended ${formatDate(ends_at)}`;
}

/** Art keyed by normalize() of killer names, for the killer a publication's scope names. */
function artFor<T>(art: Record<string, T>, view: LeaderboardView | undefined): T | undefined {
  const labels = view?.snapshot.publication.scope.map(({ value }) => value.label) ?? [];
  return labels.map((label) => art[normalize(label)] ?? art[normalize('The ' + label)]).find(Boolean);
}

/** The killer a publication's scope names, e.g. "The Wraith". */
function killerOf(view: LeaderboardView) {
  return view.snapshot.publication.scope.map(({ value }) => value.label).join(' · ');
}

/**
 * The killer a publication covers, as a key: a sample publication stands in
 * for a live one with the same. Scope IDs are opaque and differ between
 * deployments, so the name decides, as for the killer art.
 */
function killerKey(view: LeaderboardView) {
  return normalize(killerOf(view));
}

/** The page's fallback index (modes.ts), if it has one. */
function fallbackIndex(root: HTMLElement) {
  return root.dataset.fallback ? new URL(root.dataset.fallback, location.href) : undefined;
}

/**
 * The view to show for a season: with sample standings for an empty season
 * on a page that shows samples (data-samples), else as published.
 */
function sampled(root: HTMLElement, view: LeaderboardView): Promise<ShownView> | ShownView {
  return root.dataset.samples === undefined ? { view, sample: false } : withSample(view);
}

/**
 * The publications of the ranking index and, with a fallback index, those of
 * the website's sample index too. Without a fallback a failure to read the
 * ranking index is the page's; with one, the page goes on with the samples.
 */
async function discoverAll(url: URL, fallback: URL | undefined, signal: AbortSignal) {
  if (!fallback) return { live: await discover(url, signal), samples: [] };
  const [live, samples] = await Promise.all([
    discover(url, signal).catch((error) => {
      if (!signal.aborted) console.warn('Ranking index unavailable; showing samples', error);
      return [];
    }),
    discover(fallback, signal),
  ]);
  return { live, samples };
}

/** A publication's current season. */
async function currentView(choice: Choice, signal: AbortSignal) {
  const [current] = await seasons(choice, signal);
  return loadLeaderboard((await loadSeason(choice, current, signal)).data);
}

/** The leaderboard page of a publication, relative to the umbrella page. */
function leaderboardHref(base: string, publicationId: string) {
  return base + '?' + new URLSearchParams({ publication: publicationId });
}

/**
 * The umbrella page: a card per publication, in index order, each linking to
 * its leaderboard page. Cards appear as soon as the index is read and fill in
 * as each publication's current season loads; one that fails keeps its link.
 * On a mode's page a card appears only once its season shows it belongs to
 * the mode, titled by its killer; one that fails cannot tell and is kept.
 */
export function startLeaderboardCards(root: HTMLElement) {
  const url = new URL(root.dataset.index!, location.href);
  const fallback = fallbackIndex(root);
  const base = root.dataset.leaderboard!;
  const mode = modeFor(root.dataset.mode);
  const empty = `No ${mode?.noun ?? 'rankings'} have been published yet.`;
  const portraits: Record<string, CardImage> = JSON.parse(root.dataset.portraits ?? '{}');
  const cards = root.querySelector<HTMLElement>('#cards')!;
  const status = root.querySelector<HTMLElement>('#status')!;
  const retry = root.querySelector<HTMLButtonElement>('#retry')!;
  let pending: AbortController | undefined;

  function card(choice: Choice, id: string, view: LeaderboardView | { status: string }, sample: SampleReason | false = false) {
    const loaded = 'snapshot' in view;
    const portrait = loaded ? artFor(portraits, view) : undefined;
    const label = mode && loaded ? killerOf(view) : choice.label;
    const template = document.createElement('template');
    template.innerHTML = renderCardHtml({
      id, label, href: leaderboardHref(base, choice.publication_id), portrait, view, sample,
    });
    const element = template.content.firstElementChild as HTMLElement;
    element.dataset.label = label;
    return element;
  }

  /**
   * Replaces the slot with the publication's card, or drops it. Returns
   * whether a card is shown and, once loaded, the killer it covers.
   */
  async function fill(choice: Choice, id: string, slot: ChildNode, signal: AbortSignal) {
    try {
      const view = await currentView(choice, signal);
      if (signal.aborted) return { shown: false };
      if (mode && view.format !== mode.format) {
        slot.remove();
        return { shown: false };
      }
      const shown = await sampled(root, view);
      if (signal.aborted) return { shown: false };
      slot.replaceWith(card(choice, id, shown.view, shown.sample));
      return { shown: true, killer: killerKey(view) };
    } catch (error) {
      if (signal.aborted) return { shown: false };
      console.warn('Ranking request failed', error);
      slot.replaceWith(card(choice, id, { status: 'Could not load these standings.' }));
      return { shown: true };
    }
  }

  /**
   * Replaces the slot with a sample publication's card, once the ranking
   * index's publications show that none covers its killer; else drops it.
   */
  async function fillSample(choice: Choice, id: string, slot: ChildNode, signal: AbortSignal,
    published: Promise<{ killer?: string }[]>) {
    try {
      const view = await currentView(choice, signal);
      const covered = new Set((await published).map(({ killer }) => killer));
      if (signal.aborted || covered.has(killerKey(view)) || view.format !== mode?.format) {
        slot.remove();
        return false;
      }
      slot.replaceWith(card(choice, id, view, 'unpublished'));
      return true;
    } catch (error) {
      if (!signal.aborted) console.warn('Sample standings unavailable', error);
      slot.remove();
      return false;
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
      const { live, samples } = await discoverAll(url, fallback, signal);
      if (signal.aborted) return;
      const choices = [...live, ...samples];
      // A mode's page cannot tell which publications belong to it yet, so
      // it holds their places with empty nodes instead of placeholder cards.
      status.textContent = !choices.length ? empty : mode ? 'Loading rankings…' : '';
      const slots = choices.map((choice, i) =>
        mode ? document.createComment(choice.publication_id) : card(choice, 'publication-' + i, { status: 'Loading…' }));
      cards.replaceChildren(...slots);
      const published = Promise.all(live.map((choice, i) => fill(choice, 'publication-' + i, slots[i], signal)));
      const sampled = Promise.all(samples.map((choice, i) =>
        fillSample(choice, 'publication-' + (live.length + i), slots[live.length + i], signal, published)));
      const shown = [...(await published).map((result) => result.shown), ...await sampled];
      if (signal.aborted) return;
      // Live and sample cards together read as one list of killers.
      if (samples.length) {
        const byLabel = (a: HTMLElement, b: HTMLElement) => a.dataset.label!.localeCompare(b.dataset.label!, 'en');
        cards.replaceChildren(...[...(cards.children as HTMLCollectionOf<HTMLElement>)].sort(byLabel));
      }
      if (mode) status.textContent = shown.some(Boolean) ? '' : empty;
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
  const fallback = fallbackIndex(root);
  const umbrella = root.dataset.umbrella!;
  const mode = modeFor(root.dataset.mode);
  const empty = `No ${mode?.noun ?? 'rankings'} have been published yet.`;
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
  const sampleNotice = root.querySelector<HTMLElement>('#sample-notice')!;
  let choices: Choice[] = [];
  /** The publications among the choices that come from the fallback index, by ID. */
  let samples = new Set<string>();
  let current: string | undefined;
  let entries: SeasonChoice[] = [];
  let previous: SeasonView | undefined;
  let pending: AbortController | undefined;
  /** On a mode's page, what each publication's current season showed, by publication ID. */
  const known = new Map<string, { href: string; format: LeaderboardFormat; killer: string; key: string }>();

  /**
   * The mode and killer of a publication's current season. A snapshot already
   * seen is not loaded again, and a publication that fails keeps what its
   * last good season showed.
   */
  async function classify(choice: Choice, signal: AbortSignal) {
    const id = choice.publication_id;
    try {
      const [entry] = await seasons(choice, signal);
      const seen = known.get(id);
      if (seen?.href === entry.url.href) return seen;
      const view = loadLeaderboard((await loadSeason(choice, entry, signal)).data);
      const result = { href: entry.url.href, format: view.format, killer: killerOf(view), key: killerKey(view) };
      known.set(id, result);
      return result;
    } catch (error) {
      const seen = known.get(id);
      if (seen && !signal.aborted) return seen;
      throw error;
    }
  }

  /**
   * The publications the page shows: all of the index's, in index order, or on
   * a mode's page those of the mode, labelled by their killer. With a fallback
   * index, its publications fill in for the killers the index does not cover,
   * and all of them are ordered by killer. Failures only matter when they may
   * hide the publication asked for, or every one.
   */
  async function shown(all: { live: Choice[]; samples: Choice[] }, wanted: string | null, signal: AbortSignal) {
    if (!mode) return { choices: all.live, samples: new Set<string>() };
    const classifyAll = (list: Choice[]) => Promise.allSettled(list.map((choice) => classify(choice, signal)));
    const [liveResults, sampleResults] = await Promise.all([classifyAll(all.live), classifyAll(all.samples)]);
    const matching = (list: Choice[], results: typeof liveResults) => list.flatMap((choice, i) => {
      const result = results[i];
      return result.status === 'fulfilled' && result.value.format === mode.format
        ? [{ choice: { ...choice, label: result.value.killer }, key: result.value.key }] : [];
    });
    const live = matching(all.live, liveResults);
    const covered = new Set(live.map(({ key }) => key));
    const filled = matching(all.samples, sampleResults).filter(({ key }) => !covered.has(key));
    const choices = [...live, ...filled].map(({ choice }) => choice);
    if (filled.length) choices.sort((a, b) => a.label.localeCompare(b.label, 'en'));
    const results = [...liveResults, ...sampleResults];
    const failed = [...all.live, ...all.samples].findIndex((choice, i) => results[i].status === 'rejected' &&
      (wanted === null ? !choices.length : choice.publication_id === wanted));
    if (failed >= 0) throw (results[failed] as PromiseRejectedResult).reason;
    return { choices, samples: new Set(filled.map(({ choice }) => choice.publication_id)) };
  }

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
    const title = label === undefined ? pageTitle.heading : mode ? mode.leaderboardTitle(label) : label;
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
    markSidebar(id);
  }

  /**
   * Mark the sidebar entry of the chosen publication as the current page.
   * Starlight compares sidebar links by path alone, so it cannot tell apart
   * the entries that lead to this page with different ?publication= queries
   * (astro.config.mjs).
   */
  function markSidebar(id: string | undefined) {
    for (const entry of document.querySelectorAll<HTMLAnchorElement>('#starlight__sidebar a[href]')) {
      const href = new URL(entry.href);
      if (href.pathname !== location.pathname || !href.searchParams.has('publication')) continue;
      if (href.searchParams.get('publication') === id) entry.setAttribute('aria-current', 'page');
      else entry.removeAttribute('aria-current');
    }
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

  function show(content?: HTMLElement, view?: LeaderboardView, sample: SampleReason | false = false) {
    standings.replaceChildren(...(content ? [content] : []));
    sampleNotice.hidden = !sample;
    for (const notice of sampleNotice.querySelectorAll<HTMLElement>('[data-reason]')) {
      notice.hidden = notice.dataset.reason !== sample;
    }
    showBanner(view);
    initStandings(standings);
  }

  function clear() {
    previous = undefined;
    show();
  }

  function render(season: SeasonView, { view, sample }: ShownView) {
    const ranking = document.createElement('div');
    ranking.className = 'ranking ranking--js';
    ranking.innerHTML = renderLeaderboardHtml(view, {
      boardIntroduction: mode
        ? mode.boardIntroduction(killerOf(view))
        : season.data.boards.map((board) => board.description),
      competition: mode?.competition,
      season: seasonText(season.data.season),
    });
    show(ranking, view, sample);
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
        const next = await shown(await discoverAll(url, fallback, signal), pubId, signal);
        if (signal.aborted) return;
        ({ choices, samples } = next);
      }
      // Without a choice in the URL, the first published one is shown, else the first sample.
      showPublications(pubId ?? (choices.find((p) => !samples.has(p.publication_id)) ?? choices[0])?.publication_id);
      const choice = choices.find(p => p.publication_id === current);
      if (!choice) {
        clear();
        select(season, [], null);
        status.textContent = choices.length ? 'Publication unavailable. Choose another publication.' : empty;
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
      if (view !== previous) {
        const leaderboard = loadLeaderboard(view.data);
        const shown: ShownView = samples.has(choice.publication_id)
          ? { view: leaderboard, sample: 'unpublished' }
          : await sampled(root, leaderboard);
        if (signal.aborted) return;
        render(view, shown);
      }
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
