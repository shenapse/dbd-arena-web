// Markup of a leaderboard (a LeaderboardView from ./snapshot.ts) as an HTML
// string. One renderer serves both places a leaderboard appears, so they share
// one design:
//   - RankingLeaderboard.astro renders the build-time fixture previews with it,
//   - ./browser.ts renders the seasons it loads from the ranking index with it.
// Styles live in src/styles/ranking-leaderboard.css and the search and paging
// in ./standings-dom.ts.
//
// Every value from a snapshot is escaped: the browser inserts this markup with
// innerHTML, and publisher data is never trusted as HTML.
//
// Each standing is a <details> element: the summary is the standings row and
// the body lists the row's included matches from that row's perspective,
// most recent first (dates come from played_at; unknown dates sort last).
//
// The columns follow the snapshot's evidence contract (view.format):
//   - symmetric 1v1: Score · Matches · Wins · Win rate · Opponents, and each
//     duel's result with its round score;
//   - 1v4 quartet and PUG: Score · Matches · Wins · Win rate · average
//     generators completed · average hook stages, and each match's win, loss
//     or draw with its generators completed and hook stages. The killer board
//     and the survivor board are each other's opponents, so opponent links
//     cross between them.
//   - PUG only: survivors are ranked individually but queue solo or in
//     parties, so a killer's opponents and a survivor's teammates are listed
//     by queue, each party boxed and labelled by its size. A survivor's own
//     party is highlighted and listed first, without the survivor.
//   - Overall PUG: one survivor board across every killer character, so each
//     match also names the killer character played, between its date and the
//     killer player. Killer players have no row and are not linked.
// Every row is rendered; in the browser ./standings-dom.ts adds a player
// search and, on boards longer than one page, shows one page at a time and
// keeps the page in the URL (?page=N). Without JavaScript the full list is
// shown. Opponent links and URL fragments switch to the target row's page and
// open it.
//
// The "Competition" and "Season" values are page copy. The snapshot's labels
// are written for whoever maintains the ranking, not for readers, so they are
// only a fallback for pages that do not supply their own text.
import {
  GENERATORS_1V4,
  formatAverage,
  formatDate,
  formatTimestamp,
  formatWinRate,
  type LeaderboardView,
  type MatchResult,
  type QueueUnit,
} from './snapshot';
import { DEFAULT_PAGE_SIZE, pageParamName, searchText } from './standings-controls';

export interface LeaderboardOptions {
  /** One sentence for every board, or one per board in board order. */
  boardIntroduction: string | string[];
  /** Reader-facing competition name. Falls back to the snapshot's competition label. */
  competition?: string;
  /** Reader-facing season name. Falls back to the snapshot's season label. */
  season?: string;
  /** Rows per page. Boards with no more rows than this get no pager. */
  pageSize?: number;
}

// ---- Escaping template ----

/** Markup that is already safe; everything else interpolated into html`` is escaped. */
class Html {
  constructor(readonly value: string) {}
  toString() {
    return this.value;
  }
}

type Part = Html | string | number | boolean | null | undefined | Part[];

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

function part(value: Part): string {
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(part).join('');
  if (value === null || value === undefined || value === false || value === true) return '';
  return escapeHtml(String(value));
}

function html(strings: TemplateStringsArray, ...values: Part[]): Html {
  return new Html(strings.reduce((out, s, i) => out + part(values[i - 1]) + s));
}

/** An attribute, left out when its value is undefined. */
function attr(name: string, value: string | number | undefined): Html {
  return new Html(value === undefined ? '' : ` ${name}="${escapeHtml(String(value))}"`);
}

// ---- Queue units (opponents and teammates of a match) ----
//
// A party that queued together is one box labelled by its size ("Duo",
// "Trio", "Full party"); a solo player, or the single unit of a symmetric or
// quartet side, is a bare name. A survivor's own party is highlighted and,
// since the row's own player is left out of it, its label counts them too.
// Names link to their row on the page when they have one.

const PARTY_LABEL: Record<number, string> = { 2: 'Duo', 3: 'Trio', 4: 'Full party' };
const partyLabel = (size: number) => PARTY_LABEL[size] ?? `Party of ${size}`;

