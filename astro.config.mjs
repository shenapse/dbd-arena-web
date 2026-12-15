// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { DISCORD_INVITE, DISCORD_CLOSED_MESSAGE } from './src/constants.ts';

// Provisional service name — carried over from the earlier site skeleton as a
// placeholder. Final branding is a website-design decision (UX §7.1).
const SERVICE_NAME = 'DBD Arena';

// The killers the live ranking index publishes 1v1 symmetric leaderboards for,
// each listed in the sidebar under Leaderboards → 1v1 Leaderboards. Kept by
// hand: add or drop a killer when the publisher does. The sidebar is built
// ahead of time, so it cannot follow the index as the umbrella page does, and
// a stale entry only leads to the page's "Publication unavailable" notice.
// Publication IDs are the publisher's (dbd-1v1-symmetric-<id>).
const SYMMETRIC_LEADERBOARDS = '/game-modes/1v1-symmetric/leaderboards/';
const SYMMETRIC_LEADERBOARD_KILLERS = [
  { id: 'blight', label: 'Blight', translations: { ja: 'ブライト', ko: '블라이트' } },
  { id: 'cannibal', label: 'Cannibal', translations: { ja: 'カニバル', ko: '카니발' } },
  { id: 'clown', label: 'Clown', translations: { ja: 'クラウン', ko: '클라운' } },
  { id: 'demogorgon', label: 'Demogorgon', translations: { ja: 'デモゴルゴン', ko: '데모고르곤' } },
  { id: 'doctor', label: 'Doctor', translations: { ja: 'ドクター', ko: '닥터' } },
  { id: 'nightmare', label: 'Nightmare', translations: { ja: 'ナイトメア', ko: '나이트메어' } },
  { id: 'oni', label: 'Oni', translations: { ja: '鬼', ko: '오니' } },
  { id: 'pig', label: 'Pig', translations: { ja: 'ピッグ', ko: '피그' } },
  { id: 'trapper', label: 'Trapper', translations: { ja: 'トラッパー', ko: '트래퍼' } },
  { id: 'wesker', label: 'Wesker', translations: { ja: 'ウェスカー', ko: '웨스커' } },
  { id: 'wraith', label: 'Wraith', translations: { ja: 'レイス', ko: '레이스' } },
];

