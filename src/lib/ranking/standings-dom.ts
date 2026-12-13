// Player search and paging for the boards, and opening the standing a URL
// fragment points at (opponent links, shared URLs). Every row is in the page
// (see leaderboard-html.ts); this only hides and reveals them. Without
// JavaScript the full list is shown and a fragment link still scrolls to its
// row, which stays closed. The rules (what matches, which rows a page holds,
// what the status line says) live in standings-controls.ts; this wires them
// to the DOM.
import {
  matchesQuery,
  normaliseQuery,
  pageNumbers,
  pageOf,
  pageWindow,
  parsePage,
  statusText,
  type RowNoun,
} from './standings-controls';

interface BoardControls {
  root: HTMLElement;
  items: HTMLLIElement[];
  pageSize: number;
  /** Query parameter holding this board's page number. */
  param: string;
  /** What the rows are, for the status line. */
  noun: RowNoun;
  search: HTMLInputElement;
  status: HTMLElement;
  standings: HTMLElement;
  list: HTMLElement;
  pager: HTMLElement;
  pages: HTMLElement;
  compact: HTMLElement;
  prev: HTMLButtonElement;
  next: HTMLButtonElement;
  /** Normalised search text; empty when not searching. */
  query: string;
  page: number;
}

function boardsIn(root: ParentNode): BoardControls[] {
  return [...root.querySelectorAll<HTMLElement>('.board-standings[data-page-size]')].map((board) => {
    const pager = board.querySelector<HTMLElement>('[data-pager]')!;
    return {
      root: board,
      items: [...board.querySelectorAll<HTMLLIElement>('.standings__item')],
      pageSize: Number(board.dataset.pageSize),
      param: board.dataset.pageParam!,
      noun: { one: board.dataset.nounOne!, other: board.dataset.nounOther! },
      search: board.querySelector<HTMLInputElement>('[data-search]')!,
      status: board.querySelector<HTMLElement>('[data-status]')!,
      standings: board.querySelector<HTMLElement>('[data-standings]')!,
      list: board.querySelector<HTMLElement>('.standings__list')!,
      pager,
      pages: pager.querySelector<HTMLElement>('[data-pages]')!,
      compact: pager.querySelector<HTMLElement>('[data-compact]')!,
      prev: pager.querySelector<HTMLButtonElement>('[data-step="-1"]')!,
      next: pager.querySelector<HTMLButtonElement>('[data-step="1"]')!,
      query: '',
      page: 1,
    };
  });
}

/** Boards of the leaderboard currently shown. */
let boards: BoardControls[] = [];
let listening = false;

function render(b: BoardControls) {
  const rows = b.items.filter((li) => matchesQuery(li.dataset.searchText!, b.query));
  const view = pageWindow(rows.length, b.page, b.pageSize);
  const { count } = view;
  b.page = view.page;
  const shown = new Set(rows.slice(view.start, view.end));

  for (const li of b.items) {
    const visible = shown.has(li);
    // A row leaving the page closes, so it is not found open later.
    if (!visible) li.querySelector('details')!.open = false;
    li.hidden = !visible;
  }
  b.standings.hidden = rows.length === 0;
  b.status.textContent = statusText(b.items.length, rows.length, b.query ? b.search.value : '', view, b.noun);

  b.pager.hidden = count === 1;
  b.prev.disabled = b.page === 1;
  b.next.disabled = b.page === count;
  b.compact.textContent = `Page ${b.page} of ${count}`;
  b.pages.replaceChildren(
    ...pageNumbers(b.page, count).map((p) => {
      const li = document.createElement('li');
      if (p === null) {
        li.className = 'pager__gap';
        li.setAttribute('aria-hidden', 'true');
        li.textContent = '…';
      } else {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'pager__page';
        button.dataset.page = String(p);
        button.textContent = String(p);
        button.setAttribute('aria-label', `Page ${p}`);
        if (p === b.page) button.setAttribute('aria-current', 'page');
        li.append(button);
      }
      return li;
    }),
  );
}

function pageFromUrl(b: BoardControls): number {
  return parsePage(new URLSearchParams(location.search).get(b.param));
}

/** Mirror the board's page in the URL. Search results are not kept there. */
function writeUrl(b: BoardControls, mode: 'push' | 'replace', dropFragment = false) {
  if (b.query) return;
  const url = new URL(location.href);
  if (b.page === 1) url.searchParams.delete(b.param);
  else url.searchParams.set(b.param, String(b.page));
  if (dropFragment) url.hash = '';
  if (url.href === location.href) return;
  if (mode === 'push') history.pushState(history.state, '', url);
  else history.replaceState(history.state, '', url);
}

function targetedItem(): HTMLLIElement | null {
  let id: string;
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    return null;
  }
  const el = id ? document.getElementById(id) : null;
  return el instanceof HTMLLIElement && el.classList.contains('standings__item') ? el : null;
}

/** Show what the URL describes: the fragment's row if any, else each board's ?page. */
function syncFromUrl() {
  const target = targetedItem();
  // A target on a page that is not shown yet has not been scrolled to.
  const needsScroll = target !== null && target.getClientRects().length === 0;
  for (const b of boards) {
    b.query = '';
    b.search.value = '';
    const index = target ? b.items.indexOf(target) : -1;
    b.page = index >= 0 ? pageOf(index, b.pageSize) : pageFromUrl(b);
    render(b);
    // Records the target's page, and corrects a page number out of range.
    writeUrl(b, 'replace');
  }
  if (target) {
    target.querySelector('details')!.open = true;
    if (needsScroll) target.scrollIntoView({ block: 'start' });
  }
}

function goToPage(b: BoardControls, page: number) {
  b.page = page;
  render(b);
  // A fragment naming a row of this board would put the page back on reload.
  const target = targetedItem();
  writeUrl(b, 'push', target !== null && b.items.includes(target));
  // Bring the new page's first rows into view and start keyboard focus there.
  if (b.root.getBoundingClientRect().top < 0) b.root.scrollIntoView({ block: 'start' });
  b.list.focus({ preventScroll: true });
}

/**
 * Wire the search and pager of every board under `root` and show what the URL
 * describes. Call it again after replacing the leaderboard: the boards found
 * last replace the earlier ones.
 */
export function initStandings(root: ParentNode) {
  boards = boardsIn(root);
  for (const b of boards) {
    b.search.addEventListener('input', () => {
      b.query = normaliseQuery(b.search.value);
      // Clearing the search returns to the page the URL still holds.
      b.page = b.query ? 1 : pageFromUrl(b);
      render(b);
    });
    b.pager.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button');
      if (!button || button.disabled) return;
      if (button.dataset.step) goToPage(b, b.page + Number(button.dataset.step));
      else if (button.dataset.page && button.dataset.page !== String(b.page)) goToPage(b, Number(button.dataset.page));
    });
  }
  if (!listening) {
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    listening = true;
  }
  syncFromUrl();
  for (const b of boards) {
    b.root.querySelector<HTMLElement>('[data-tools]')!.hidden = false;
    // Hand row visibility over from the first-paint CSS to the hidden attributes.
    b.root.dataset.ready = '';
  }
}