function queueList(units: QueueUnit[], rowName: string, ambiguousNames: Set<string>): Html {
  const partyTitle = (u: QueueUnit) =>
    u.own ? `Queued in a party of ${u.partySize} with ${rowName}` : `Queued together as a party of ${u.partySize}`;
  return html`<span class="queue">${units.map((u, i) => {
    const classes = ['queue-unit', u.partySize !== null && 'queue-party', u.own && 'queue-party--own'].filter(Boolean).join(' ');
    return html`${i > 0 && html`<span class="sr-only">; </span>`}<span class="${classes}"${attr(
      'title',
      u.partySize !== null ? partyTitle(u) : undefined,
    )}>${u.partySize !== null && html`<span class="queue-party__tag">${partyLabel(u.partySize)}${
      u.own && html`<span class="sr-only"> with ${rowName}</span>`
    }<span class="sr-only">: </span></span>`}${u.members.map(
      ({ profile, anchor }, j) => html`<span class="queue-member">${j > 0 && html`<span class="sr-only">, </span>`}${
        anchor ? html`<a href="#${anchor}">${profile.display_name}</a>` : profile.display_name
      }${ambiguousNames.has(profile.display_name) && html`<span class="profile-id">${profile.profile_id}</span>`}</span>`,
    )}</span>`;
  })}</span>`;
}

// ---- Leaderboard ----

