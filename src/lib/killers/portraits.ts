// Killer portrait art (the balancing tool's lore art), stored as
// src/assets/killers/portraits/<killer key>.webp, where the key is the killer's
// killers.json slug without its leading "the-" (`the-dark-lord` -> `dark-lord`).
// Shared by the leaderboard cards (which already know the key) and the balancing
// overview cards (which only have a display name such as "Dracula" or "Wesker").
// The index-driven umbrella page learns its killers in the browser and picks
// their portraits from portraitSources().
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import { CARD_IMAGE, type CardImage } from '../ranking/cards-html';
import killersJson from '../../data/dbd/killers.json' with { type: 'json' };
import { normalize } from '../balancing/normalize';

const portraitFiles = import.meta.glob<ImageMetadata>('../../assets/killers/portraits/*.webp', {
  eager: true,
  import: 'default',
});

/** Portrait files keyed by file name without extension. */
export const portraits = new Map<string, ImageMetadata>(
  Object.entries(portraitFiles).map(([path, image]) => [path.split('/').pop()!.replace(/\.webp$/, ''), image]),
);

interface KillerEntry {
  name: string;
  aliases?: string[];
}

// normalized name / alias -> killers.json slug (first occurrence wins).
const slugByName = new Map<string, string>();
for (const [slug, entry] of Object.entries(killersJson as Record<string, KillerEntry>)) {
  for (const label of [entry.name, ...(entry.aliases ?? [])]) {
    const key = normalize(label.trim());
    if (key && !slugByName.has(key)) slugByName.set(key, slug);
  }
}

/**
 * Killer key (killers.json slug without "the-") for a display name or alias
 * ("Dracula" -> "dark-lord", "The Nurse" -> "nurse"). Unknown names give undefined.
 */
export function killerKey(name: string): string | undefined {
  const slug = slugByName.get(normalize(name)) ?? slugByName.get(normalize(`The ${name}`));
  return slug?.replace(/^the-/, '');
}

/**
 * Portrait for a killer display name or alias ("Dracula", "Wesker", "The Nurse").
 * Unknown killers and killers without a portrait file give undefined.
 */
export function portraitForKiller(name: string): ImageMetadata | undefined {
  const key = killerKey(name);
  return key ? portraits.get(key) : undefined;
}

/** A portrait processed for a leaderboard card (see src/lib/ranking/cards-html.ts). */
export async function cardPortrait(art: ImageMetadata): Promise<CardImage> {
  const image = await getImage({ src: art, widths: [...CARD_IMAGE.widths], format: CARD_IMAGE.format, quality: CARD_IMAGE.quality });
  return {
    src: image.src,
    srcset: image.srcSet.attribute,
    sizes: CARD_IMAGE.sizes,
    width: Number(image.attributes.width) || undefined,
    height: Number(image.attributes.height) || undefined,
  };
}

/**
 * Card portraits keyed by normalize() of every killer name and alias in
 * killers.json ("thewraith", "phillip"…), for pages that only learn which
 * killers they show from data loaded in the browser.
 */
export async function portraitSources(): Promise<Record<string, CardImage>> {
  const sources: Record<string, CardImage> = {};
  const byKey = new Map<string, CardImage>();
  for (const [label, slug] of slugByName) {
    const key = slug.replace(/^the-/, '');
    const art = portraits.get(key);
    if (!art) continue;
    if (!byKey.has(key)) byKey.set(key, await cardPortrait(art));
    sources[label] = byKey.get(key)!;
  }
  return sources;
}
