import type { SeasonView } from './discovery';
import { formatTimestamp, readSymmetricFacts } from './snapshot';
import { DEFAULT_PAGE_SIZE, normaliseQuery, searchText } from './standings-controls';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string | number, className?: string) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = String(text);
  if (className) node.className = className;
  return node;
}

type Board = SeasonView['boards'][number];
type Standing = Board['rows'][number];

function historyFor(view: SeasonView, { profile, row, history }: Standing, eligible: boolean) {
  const details = element('div');
  if (profile.group_members) {
    details.append(element('p', 'Members · ' + profile.group_members.map(m => m.display_name).join(', ')));
  }
  if (eligible) details.append(element('p', `Eligible matches · ${row.eligible_match_count}`));
  const list = element('ul');
  for (const { match, own } of history) {
    const names = match.sides.map(side => side.participants.map(p =>
      view.profiles.get(p.profile_id)!.display_name).join(' + '));
    const time = match.played_at ? formatTimestamp(match.played_at) : 'Time unknown';
    let result = names.join(' vs ');
    if (view.symmetric) {
      const facts = readSymmetricFacts(match);
      const other = match.sides.find(side => side !== own)!;
      const rounds = facts.rounds_won_by_side;
      const opponent = view.profiles.get(other.participants[0].profile_id)!;
      const outcome = facts.winner_side_id === own.side_id ? 'Won' : 'Lost';
      result = `${outcome} ${rounds[own.side_id]}–${rounds[other.side_id]} vs ${opponent.display_name}`;
    }
    list.append(element('li', `${result} · ${time}`));
  }
  if (!history.length) details.append(element('p', 'No matches included.'));
  details.append(list);
  return details;
}

function renderBoard(view: SeasonView, { board, eligibility, rows }: Board, names: Map<string, number>) {
  const panel = element('section');
  const rules = element('details');
  rules.append(element('summary', 'Scoring and rules'),
    element('p', board.score_definition.description), element('p', view.data.methodology_description));
  if (eligibility) rules.append(element('p', eligibility.description));
  panel.append(element('h3', board.label), element('p', board.description), rules);
  if (!rows.length) {
    panel.append(element('p', 'No standings for this season.'));
    return panel;
  }

  const search = element('input');
  search.type = 'search';
  search.placeholder = 'Search competitors';
  search.setAttribute('aria-label', 'Search competitors in ' + board.label);
  const scroller = element('div', undefined, 'scroller');
  const table = element('table');
  table.setAttribute('aria-label', board.label);
  const headers = ['Place', 'Competitor', board.score_definition.label,
    ...view.data.result_metrics.map(m => m.label), 'Matches', 'Opponents'];
  const heading = table.createTHead().insertRow();
  for (const label of headers) heading.append(element('th', label));
  const body = table.createTBody();
  const pager = element('div', undefined, 'pager');
  const prev = element('button', 'Previous');
  const next = element('button', 'Next');
  const count = element('span');
  count.setAttribute('role', 'status');
  pager.append(prev, count, next);
  scroller.append(table);
  panel.append(search, scroller, pager);

  let page = 0;
  function showPage() {
    body.replaceChildren();
    const query = normaliseQuery(search.value);
    const filtered = query ? rows.filter(r => searchText(r.profile).includes(query)) : rows;
    const pages = Math.ceil(filtered.length / DEFAULT_PAGE_SIZE);
    prev.hidden = next.hidden = pages <= 1;
    prev.disabled = page === 0;
    next.disabled = page + 1 >= pages;
    count.textContent = !filtered.length ? 'No matching competitors.' :
      pages > 1 ? `Page ${page + 1} of ${pages}` : '';
    for (const standing of filtered.slice(page * DEFAULT_PAGE_SIZE, (page + 1) * DEFAULT_PAGE_SIZE)) {
      const { row, profile } = standing;
      const tr = body.insertRow();
      const cell = element('th');
      cell.scope = 'row';
      const name = element('button', profile.display_name);
      name.setAttribute('aria-expanded', 'false');
      cell.append(name);
      if (names.get(profile.display_name)! > 1) cell.append(element('div', profile.profile_id, 'meta'));
      tr.append(element('td', row.rank), cell, element('td', row.display_score));
      for (const metric of view.data.result_metrics) tr.append(element('td', row.result_counts[metric.id]));
      tr.append(element('td', row.included_match_ids.length), element('td', row.opponent_count));
      const detail = body.insertRow();
      detail.hidden = true;
      name.onclick = () => {
        if (!detail.cells.length) {
          const content = detail.insertCell();
          content.colSpan = headers.length;
          content.append(historyFor(view, standing, !!eligibility));
        }
        detail.hidden = !detail.hidden;
        name.setAttribute('aria-expanded', String(!detail.hidden));
      };
    }
  }
  search.oninput = () => { page = 0; showPage(); };
  prev.onclick = () => { page--; showPage(); };
  next.onclick = () => { page++; showPage(); };
  showPage();
  return panel;
}

export function renderSeason(view: SeasonView) {
  const { publication, season, generated_at } = view.data;
  const content = document.createDocumentFragment();
  const end = season.ends_at ? 'Ended ' + formatTimestamp(season.ends_at) : 'In progress';
  content.append(element('h2', publication.label), element('p', `${season.label} · ${end}`),
    element('p', 'Last updated · ' + formatTimestamp(generated_at), 'meta'),
    element('p', publication.description));
  const context = element('details');
  context.append(element('summary', publication.competition.label),
    element('p', publication.competition.description));
  for (const { category, value } of publication.scope) {
    context.append(element('p', [category.label, value.label, value.description].join(' · ')));
  }
  content.append(context);
  const names = new Map<string, number>();
  for (const p of view.profiles.values()) names.set(p.display_name, (names.get(p.display_name) ?? 0) + 1);
  for (const board of view.boards) content.append(renderBoard(view, board, names));
  return content;
}
