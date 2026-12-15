// Game modes with pages of their own among the leaderboards loaded from the
// ranking index. Each mode gets an umbrella page and a leaderboard page, like
// the index-wide pages at RANKINGS_PATH, but they show only the publications
// whose current season follows the mode's evidence contract (a snapshot's
// LeaderboardFormat). The killer a publication's scope names stands in for
// the index label, and the mode supplies the page copy. A mode's pages read the
// live ranking index (MODE_RANKING_INDEX in ./publications.ts). On its
// unlisted preview pages, which only the dev server and browser-test builds
// carry (RANKING_SAMPLES in ./publications.ts), a mode with a fallback index
// fills in the killers the live index does not publish, and an empty season
// shows fictional sample standings (./samples.ts).
//
// Imported by the browser (./browser.ts), so it must stay free of build-time
// imports such as the fixture registry in ./publications.ts.
import type { LeaderboardFormat } from './snapshot';

export interface RankingMode {
  format: LeaderboardFormat;
  /** Published umbrella page, in English; modePages() gives the page set in a locale. */
  path: string;
  /** Umbrella page title. */
  title: string;
  /** What the umbrella page lists, for its empty state: "No <noun> have been published yet." */
  noun: string;
  /** Link from a leaderboard page back to the umbrella page. */
  backLabel: string;
  /** Reader-facing competition name on every leaderboard of the mode. */
  competition: string;
  /** Title of a leaderboard page, from the killer its scope names. */
  leaderboardTitle(killer: string): string;
  /** The board introduction of a leaderboard, from the killer its scope names. */
  boardIntroduction(killer: string): string;
  /**
   * The website's fictional index of the mode (./sample-index.ts). The mode's
   * preview pages show its publication for every killer the ranking index does
   * not publish, as a sample.
   */
  fallbackIndex?: string;
}

/** A mode's pages under one base path: the umbrella page and the leaderboard page. */
export interface ModePages {
  /** Umbrella page. */
  path: string;
  /** Leaderboard page; shows the publication in its ?publication= query. */
  leaderboardPath: string;
}

/**
 * The pages of a mode under base, by default its published one, prefixed by
 * the locale (none for English).
 */
export function modePages(mode: RankingMode, { base = mode.path, locale }: { base?: string; locale?: string } = {}): ModePages {
  const path = locale ? `/${locale}${base}` : base;
  return { path, leaderboardPath: `${path}leaderboard/` };
}

/** Symmetric 1v1: one publication per killer, each with a single duel board. */
export const SYMMETRIC_MODE: RankingMode = {
  format: 'symmetric',
  path: '/game-modes/1v1-symmetric/leaderboards/',
  title: '1v1 Symmetric Leaderboards',
  noun: '1v1 symmetric rankings',
  backLabel: '← All symmetric 1v1 leaderboards',
  competition: 'DbD Arena 1v1 Symmetric',
  leaderboardTitle: (killer) => `${killer} 1v1 Leaderboard`,
  boardIntroduction: (killer) => `This season’s top players in 1v1 matches with ${killer}.`,
  fallbackIndex: '/ranking-samples/1v1-symmetric/index.json',
};

export const RANKING_MODES: Partial<Record<LeaderboardFormat, RankingMode>> = {
  symmetric: SYMMETRIC_MODE,
};

/** The mode a page names in its data-mode attribute, if any. */
export function modeFor(format: string | undefined): RankingMode | undefined {
  if (!format) return undefined;
  const mode = RANKING_MODES[format as LeaderboardFormat];
  if (!mode) throw new Error(`Unknown ranking mode "${format}".`);
  return mode;
}
