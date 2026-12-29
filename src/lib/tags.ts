/**
 * Shared tag helpers for posts and projects.
 *
 * Slugs keep Unicode letters, so Chinese tags stay readable in the URL, and
 * are stored decoded and Unicode-normalized (NFC). URLs percent-encode the
 * slug exactly once when built; route params stay decoded for Astro.
 */

export interface TagSummary {
  name: string;
  slug: string;
  count: number;
}

/** Canonical display name: NFC, trimmed, and never empty. */
export function normalizeTagName(tag: string): string {
  if (typeof tag !== 'string') {
    throw new TypeError('Tag must be a string.');
  }
  const name = tag.normalize('NFC').trim();
  if (!name) {
    throw new Error('Tag must not be empty.');
  }
  return name;
}

/**
 * A tag's canonical, decoded URL slug.
 * ASCII tags keep the old slugs: 'Getting Started' → 'getting-started'.
 * Chinese tags are kept: '缓存' → '缓存', 'Astro 教程' → 'astro-教程'.
 */
export function tagToSlug(tag: string): string {
  const name = normalizeTagName(tag);
  if (!/[\p{L}\p{N}]/u.test(name)) {
    throw new Error(`Tag "${name}" has no letters or numbers for a URL slug.`);
  }
  const slug = name
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) {
    throw new Error(`Tag "${name}" has no letters or numbers for a URL slug.`);
  }
  return slug;
}

/** The tag's URL path segment, percent-encoded once from the canonical slug. */
export function getTagUrlSegment(tag: string): string {
  return encodeURIComponent(tagToSlug(tag));
}

/**
 * Count and sort tags across entries, keeping each slug unambiguous.
 * Different tags that map to the same slug throw instead of silently merging;
 * NFC/NFD forms of the same name share one tag.
 */
export function summarizeTags(tagLists: readonly (readonly string[])[]): TagSummary[] {
  const tags = new Map<string, TagSummary>();
  for (const list of tagLists) {
    const seenInEntry = new Set<string>();
    for (const rawName of list) {
      const name = normalizeTagName(rawName);
      const slug = tagToSlug(name);
      const existing = tags.get(slug);
      if (existing) {
        if (existing.name !== name) {
          throw new Error(
            `Tags "${existing.name}" and "${name}" both map to the slug "${slug}". Rename one of them so they do not merge.`
          );
        }
        if (seenInEntry.has(slug)) continue;
        existing.count += 1;
      } else {
        tags.set(slug, { name, slug, count: 1 });
      }
      seenInEntry.add(slug);
    }
  }
  return [...tags.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
