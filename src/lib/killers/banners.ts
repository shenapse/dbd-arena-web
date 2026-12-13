// Wide killer artwork for the top of a killer's leaderboard and balancing
// pages, stored as src/assets/killers/landscape/<killer key>.<jpg|jpeg|png|webp>
// and cropped to a wide strip centred a little above the middle, where the
// killer's head and shoulders usually sit. KillerBanner.astro renders it at
// build time; the index-driven leaderboard page picks it in the browser from
// bannerSources(). Styles: src/styles/killer-banner.css.
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import killersJson from '../../data/dbd/killers.json' with { type: 'json' };
import { normalize } from '../balancing/normalize';

const landscapeFiles = import.meta.glob<ImageMetadata>('../../assets/killers/landscape/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
});

/** Landscape art keyed by file name without extension. */
export const landscapes = new Map(
  Object.entries(landscapeFiles).map(([path, image]) => [path.split('/').pop()!.replace(/\.[^.]+$/, ''), image]),
);

/** Image options shared by every banner. */
export const BANNER_IMAGE = {
  widths: [640, 960, 1280, 1600],
  sizes: '(min-width: 72rem) 48rem, 100vw',
  format: 'webp',
  quality: 80,
} as const;

// These compositions place the killer's head near the top edge.
const ALIGN_TOP = new Set(['dredge', 'first', 'unknown']);

/** Inline style that moves the crop for art whose subject sits near the top. */
export const bannerPosition = (key: string) => (ALIGN_TOP.has(key) ? 'object-position: 50% 0%' : undefined);

export interface BannerSource {
  src: string;
  srcset: string;
  sizes: string;
  style?: string;
}

/**
 * Banner images keyed by normalize() of every killer name and alias in
 * killers.json ("thewraith", "phillip"…), for pages that only learn which
 * killer they show from data loaded in the browser.
 */
export async function bannerSources(): Promise<Record<string, BannerSource>> {
  const sources: Record<string, BannerSource> = {};
  const byKey = new Map<string, BannerSource>();
  for (const [slug, entry] of Object.entries(killersJson as Record<string, { name: string; aliases?: string[] }>)) {
    const key = slug.replace(/^the-/, '');
    const art = landscapes.get(key);
    if (!art) continue;
    if (!byKey.has(key)) {
      const image = await getImage({ src: art, widths: [...BANNER_IMAGE.widths], format: BANNER_IMAGE.format, quality: BANNER_IMAGE.quality });
      byKey.set(key, { src: image.src, srcset: image.srcSet.attribute, sizes: BANNER_IMAGE.sizes, style: bannerPosition(key) });
    }
    for (const name of [entry.name, ...(entry.aliases ?? [])]) {
      const label = normalize(name.trim());
      if (label && !(label in sources)) sources[label] = byKey.get(key)!;
    }
  }
  return sources;
}