export default defineConfig({
  // Browser-test builds (npm run test:e2e) add fixture pages, so they go to
  // their own directory and never end up in a deployable dist/.
  outDir: process.env.LEADERBOARD_TEST_FIXTURES === '1' ? './dist-test' : './dist',
  // Preserve old URLs after a page is renamed so external links/bookmarks
  // don't 404. `match-interruptions` → `match-problems-and-remakes`.
  redirects: {
    '/handbook/policies/match-interruptions/': '/handbook/trouble-handling/match-problems-and-remakes/',
    '/ja/handbook/policies/match-interruptions/': '/ja/handbook/trouble-handling/match-problems-and-remakes/',
    '/handbook/policies/match-problems-and-remakes/': '/handbook/trouble-handling/match-problems-and-remakes/',
    '/ja/handbook/policies/match-problems-and-remakes/': '/ja/handbook/trouble-handling/match-problems-and-remakes/',
    // Matchmaking-journey guides moved under /handbook/matchmaking-journey/.
    // The journey overview keeps its URL; these four sub-pages were nested.
    '/handbook/player-profile/': '/handbook/matchmaking-journey/player-profile/',
    '/ja/handbook/player-profile/': '/ja/handbook/matchmaking-journey/player-profile/',
    '/handbook/groups/': '/handbook/matchmaking-journey/groups/',
    '/ja/handbook/groups/': '/ja/handbook/matchmaking-journey/groups/',
    '/handbook/matchmaking-and-readiness/': '/handbook/matchmaking-journey/matchmaking-and-readiness/',
    '/ja/handbook/matchmaking-and-readiness/': '/ja/handbook/matchmaking-journey/matchmaking-and-readiness/',
    '/handbook/results/': '/handbook/matchmaking-journey/results/',
    '/ja/handbook/results/': '/ja/handbook/matchmaking-journey/results/',
    // `regulations` → `game-modes`: the user-facing term (and its URL segment)
    // was renamed from backend "regulation" jargon to "game mode". Astro's static
    // redirects need a concrete destination route, so the old subtree is mapped
    // explicitly page-by-page (en + ja) rather than with a rest-param pattern.
    '/regulations/': '/game-modes/',
    '/regulations/1v1-asymmetric/': '/game-modes/1v1-asymmetric/',
    '/regulations/1v1-symmetric/': '/game-modes/1v1-symmetric/',
    '/regulations/1v1-symmetric/balancing/': '/game-modes/1v1-symmetric/balancing/',
    '/regulations/1v1-symmetric/balancing/demogorgon/': '/game-modes/1v1-symmetric/balancing/demogorgon/',
    '/regulations/1v1-symmetric/balancing/doctor/': '/game-modes/1v1-symmetric/balancing/doctor/',
    '/regulations/1v1-symmetric/balancing/hillbilly/': '/game-modes/1v1-symmetric/balancing/hillbilly/',
    '/regulations/1v1-symmetric/balancing/nightmare/': '/game-modes/1v1-symmetric/balancing/nightmare/',
    '/regulations/1v1-symmetric/balancing/pig/': '/game-modes/1v1-symmetric/balancing/pig/',
    '/regulations/1v1-symmetric/balancing/template/': '/game-modes/1v1-symmetric/balancing/template/',
    '/regulations/1v1-symmetric/balancing/trapper/': '/game-modes/1v1-symmetric/balancing/trapper/',
    '/regulations/1v1-symmetric/balancing/wesker/': '/game-modes/1v1-symmetric/balancing/wesker/',
    '/regulations/1v1-symmetric/balancing/wraith/': '/game-modes/1v1-symmetric/balancing/wraith/',
    '/regulations/1v1-symmetric/rules/general/': '/game-modes/reference/1v1-general-rule/',
    '/regulations/1v4-quartet/': '/game-modes/1v4-quartet/',
    '/regulations/1v4-quartet/balancing/': '/game-modes/1v4-quartet/balancing/',
    '/regulations/1v4-quartet/balancing/animatronic/': '/game-modes/1v4-quartet/balancing/animatronic/',
    '/regulations/1v4-quartet/balancing/billy/': '/game-modes/1v4-quartet/balancing/billy/',
    '/regulations/1v4-quartet/balancing/blight/': '/game-modes/1v4-quartet/balancing/blight/',
    '/regulations/1v4-quartet/balancing/cenobite/': '/game-modes/1v4-quartet/balancing/cenobite/',
    '/regulations/1v4-quartet/balancing/clown/': '/game-modes/1v4-quartet/balancing/clown/',
    '/regulations/1v4-quartet/balancing/demogorgon/': '/game-modes/1v4-quartet/balancing/demogorgon/',
    '/regulations/1v4-quartet/balancing/doctor/': '/game-modes/1v4-quartet/balancing/doctor/',
    '/regulations/1v4-quartet/balancing/dracula/': '/game-modes/1v4-quartet/balancing/dracula/',
    '/regulations/1v4-quartet/balancing/ghoul/': '/game-modes/1v4-quartet/balancing/ghoul/',
    '/regulations/1v4-quartet/balancing/lich/': '/game-modes/1v4-quartet/balancing/lich/',
    '/regulations/1v4-quartet/balancing/nightmare/': '/game-modes/1v4-quartet/balancing/nightmare/',
    '/regulations/1v4-quartet/balancing/nurse/': '/game-modes/1v4-quartet/balancing/nurse/',
    '/regulations/1v4-quartet/balancing/oni/': '/game-modes/1v4-quartet/balancing/oni/',
    '/regulations/1v4-quartet/balancing/pig/': '/game-modes/1v4-quartet/balancing/pig/',
    '/regulations/1v4-quartet/balancing/skelton/': '/game-modes/1v4-quartet/balancing/skelton/',
    '/regulations/1v4-quartet/balancing/slasher/': '/game-modes/1v4-quartet/balancing/slasher/',
    '/regulations/1v4-quartet/balancing/spirit/': '/game-modes/1v4-quartet/balancing/spirit/',
    '/regulations/1v4-quartet/balancing/unknown/': '/game-modes/1v4-quartet/balancing/unknown/',
    '/regulations/1v4-quartet/balancing/wesker/': '/game-modes/1v4-quartet/balancing/wesker/',
    '/regulations/1v4-quartet/balancing/wraith/': '/game-modes/1v4-quartet/balancing/wraith/',
    '/regulations/1v4-quartet/rules/general/': '/game-modes/reference/1v4-general-rule/',
    '/ja/regulations/': '/ja/game-modes/',
    '/ja/regulations/1v1-symmetric/': '/ja/game-modes/1v1-symmetric/',
    '/ja/regulations/1v1-symmetric/rules/general/': '/ja/game-modes/reference/1v1-general-rule/',
    '/ja/regulations/1v4-quartet/': '/ja/game-modes/1v4-quartet/',
    '/ja/regulations/1v4-quartet/rules/general/': '/ja/game-modes/reference/1v4-general-rule/',
    // `1v4-quartet/rules/general` → `reference/1v4-general-rule`: this rule
    // is shared across all 1v4 formats (Quartet, Duo+Duo, ...), not just
    // Quartet, so it moved into the game-wide reference section.
    '/game-modes/1v4-quartet/rules/general/': '/game-modes/reference/1v4-general-rule/',
    '/ja/game-modes/1v4-quartet/rules/general/': '/ja/game-modes/reference/1v4-general-rule/',
    // `1v1-symmetric/rules/general` → `reference/1v1-general-rule`: the rule
    // is shared by the 1v1 formats (Symmetric, Asymmetric), not just Symmetric.
    '/game-modes/1v1-symmetric/rules/general/': '/game-modes/reference/1v1-general-rule/',
    '/ja/game-modes/1v1-symmetric/rules/general/': '/ja/game-modes/reference/1v1-general-rule/',
  },
  // The publisher allows live browser reads from the production origin only,
  // so the dev server proxies /ranking/. The symmetric 1v1 pages read the live
  // index through it; the index-wide pages opt in with
  // PUBLIC_RANKING_INDEX_URL=/ranking/index.json.
  vite: {
    optimizeDeps: { include: ['ajv/dist/2020.js'] },
    server: {
      proxy: {
        '/ranking/': { target: 'https://dbd-data.shena.dev', changeOrigin: true },
      },
    },
  },
  integrations: [
    starlight({
      customCss: ['./src/styles/custom.css'],
      // Header brand link rendered as a two-tone crimson wordmark (matches the
      // home-page hero). See src/components/SiteTitle.astro.
      // Header override surfaces a mobile-only language switcher in the top bar
      // (Starlight otherwise hides it below 50rem). See src/components/Header.astro.
      components: {
        SiteTitle: './src/components/SiteTitle.astro',
        Header: './src/components/Header.astro',
        // Killer banner atop per-killer balancing pages. See
        // src/components/MarkdownContent.astro.
        MarkdownContent: './src/components/MarkdownContent.astro',
      },
      title: SERVICE_NAME,
      // Brand favicon — bold crimson "A" mark on a dark circle (public/favicon.svg).
      // SVG for modern browsers; PNG sizes added via `head` below as fallback.
      favicon: '/favicon.svg',
      head: [
        // PNG favicon fallback + apple-touch icon for browsers/OSes that don't
        // pick up the SVG. Files live in public/.
        {
          tag: 'link',
          attrs: { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
        },
        {
          tag: 'link',
          attrs: { rel: 'apple-touch-icon', sizes: '180x180', href: '/favicon-180.png' },
        },
        // Webfonts: Inter is the site-wide body/heading face (set via --sl-font
        // in custom.css); Barlow Condensed powers the header "DBDA" wordmark
        // (SiteTitle.astro), matching the approved condensed logo lockup. Both
        // families are requested in one swap-loaded stylesheet.
        { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' } },
        {
          tag: 'link',
          attrs: { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: true },
        },
        {
          tag: 'link',
          attrs: {
            rel: 'stylesheet',
            href: 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@800&family=Inter:wght@400;500;600;700&display=swap',
          },
        },
        // Site-wide Discord-invite intercept (UX §9 handoff — Discord isn't
        // public yet). Matches every anchor whose href is DISCORD_INVITE
        // (header social icon, sidebar link, and the Start Playing CTA all
        // point at this same constant) and shows an alert instead of
        // navigating. Plain window.alert by design: no toast/modal library
        // in this repo. See src/constants.ts for the stub Twitter/X contact.
        {
          tag: 'script',
          content: `(function () {
  var discordHref = ${JSON.stringify(DISCORD_INVITE)};
  var message = ${JSON.stringify(DISCORD_CLOSED_MESSAGE)};
  document.addEventListener('click', function (event) {
    var anchor = event.target && event.target.closest ? event.target.closest('a') : null;
    if (!anchor || anchor.getAttribute('href') !== discordHref) return;
    event.preventDefault();
    window.alert(message);
  });
})();`,
        },
      ],
      description:
        'Community-run, unofficial competitive Dead by Daylight matchmaking. ' +
        'Find opponents for custom matches under published game modes.',
      // English is the authoritative default and keeps clean URLs via the root
      // locale (/handbook/... not /en/handbook/...). Japanese is served under
      // /ja/...; pages without a ja translation fall back to the English content
      // with Starlight's built-in untranslated-content notice (UX §6). Sidebar
      // and custom-component labels are localized below / via src/content/i18n.
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        ja: { label: '日本語', lang: 'ja' },
        ko: { label: '한국어', lang: 'ko' },
      },
      // Outbound Discord handoff (UX §9). Header social icon.
      social: [{ icon: 'discord', label: 'Join Discord', href: DISCORD_INVITE }],
      // Hierarchical sidebar mirroring docs/UX-dbd-website-structure.md §2–3.
      // Hand-authored: the old data-driven self-assembling sidebar is dropped
      // (drafts/README.md). The Game Modes branch is expanded all the way down
      // so a specific killer's balancing is reachable in one step.
      sidebar: [
        { label: 'Home', translations: { ja: 'ホーム' }, link: '/' },
        { label: 'What Is DBD Arena', translations: { ja: 'DBD Arena とは' }, slug: 'what-is-arena' },
        { label: 'Start Playing', translations: { ja: 'はじめる' }, slug: 'start' },
        {
          label: 'Game Modes',
          translations: { ja: 'ゲームモード', ko: '게임 모드' },
          items: [
            { label: 'Overview', translations: { ja: 'ゲームモード一覧', ko: '개요' }, slug: 'game-modes' },
            {
              label: 'Active',
              translations: { ja: '稼働中' },
              items: [
                {
                  label: 'DBD 1v1 Symmetric Ranked',
                  items: [
                    { label: 'Overview', translations: { ja: 'ゲームモード概要' }, slug: 'game-modes/1v1-symmetric' },
                    {
                      label: 'Balancing',
                      translations: { ja: 'バランス調整' },
                      items: [
                        { label: 'Overview', translations: { ja: 'バランス調整一覧' }, slug: 'game-modes/1v1-symmetric/balancing' },
                        { label: 'Blight', translations: { ja: 'ブライト', ko: '블라이트' }, slug: 'game-modes/1v1-symmetric/balancing/blight' },
                        { label: 'Cannibal', translations: { ja: 'カニバル', ko: '카니발' }, slug: 'game-modes/1v1-symmetric/balancing/cannibal' },
                        { label: 'Clown', translations: { ja: 'クラウン', ko: '클라운' }, slug: 'game-modes/1v1-symmetric/balancing/clown' },
                        { label: 'Demogorgon', translations: { ja: 'デモゴルゴン', ko: '데모고르곤' }, slug: 'game-modes/1v1-symmetric/balancing/demogorgon' },
                        { label: 'Doctor', translations: { ja: 'ドクター', ko: '닥터' }, slug: 'game-modes/1v1-symmetric/balancing/doctor' },
                        { label: 'Hillbilly', translations: { ja: 'ヒルビリー', ko: '힐빌리' }, slug: 'game-modes/1v1-symmetric/balancing/hillbilly' },
                        { label: 'Nightmare', translations: { ja: 'ナイトメア', ko: '나이트메어' }, slug: 'game-modes/1v1-symmetric/balancing/nightmare' },
                        { label: 'Pig', translations: { ja: 'ピッグ', ko: '피그' }, slug: 'game-modes/1v1-symmetric/balancing/pig' },
                        { label: 'Trapper', translations: { ja: 'トラッパー', ko: '트래퍼' }, slug: 'game-modes/1v1-symmetric/balancing/trapper' },
                        { label: 'Wesker', translations: { ja: 'ウェスカー', ko: '웨스커' }, slug: 'game-modes/1v1-symmetric/balancing/wesker' },
                        { label: 'Wraith', translations: { ja: 'レイス', ko: '레이스' }, slug: 'game-modes/1v1-symmetric/balancing/wraith' },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              label: 'Upcoming',
              translations: { ja: '実装予定' },
              items: [
                {
                  label: 'DBD 1v4 Quartet Ranked',
                  items: [
                    { label: 'Overview', translations: { ja: 'ゲームモード概要', ko: '개요' }, slug: 'game-modes/1v4-quartet' },
                    {
                      label: 'Balancing',
                      translations: { ja: 'バランス調整', ko: '밸런스 조정' },
                      items: [
                        { label: 'Overview', translations: { ja: 'バランス調整一覧', ko: '개요' }, slug: 'game-modes/1v4-quartet/balancing' },
                        { label: 'Artist', translations: { ja: 'アーティスト', ko: '아티스트' }, slug: 'game-modes/1v4-quartet/balancing/artist' },
                        { label: 'Blight', translations: { ja: 'ブライト', ko: '블라이트' }, slug: 'game-modes/1v4-quartet/balancing/blight' },
                        { label: 'Cannibal', translations: { ja: 'カニバル', ko: '카니발' }, slug: 'game-modes/1v4-quartet/balancing/cannibal' },
                        { label: 'Cenobite', translations: { ja: 'セノバイト', ko: '세노바이트' }, slug: 'game-modes/1v4-quartet/balancing/cenobite' },
                        { label: 'Clown', translations: { ja: 'クラウン', ko: '클라운' }, slug: 'game-modes/1v4-quartet/balancing/clown' },
                        { label: 'Demogorgon', translations: { ja: 'デモゴルゴン', ko: '데모고르곤' }, slug: 'game-modes/1v4-quartet/balancing/demogorgon' },
                        { label: 'Doctor', translations: { ja: 'ドクター', ko: '닥터' }, slug: 'game-modes/1v4-quartet/balancing/doctor' },
                        { label: 'Dracula', translations: { ja: 'ドラキュラ', ko: '드라큘라' }, slug: 'game-modes/1v4-quartet/balancing/dracula' },
                        { label: 'Dredge', translations: { ja: 'ドレッジ', ko: '드레지' }, slug: 'game-modes/1v4-quartet/balancing/dredge' },
                        { label: 'Ghost Face', translations: { ja: 'ゴーストフェイス', ko: '고스트페이스' }, slug: 'game-modes/1v4-quartet/balancing/ghost-face' },
                        { label: 'Ghoul', translations: { ja: 'グール', ko: '구울' }, slug: 'game-modes/1v4-quartet/balancing/ghoul' },
                        { label: 'Good Guy', translations: { ja: 'グッドガイ', ko: '굿가이' }, slug: 'game-modes/1v4-quartet/balancing/good-guy' },
                        { label: 'Hillbilly', translations: { ja: 'ヒルビリー', ko: '힐빌리' }, slug: 'game-modes/1v4-quartet/balancing/billy' },
                        { label: 'Krasue', translations: { ja: 'ガスー', ko: '크라수' }, slug: 'game-modes/1v4-quartet/balancing/krasue' },
                        { label: 'Lich', translations: { ja: 'リッチ', ko: '리치' }, slug: 'game-modes/1v4-quartet/balancing/lich' },
                        { label: 'Nightmare', translations: { ja: 'ナイトメア', ko: '나이트메어' }, slug: 'game-modes/1v4-quartet/balancing/nightmare' },
                        { label: 'Nurse', translations: { ja: 'ナース', ko: '너스' }, slug: 'game-modes/1v4-quartet/balancing/nurse' },
                        { label: 'Oni', translations: { ja: '鬼', ko: '오니' }, slug: 'game-modes/1v4-quartet/balancing/oni' },
                        { label: 'Pig', translations: { ja: 'ピッグ', ko: '피그' }, slug: 'game-modes/1v4-quartet/balancing/pig' },
                        { label: 'Shape', translations: { ja: 'シェイプ', ko: '쉐이프' }, slug: 'game-modes/1v4-quartet/balancing/shape' },
                        { label: 'Slasher', translations: { ja: 'スラッシャー', ko: '슬래셔' }, slug: 'game-modes/1v4-quartet/balancing/slasher' },
                        { label: 'Spirit', translations: { ja: 'スピリット', ko: '스피릿' }, slug: 'game-modes/1v4-quartet/balancing/spirit' },
                        { label: 'Twins', translations: { ja: 'ツインズ', ko: '트윈즈' }, slug: 'game-modes/1v4-quartet/balancing/twins' },
                        { label: 'Unknown', translations: { ja: 'アンノウン', ko: '언노운' }, slug: 'game-modes/1v4-quartet/balancing/unknown' },
                        { label: 'Wesker', translations: { ja: 'ウェスカー', ko: '웨스커' }, slug: 'game-modes/1v4-quartet/balancing/wesker' },
                        { label: 'Wraith', translations: { ja: 'レイス', ko: '레이스' }, slug: 'game-modes/1v4-quartet/balancing/wraith' },
                      ],
                    },
                  ],
                },
                {
                  label: 'DBD 1v4 PUG Casual',
                  items: [
                    { label: 'Overview', translations: { ja: 'ゲームモード概要', ko: '개요' }, slug: 'game-modes/1v4-pug-casual' },
                    {
                      label: 'Balancing',
                      translations: { ja: 'バランス調整', ko: '밸런스 조정' },
                      items: [
                        { label: 'Overview', translations: { ja: 'バランス調整一覧', ko: '개요' }, slug: 'game-modes/1v4-pug-casual/balancing' },
                        { label: 'Nurse', translations: { ja: 'ナース', ko: '너스' }, slug: 'game-modes/1v4-pug-casual/balancing/nurse' },
                        { label: 'Blight', translations: { ja: 'ブライト', ko: '블라이트' }, slug: 'game-modes/1v4-pug-casual/balancing/blight' },
                        { label: 'Hillbilly', translations: { ja: 'ヒルビリー', ko: '힐빌리' }, slug: 'game-modes/1v4-pug-casual/balancing/billy' },
                        { label: 'Dracula', translations: { ja: 'ドラキュラ', ko: '드라큘라' }, slug: 'game-modes/1v4-pug-casual/balancing/dracula' },
                        { label: 'Ghoul', translations: { ja: 'グール', ko: '구울' }, slug: 'game-modes/1v4-pug-casual/balancing/ghoul' },
                        { label: 'Spirit', translations: { ja: 'スピリット', ko: '스피릿' }, slug: 'game-modes/1v4-pug-casual/balancing/spirit' },
                        { label: 'Oni', translations: { ja: '鬼', ko: '오니' }, slug: 'game-modes/1v4-pug-casual/balancing/oni' },
                        { label: 'Wesker', translations: { ja: 'ウェスカー', ko: '웨스커' }, slug: 'game-modes/1v4-pug-casual/balancing/wesker' },
                        { label: 'Nightmare', translations: { ja: 'ナイトメア', ko: '나이트메어' }, slug: 'game-modes/1v4-pug-casual/balancing/nightmare' },
                        { label: 'Clown', translations: { ja: 'クラウン', ko: '클라운' }, slug: 'game-modes/1v4-pug-casual/balancing/clown' },
                        { label: 'Demogorgon', translations: { ja: 'デモゴルゴン', ko: '데모고르곤' }, slug: 'game-modes/1v4-pug-casual/balancing/demogorgon' },
                        { label: 'Cenobite', translations: { ja: 'セノバイト', ko: '세노바이트' }, slug: 'game-modes/1v4-pug-casual/balancing/cenobite' },
                        { label: 'Unknown', translations: { ja: 'アンノウン', ko: '언노운' }, slug: 'game-modes/1v4-pug-casual/balancing/unknown' },
                        { label: 'Doctor', translations: { ja: 'ドクター', ko: '닥터' }, slug: 'game-modes/1v4-pug-casual/balancing/doctor' },
                        { label: 'Wraith', translations: { ja: 'レイス', ko: '레이스' }, slug: 'game-modes/1v4-pug-casual/balancing/wraith' },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'Leaderboards',
          translations: { ja: 'リーダーボード', ko: '리더보드' },
          items: [
            {
              label: '1v1 Leaderboards',
              translations: { ja: '1v1 リーダーボード', ko: '1v1 리더보드' },
              items: [
                // Pages of their own, not docs entries, so `link`: Starlight
                // prefixes the reader's locale, and src/pages/[...locale]/
                // builds the pages in each one.
                { label: 'Overview', translations: { ja: 'リーダーボード一覧', ko: '개요' }, link: SYMMETRIC_LEADERBOARDS },
                ...SYMMETRIC_LEADERBOARD_KILLERS.map(({ id, label, translations }) => ({
                  label,
                  translations,
                  link: `${SYMMETRIC_LEADERBOARDS}leaderboard/?publication=dbd-1v1-symmetric-${id}`,
                })),
              ],
            },
          ],
        },
        {
          label: 'Reference',
          translations: { ja: 'リファレンス' },
          items: [
            { label: '1v1 General Rule', translations: { ja: '1v1 基本ルール' }, slug: 'game-modes/reference/1v1-general-rule' },
            { label: '1v4 General Rule', translations: { ja: '1v4 基本ルール' }, slug: 'game-modes/reference/1v4-general-rule' },
            { label: 'Perk Restriction Types', translations: { ja: 'パーク制限の種類' }, slug: 'game-modes/reference/perk-restriction-types' },
          ],
        },
        {
          label: 'Handbook',
          translations: { ja: 'ハンドブック' },
          items: [
            { label: 'Handbook Contents', slug: 'handbook' },
            {
              label: 'Matchmaking Journey',
              translations: { ja: 'マッチメイキングの流れ' },
              items: [
                { label: 'Journey', translations: { ja: '概要' }, slug: 'handbook/matchmaking-journey' },
                { label: 'Player Profile', translations: { ja: 'プレイヤープロフィール' }, slug: 'handbook/matchmaking-journey/player-profile' },
                { label: 'Groups', translations: { ja: 'グループ' }, slug: 'handbook/matchmaking-journey/groups' },
                { label: 'Matchmaking and Readiness', translations: { ja: 'マッチメイキングと準備状態' }, slug: 'handbook/matchmaking-journey/matchmaking-and-readiness' },
                { label: 'Results', translations: { ja: '結果報告' }, slug: 'handbook/matchmaking-journey/results' },
              ],
            },
            {
              label: 'Arena Policies',
              translations: { ja: 'アリーナポリシー' },
              items: [
                { label: 'Overview', translations: { ja: '概要' }, slug: 'handbook/policies' },
                {
                  label: 'Eligibility and Participation',
                  translations: { ja: '参加資格' },
                  slug: 'handbook/policies/eligibility-and-participation',
                },
                {
                  label: 'Participation and Conduct',
                  translations: { ja: '参加者の心得' },
                  slug: 'handbook/policies/participation-and-conduct',
                },
                // {
                //   label: 'Results and Disputes',
                //   translations: { ja: '結果と異議申し立て' },
                //   slug: 'handbook/policies/results-and-disputes',
                // },
                {
                  label: 'Privacy and Public Data',
                  translations: { ja: 'プライバシーと公開データ' },
                  slug: 'handbook/policies/privacy-and-public-data',
                },
              ],
            },
            {
              label: 'Trouble Handling',
              translations: { ja: 'トラブル対応' },
              items: [
                {
                  label: 'Match Problems',
                  translations: { ja: '試合関連のトラブル' },
                  slug: 'handbook/trouble-handling/match-problems-and-remakes',
                },
              ],
            },
            {
              label: 'Concept',
              translations: { ja: 'コンセプト' },
              items: [
                {
                  label: 'Competitive Design',
                  translations: { ja: '競技デザイン' },
                  items: [
                    {
                      label: 'Introduction',
                      slug: 'handbook/concept/competitive-design',
                    },
                    {
                      label: 'Player Value',
                      slug: 'handbook/concept/competitive-design/player-value',
                    },
                    {
                      label: 'Controlled Formats',
                      slug: 'handbook/concept/competitive-design/controlled-formats',
                    },          
                    {
                      label: 'Rating model',
                      slug: 'handbook/concept/competitive-design/competitor-context-rating-model',
                    },
                    {
                      label: 'Rating Dimensions',
                      slug: 'handbook/concept/competitive-design/context-specific-rating-dimensions',
                    },
                    {
                      label: 'Competitor Units',
                      slug: 'handbook/concept/competitive-design/competitor-unit-attribution',
                    },
                    {
                      label: 'Repeated Evidence',
                      slug: 'handbook/concept/competitive-design/repeated-calibrated-evidence',
                    },
                  ],
                },
                { label: 'Rating Guide', translations: { ja: 'レーティングガイド' }, slug: 'handbook/concept/rating-guide' },
              ],
            },
          ],
        },
        { label: 'About This Service', translations: { ja: 'このサービスについて' }, slug: 'about' },
        { label: 'Join Discord', translations: { ja: 'Discord に参加' }, link: DISCORD_INVITE, attrs: { target: '_blank' } },
      ],
    }),
  ],
});
