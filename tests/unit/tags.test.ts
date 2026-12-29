import { describe, expect, it } from 'vitest';
import { getTagUrlSegment, normalizeTagName, summarizeTags, tagToSlug } from '@/lib/tags';

describe('tag slugs', () => {
  it('keeps existing English tag URLs', () => {
    expect(tagToSlug('Getting Started')).toBe('getting-started');
    expect(tagToSlug('Tailwind CSS')).toBe('tailwind-css');
    expect(tagToSlug('Node.js')).toBe('node-js');
    expect(getTagUrlSegment('Getting Started')).toBe('getting-started');
  });

  it('keeps Chinese tags instead of dropping them', () => {
    expect(tagToSlug('缓存')).toBe('缓存');
    expect(tagToSlug('数据库')).toBe('数据库');
    expect(tagToSlug('缓存')).not.toBe(tagToSlug('数据库'));
  });

  it('keeps Chinese and English in a mixed tag', () => {
    expect(tagToSlug('Astro 教程')).toBe('astro-教程');
    expect(tagToSlug('Astro')).toBe('astro');
    expect(tagToSlug('Astro 教程')).not.toBe(tagToSlug('Astro'));
  });

  it('normalizes Unicode to NFC before comparing', () => {
    expect(tagToSlug('cafe\u0301')).toBe(tagToSlug('café'));
    expect(tagToSlug('cafe\u0301')).toBe('café');
    expect(normalizeTagName('  cafe\u0301  ')).toBe('café');
  });

  it('is idempotent when given a canonical slug', () => {
    expect(tagToSlug(tagToSlug('Astro 教程'))).toBe('astro-教程');
    expect(getTagUrlSegment(tagToSlug('Astro 教程'))).toBe(getTagUrlSegment('Astro 教程'));
  });

  it('percent-encodes a Chinese tag once', () => {
    expect(getTagUrlSegment('缓存')).toBe('%E7%BC%93%E5%AD%98');
    expect(getTagUrlSegment('Astro 教程')).toBe('astro-%E6%95%99%E7%A8%8B');
    expect(getTagUrlSegment('Astro 教程')).not.toContain('%25');
  });

  it('rejects empty tags and tags with no usable characters', () => {
    expect(() => tagToSlug('')).toThrow(/empty/);
    expect(() => tagToSlug('   ')).toThrow(/empty/);
    expect(() => tagToSlug('---')).toThrow(/no letters or numbers/);
    expect(() => tagToSlug('\u0301')).toThrow(/no letters or numbers/);
    expect(() => getTagUrlSegment('  ')).toThrow(/empty/);
    expect(() => getTagUrlSegment(' \u0301 ')).toThrow(/no letters or numbers/);
  });

  it('still accepts a combining mark attached to a letter', () => {
    expect(tagToSlug('e\u0301')).toBe('é');
  });
});

describe('summarizeTags', () => {
  it('keeps Chinese tags apart and counts them', () => {
    expect(summarizeTags([['缓存', '数据库'], ['缓存']])).toEqual([
      { name: '缓存', slug: '缓存', count: 2 },
      { name: '数据库', slug: '数据库', count: 1 },
    ]);
  });

  it('counts a repeated tag once within one entry', () => {
    expect(summarizeTags([['缓存', '缓存'], ['缓存'], ['数据库']])).toEqual([
      { name: '缓存', slug: '缓存', count: 2 },
      { name: '数据库', slug: '数据库', count: 1 },
    ]);
  });

  it('counts NFC-equivalent repeats once within one entry', () => {
    expect(summarizeTags([['café', 'cafe\u0301', 'café']])).toEqual([
      { name: 'café', slug: 'café', count: 1 },
    ]);
  });

  it('counts NFC-equivalent names across different entries', () => {
    expect(summarizeTags([['café'], ['cafe\u0301']])).toEqual([
      { name: 'café', slug: 'café', count: 2 },
    ]);
  });

  it('throws when different names in one entry map to the same slug', () => {
    expect(() => summarizeTags([['Astro 教程', 'Astro-教程']])).toThrow(/both map to the slug "astro-教程"/);
  });

  it('throws on a tag of combining marks with no letters or numbers', () => {
    expect(() => summarizeTags([['\u0301']])).toThrow(/no letters or numbers/);
  });

  it('sorts by count and then name', () => {
    expect(summarizeTags([['Astro'], ['Astro 教程'], ['Astro 教程']])).toEqual([
      { name: 'Astro 教程', slug: 'astro-教程', count: 2 },
      { name: 'Astro', slug: 'astro', count: 1 },
    ]);
  });

  it('merges NFC and NFD spellings of the same tag', () => {
    expect(summarizeTags([['cafe\u0301'], ['café']])).toEqual([
      { name: 'café', slug: 'café', count: 2 },
    ]);
  });

  it('throws instead of silently merging different tags with one slug', () => {
    expect(() => summarizeTags([['Astro 教程'], ['Astro-教程']])).toThrow(/both map to the slug "astro-教程"/);
    expect(() => summarizeTags([['Astro'], ['astro']])).toThrow(/both map to the slug "astro"/);
  });

  it('throws on an empty tag', () => {
    expect(() => summarizeTags([['缓存', ' ']])).toThrow(/empty/);
  });
});
