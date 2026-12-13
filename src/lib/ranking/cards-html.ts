// Markup of the leaderboard cards on an umbrella page as an HTML string. One
// renderer serves every umbrella page, so they share one design:
//   - LeaderboardCards.astro renders the build-time fixture previews with it,
//   - ./browser.ts renders the publications it loads from the ranking index
//     with it, card by card as each loads (after placeholders, unless the
//     page shows a single game mode).
// Styles live in src/styles/leaderboard-cards.css; LeaderboardCards.astro
// describes the design.
import { attr, html } from './html';
import type { SampleReason } from './samples';
import type { LeaderboardView, StandingView, UnitNoun } from './snapshot';

/** A responsive image already processed by astro:assets. */
export interface CardImage {
  src: string;
  srcset: string;
  sizes: string;
  width?: number;
  height?: number;
}

export interface CardContent {
  /** Unique on the page and free of spaces; names the card's heading. */
  id: string;
  label: string;
  href: string;
  portrait?: CardImage;
  /** The leaderboard, or a line shown in its place while it loads or after it failed. */
  view: LeaderboardView | { status: string };
  /** Reader-facing season name. Falls back to the snapshot's season label. */
  season?: string;
  /** Set when the standings are fictional sample data (./samples.ts). */
  sample?: SampleReason | false;
}

const SAMPLE_BADGE: Record<SampleReason, string> = {
  'no-eligible-player': 'Fictional sample: no player is eligible yet',
  unpublished: 'Fictional sample: not published yet',
};

/** Portrait options shared by every card. The art is drawn about 16rem wide (see LeaderboardCards.astro). */
export const CARD_IMAGE = {
  widths: [192, 288, 384, 512],
  sizes: '16rem',
  format: 'webp',
  quality: 85,
} as const;

const TOP_RANK = 3;
const topStandings = (standings: StandingView[]) => standings.filter((s) => s.row.rank <= TOP_RANK);
const ranked = (n: number, unit: UnitNoun) => `${n} ranked ${n === 1 ? unit.one : unit.other}`;

function boards(view: LeaderboardView) {
  const { boards, ambiguousNames } = view;
  return boards.map(({ board, standings, unit }) => {
    const top = topStandings(standings);
    return html`<section class="lb-card__board">${
      boards.length > 1 && html`<h3 class="lb-card__board-label">${board.label}</h3>`
    }${
      top.length === 0
        ? html`<p class="lb-card__empty">No ${unit.other} meet the eligibility requirements yet.</p>`
        : html`<ol class="lb-card__top">${top.map(
            ({ row, profile, tied }) => html`<li class="lb-card__row"><span class="lb-card__rank"><span class="sr-only">Rank </span>${row.rank}${
              tied && html`<span class="sr-only"> (tied)</span>`
            }</span><span class="lb-card__name"><span class="lb-card__display-name">${profile.display_name}</span>${
              ambiguousNames.has(profile.display_name) &&
              html`<span class="profile-id" title="Shown because another profile has the same name">${profile.profile_id}</span>`
            }</span></li>`,
          )}</ol>`
    }<p class="lb-card__count">${ranked(standings.length, unit)}</p></section>`;
  });
}

/** One `<article class="lb-card">`. */
export function renderCardHtml({ id, label, href, portrait, view, season, sample }: CardContent): string {
  const headingId = `leaderboard-${id}`;
  const loaded = 'snapshot' in view;
  return html`<article class="lb-card" aria-labelledby="${headingId}"><div class="lb-card__portrait">${
    portrait &&
    html`<img${attr('src', portrait.src)}${attr('srcset', portrait.srcset)}${attr('sizes', portrait.sizes)} alt=""${attr(
      'width',
      portrait.width,
    )}${attr('height', portrait.height)} loading="lazy" decoding="async">`
  }</div><div class="lb-card__body"><h2 id="${headingId}" class="lb-card__title"><a class="lb-card__link"${attr('href', href)}>${label}</a></h2>${
    loaded
      ? html`<p class="lb-card__season">${season ?? view.snapshot.season.label}</p>${
          sample && html`<p class="lb-card__sample">${SAMPLE_BADGE[sample]}</p>`
        }${boards(view)}`
      : html`<p class="lb-card__status">${view.status}</p>`
  }</div></article>`.value;
}

/** The inside of a `<div class="lb-cards not-content">`. */
export function renderCardsHtml(cards: CardContent[]): string {
  return cards.map(renderCardHtml).join('');
}