/** The inside of a `<div class="ranking">`: the scope panel, then one section per board. */
export function renderLeaderboardHtml(view: LeaderboardView, options: LeaderboardOptions): string {
  const { boardIntroduction, pageSize = DEFAULT_PAGE_SIZE } = options;
  const { snapshot, format, boards, ambiguousNames } = view;
  // Quartet and PUG share the 1v4 columns: generators and hook stages.
  const oneVFour = format !== 'symmetric';
  const { publication, season } = snapshot;

  // When the page supplies its own wording, the snapshot's description no
  // longer describes what is shown, so it is not offered as a tooltip either.
  const competition = options.competition !== undefined
    ? { label: options.competition, description: undefined }
    : publication.competition;
  const seasonLabel = options.season ?? season.label;

  const introductionFor = (boardIndex: number) =>
    typeof boardIntroduction === 'string' ? boardIntroduction : (boardIntroduction[boardIndex] ?? '');

  const showProfileId = (name: string) => ambiguousNames.has(name);
  const rounds = (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'}`;
  const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const RESULT_TEXT: Record<MatchResult, string> = oneVFour
    ? { won: 'Win', lost: 'Loss', draw: 'Draw' }
    : { won: 'Won', lost: 'Lost', draw: 'Draw' };
  const RESULT_MARK: Record<MatchResult, string> = { won: '▲', lost: '▽', draw: '◇' };

  const scope = html`
  <div class="ranking__info">
    <h2 class="ranking__info-title">Leaderboard scope</h2>
    <dl class="meta-grid ranking__meta">
      <dt>Competition</dt>
      <dd${attr('title', competition.description)}>${competition.label}</dd>
      ${publication.scope.map(({ category, value }) => html`
      <dt${attr('title', category.description)}>${category.label}</dt>
      <dd${attr('title', value.description)}>${value.label}</dd>`)}
      <dt>Season</dt>
      <dd>${seasonLabel}</dd>
      <dt>Snapshot generated</dt>
      <dd><time datetime="${snapshot.generated_at}">${formatTimestamp(snapshot.generated_at)}</time></dd>
    </dl>
  </div>`;

  const sections = boards.map(({ board, headingId, unit, opponentUnit, hasTeammates, showsQueues, showsKillerCharacter, eligibility, standings }, boardIndex) => {
    // Rank · Name · Score · Matches · Wins · Win rate · then Opponents
    // (symmetric) or Avg gens · Avg hook stages (1v4) · disclosure marker.
    // Every count column gets the same width and values are centred under
    // their headers, so the stats sit on an even rhythm. Below 44rem the
    // compact layout in the styles takes over: Matches and Wins merge into one
    // column, and on the 1v4 boards so do the two averages.
    // The 1v4 boards have one more stat, so their headers wrap onto two lines
    // ("Ranking / score", "Avg hook / stages") and the columns are narrower.
    const countColumns = oneVFour ? Array(5).fill('4.75rem') : Array(4).fill('5.5rem');
    const columns = ['3.25rem', 'minmax(0, 1fr)', oneVFour ? '5.5rem' : '7.5rem', ...countColumns, '1rem'].join(' ');
    const narrowColumns = [
      '1.75rem', 'minmax(0, 1fr)', '2.75rem', '3.75rem', '2.5rem', oneVFour ? '4.25rem' : '2.25rem', '0.6rem',
    ].join(' ');
    const unitLabel = capitalise(unit.one);

    const requirement = eligibility && html`
    <div class="ranking__info">
      <h3 class="ranking__info-title">Requirement to be ranked</h3>
      <dl class="meta-grid ranking__meta">
        <dt${attr('title', eligibility.rating.description)}>Entry rating</dt>
        <dd>At least ${eligibility.minimum_rating_value}</dd>
        <dt>Matches against ranked ${opponentUnit.other}</dt>
        <dd>At least ${eligibility.minimum_eligible_match_count}</dd>
      </dl>
    </div>`;

    const head = html`
      <div class="standings__head" aria-hidden="true">
        <span><span class="head--wide">Rank</span><span class="head--narrow">#</span></span>
        <span>${unitLabel}</span>
        <span class="num">${board.score_definition.label}</span>
        <span class="num stat--split">Matches</span>
        <span class="num stat--split" title="Wins by this ${unit.one} in matches that count">Wins</span>
        <span class="num stat--merged" title="Matches that count / wins by this ${unit.one} in those matches">Matches/<wbr />Wins</span>
        <span class="num" title="Percentage of matches that count won by this ${unit.one}${oneVFour ? '; draws are not wins' : ''}">Win rate</span>
        ${oneVFour ? html`
        <span class="num stat--split" title="Average generators completed per match, using matches that count">Avg gens</span>
        <span class="num stat--split" title="Average hook stages per match, using matches that count">Avg hook stages</span>
        <span class="num stat--merged" title="Average generators completed / hook stages per match, using matches that count">Gens/<wbr />Stages</span>` : html`
        <span class="num">Oppo&shy;nents</span>`}
        <span></span>
      </div>`;

    const rows = standings.map(({ row, profile, anchor, tied, wins, winRate, averages, matches }, rowIndex) => {
      const profileId = showProfileId(profile.display_name);
      const gens = formatAverage(averages?.generatorsCompleted);
      const stages = formatAverage(averages?.hookStages);
      const summary = html`
          <summary class="standing__summary">
            <span class="standing__rank"><span class="sr-only">Rank </span>${row.rank}${tied && html`<span class="sr-only"> (tied)</span>`}</span>
            <span class="standing__name">
              <span class="standing__display-name">${profile.display_name}</span>
              ${profileId && html`<span class="profile-id" title="Shown because another ${unit.one} has the same name">${profile.profile_id}</span>`}
            </span>
            <span class="num standing__score"><span class="cell-label">${board.score_definition.label}</span>${row.display_score}</span>
            <span class="num stat--split"><span class="cell-label">Matches</span>${matches.length}</span>
            <span class="num stat--split"><span class="cell-label">Wins</span>${wins}</span>
            <span class="num stat--merged">
              <span class="cell-label">${matches.length} matches, ${wins} wins</span>
              <span aria-hidden="true">${matches.length}<span class="stat__unit">M</span>/${wins}<span class="stat__unit">W</span></span>
            </span>
            <span class="num"><span class="cell-label">Win rate</span>${formatWinRate(winRate)}</span>
            ${oneVFour ? html`
            <span class="num stat--split"><span class="cell-label">Average generators completed</span>${gens}</span>
            <span class="num stat--split"><span class="cell-label">Average hook stages</span>${stages}</span>
            <span class="num stat--merged">
              <span class="cell-label">Average ${gens} generators completed, ${stages} hook stages</span>
              <span aria-hidden="true">${gens}<span class="stat__unit">G</span>/${stages}<span class="stat__unit">S</span></span>
            </span>` : html`
            <span class="num"><span class="cell-label">Opponents</span>${row.opponent_count}</span>`}
            <span class="standing__marker" aria-hidden="true"></span>
          </summary>`;

      const members = profile.group_members && profile.group_members.length > 0 && html`
            <p class="standing__members">
              <span class="standing__members-label">Members</span>
              ${profile.group_members.map((m) => m.display_name).join(', ')}
            </p>`;

      const legend = showsQueues && html`
            <p class="standing__legend">
              <span class="legend-item">
                <span class="legend-swatch queue-party" aria-hidden="true"></span>
                Queued together as a party
              </span>
              ${hasTeammates && html`<span class="legend-item">
                <span class="legend-swatch queue-party queue-party--own" aria-hidden="true"></span>
                Queued with ${profile.display_name}
              </span>`}
              <span class="legend-item">Unboxed names queued solo</span>
            </p>`;

      const matchRows = matches.map((m) => html`
                  <tr>
                    <td class="match-date">${m.playedAt
                      ? html`<time datetime="${m.playedAt}" title="${formatTimestamp(m.playedAt)}">${formatDate(m.playedAt)}</time>`
                      : html`<span class="match-date--unknown">Unknown</span>`}</td>
                    ${showsKillerCharacter && html`<td class="match-character">${m.facts.format === '1v4' && m.facts.killerCharacter
                      ? html`<span${attr('title', m.facts.killerCharacter.description)}>${m.facts.killerCharacter.label}</span>`
                      : html`<span class="match-date--unknown">Unknown</span>`}</td>`}
                    <td class="match-opponent">
                      ${queueList(m.opponents, profile.display_name, ambiguousNames)}
                      ${m.encounterTotal > 1 && html`<span class="encounter" title="Repeat encounters share a contribution limit">${
                        m.encounterIndex === null
                          ? `${m.encounterTotal} meetings`
                          : `meeting ${m.encounterIndex} of ${m.encounterTotal}`}</span>`}
                    </td>
                    ${hasTeammates && html`<td class="match-teammates">${queueList(m.teammates, profile.display_name, ambiguousNames)}</td>`}
                    <td>
                      <span class="result result--${m.result}"><span aria-hidden="true">${RESULT_MARK[m.result]}</span>
                      ${RESULT_TEXT[m.result]}</span>
                      ${m.facts.format === 'symmetric' && html`<span class="rounds"><span class="sr-only">, ${rounds(m.facts.ownRounds)} to ${m.facts.opponentRounds}</span><span aria-hidden="true">${m.facts.ownRounds}–${m.facts.opponentRounds}</span></span>`}
                    </td>
                    ${m.facts.format === '1v4' && html`
                    <td class="num">${m.facts.generatorsCompleted}<span class="of-total"><span class="sr-only"> of </span><span aria-hidden="true">/</span>${GENERATORS_1V4}</span></td>
                    <td class="num">${m.facts.hookStages}</td>`}
                  </tr>`);

      return html`
      <li id="${anchor}" class="standings__item" data-search-text="${searchText(profile)}"${attr('data-overflow', rowIndex >= pageSize ? '' : undefined)}>
        <details class="standing">${summary}
          <div class="standing__detail">
            <p class="standing__detail-title">
              Matches that count for ${profile.display_name}
              ${profileId && html`<span class="profile-id">${profile.profile_id}</span>`}
            </p>${members}${legend}
            <div class="standing__table-wrap">
              <table class="standing__matches">
                <caption class="sr-only">
                  Matches that count toward the ranking for ${profile.display_name}${profileId && ` (${profile.profile_id})`}, from their perspective
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    ${showsKillerCharacter && html`<th scope="col" title="Killer character the opponent played">Killer</th>`}
                    <th scope="col">${showsQueues && !hasTeammates ? 'Opponents' : 'Opponent'}</th>
                    ${hasTeammates && html`<th scope="col">Teammates</th>`}
                    <th scope="col">Result</th>
                    ${oneVFour && html`
                    <th scope="col" class="num" title="Generators the survivors completed, of ${GENERATORS_1V4}">Gens completed</th>
                    <th scope="col" class="num" title="Hook stages the killer performed">Hook stages</th>`}
                  </tr>
                </thead>
                <tbody>${matchRows}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </li>`;
    });

    const body = standings.length === 0 ? html`
    <p>No ${unit.other} meet the eligibility requirements in this snapshot.</p>` : html`
    <div class="board-standings not-content" data-page-size="${pageSize}" data-page-param="${pageParamName(boardIndex, boards.length)}" data-noun-one="${unit.one}" data-noun-other="${unit.other}">
      <div class="standings-tools" data-tools hidden>
        <label class="standings-search">
          <span class="sr-only">Find a ${unit.one} on ${board.label}</span>
          <input type="search" placeholder="Find ${unit.one}" autocomplete="off" spellcheck="false" data-search />
        </label>
        <p class="standings-status" data-status aria-live="polite"></p>
      </div>
      <div class="${oneVFour ? 'standings standings--1v4' : 'standings'}" data-standings style="--standings-columns: ${columns}; --standings-columns-narrow: ${narrowColumns}">${head}
        <ul class="standings__list" tabindex="-1">${rows}
        </ul>
      </div>
      <nav class="pager" data-pager aria-label="${board.label} pages" hidden>
        <button type="button" class="pager__step" data-step="-1" aria-label="Previous page"><span aria-hidden="true">‹</span> Prev</button>
        <ol class="pager__pages" data-pages></ol>
        <span class="pager__compact" data-compact></span>
        <button type="button" class="pager__step" data-step="1" aria-label="Next page">Next <span aria-hidden="true">›</span></button>
      </nav>
    </div>`;

    return html`
  <section class="ranking__board" aria-labelledby="${headingId}">
    <h2 id="${headingId}">${board.label}</h2>
    <p>${introductionFor(boardIndex)}</p>${requirement}${body}
  </section>`;
  });

  return html`${scope}${sections}`.value;
}
