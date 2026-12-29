import { expect, test, type Page } from '@playwright/test';
import { defaultLocale } from '../../src/i18n/locales.mjs';
import { blogPath, draftPosts, posts } from './site';

const normalizePath = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

function languageTag(locale: string): string {
  const { language, region } = new Intl.Locale(locale).maximize();
  return (region ? `${language}-${region}` : locale).toLowerCase();
}

async function readHome(page: Page) {
  await page.goto('/');
  return page.evaluate(() => {
    const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? location.href;
    const rssHref =
      document.querySelector('link[rel="alternate"][type="application/rss+xml"]')?.getAttribute('href') ?? '';
    return { origin: new URL(canonical, location.href).origin, rssHref };
  });
}

async function readFeed(page: Page) {
  await page.goto('/');
  return page.evaluate(async () => {
    const response = await fetch('/rss.xml');
    const text = await response.text();
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const parserError = doc.querySelector('parsererror')?.textContent?.trim() ?? '';
    const channel = doc.querySelector('rss > channel');
    const children = [...(channel?.children ?? [])];
    const childText = (tagName: string) =>
      children.find((element) => element.tagName === tagName)?.textContent?.trim() ?? '';
    const items = children
      .filter((element) => element.tagName === 'item')
      .map((item) => ({
        title: item.querySelector('title')?.textContent?.trim() ?? '',
        link: item.querySelector('link')?.textContent?.trim() ?? '',
        guid: item.querySelector('guid')?.textContent?.trim() ?? '',
        pubDate: item.querySelector('pubDate')?.textContent?.trim() ?? '',
        excerpt: item.querySelector('description')?.textContent?.trim() ?? '',
      }));
    const atom = doc.getElementsByTagName('atom:link')[0];
    return {
      status: response.status,
      contentType: response.headers.get('content-type') ?? '',
      xmlStart: text.trimStart().startsWith('<?xml'),
      parserError,
      title: childText('title'),
      description: childText('description'),
      link: childText('link'),
      language: childText('language'),
      lastBuildDate: childText('lastBuildDate'),
      atomHref: atom?.getAttribute('href') ?? '',
      atomRel: atom?.getAttribute('rel') ?? '',
      items,
    };
  });
}

test.describe('RSS feed', () => {
  test('serves the default-locale channel with absolute links', async ({ page }) => {
    const home = await readHome(page);
    const feed = await readFeed(page);

    expect(home.rssHref).toBeTruthy();
    expect(new URL(home.rssHref, home.origin).pathname).toBe('/rss.xml');
    expect(feed.status).toBe(200);
    expect(feed.contentType).toMatch(/^(application\/(?:rss\+)?xml|text\/xml)\b/i);
    expect(feed.xmlStart).toBe(true);
    expect(feed.parserError).toBe('');
    expect(feed.title).toBeTruthy();
    expect(feed.description).toBeTruthy();
    expect(feed.language).toBe(languageTag(defaultLocale));
    expect(feed.link).toBe(home.origin);
    expect(feed.atomHref).toBe(`${home.origin}/rss.xml`);
    expect(feed.atomRel).toBe('self');
    expect(feed.lastBuildDate && !Number.isNaN(Date.parse(feed.lastBuildDate))).toBe(true);

    for (const item of feed.items) {
      expect(item.link.startsWith(`${home.origin}/`), item.link).toBe(true);
      expect(item.guid).toBe(item.link);
      expect(new URL(item.link).origin, item.link).toBe(home.origin);
      const pathname = new URL(item.link).pathname;
      expect(pathname.startsWith(`${blogPath}/`), pathname).toBe(true);
      expect(pathname.endsWith('/'), pathname).toBe(true);
    }
  });

  test('lists the published paths, excludes drafts and keeps newest-first order', async ({ page }) => {
    const feed = await readFeed(page);
    const paths = new Set(feed.items.map((item) => normalizePath(new URL(item.link).pathname)));
    const expected = posts.map((slug) => normalizePath(`${blogPath}/${slug}/`));

    expect(feed.items).toHaveLength(posts.length);
    expect([...paths].sort()).toEqual([...expected].sort());
    for (const draft of draftPosts) {
      expect(paths.has(normalizePath(`${blogPath}/${draft}/`)), `draft ${draft} leaked into /rss.xml`).toBe(false);
    }
    for (const item of feed.items) {
      expect(item.title).toBeTruthy();
      expect(item.guid).toBe(item.link);
    }

    const times = feed.items.map((item) => Date.parse(item.pubDate));
    expect(times.every((time) => !Number.isNaN(time))).toBe(true);
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  test('keeps an empty channel valid when there are no published posts', async ({ page }) => {
    const home = await readHome(page);
    const feed = await readFeed(page);

    expect(feed.status).toBe(200);
    expect(feed.parserError).toBe('');
    expect(feed.title).toBeTruthy();
    expect(feed.description).toBeTruthy();
    expect(feed.link).toBe(home.origin);
    expect(feed.language).toBe(languageTag(defaultLocale));
    expect(feed.atomHref).toBe(`${home.origin}/rss.xml`);
    expect(feed.atomRel).toBe('self');

    if (posts.length === 0) {
      expect(feed.items).toEqual([]);
    } else {
      expect(feed.items).toHaveLength(posts.length);
    }
  });
});
