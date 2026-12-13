import { discover, loadSeason, seasons, type Choice, type SeasonChoice, type SeasonView } from './discovery';
import { renderSeason } from './render-season';

export function startRankings(root: HTMLElement) {
  const url = new URL(root.dataset.index!, location.href);
  const publication = root.querySelector<HTMLSelectElement>('#publication')!;
  const season = root.querySelector<HTMLSelectElement>('#season')!;
  const status = root.querySelector<HTMLElement>('#status')!;
  const refresh = root.querySelector<HTMLButtonElement>('#refresh')!;
  const standings = root.querySelector<HTMLElement>('#standings')!;
  let choices: Choice[] = [];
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

  function link(publicationId: string, seasonId?: string, push = false) {
    const page = new URL(location.href);
    page.searchParams.set('publication', publicationId);
    if (seasonId === undefined) page.searchParams.delete('season');
    else page.searchParams.set('season', seasonId);
    if (push) history.pushState(null, '', page);
    else history.replaceState(null, '', page);
  }

  function clear() {
    previous = undefined;
    standings.replaceChildren();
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
    if (from === 'index' && !previous) select(publication, [], null);
    try {
      if (from === 'index') {
        const next = await discover(url, signal);
        if (signal.aborted) return;
        choices = next;
        select(publication, choices.map(p => [p.publication_id, p.label]), pubId);
      }
      const choice = choices.find(p => p.publication_id === publication.value);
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
      if (view !== previous) standings.replaceChildren(renderSeason(view));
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

  publication.onchange = () => {
    link(publication.value, undefined, true);
    void update('publication');
  };
  season.onchange = () => {
    link(publication.value, season.value, true);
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
