import { expect, test, type Page } from '@playwright/test';

interface SearchTarget {
  path: string;
  query: string;
}

const normalizePath = (pathname: string) => pathname.replace(/\/+$/, '') || '/';
const MISSING_QUERY = '龘靐 齉爩';

/** Pick a word from the rendered article body. Pagefind segments Chinese with Intl.Segmenter. */
function pickSearchQuery(body: string): string {
  const text = body.normalize('NFC');
  const hanWords = [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)]
    .filter((part) => 'isWordLike' in part && Boolean(part.isWordLike) && /^\p{Script=Han}{2,}$/u.test(part.segment))
    .map((part) => part.segment);
  if (hanWords.length > 0) return hanWords.sort((a, b) => b.length - a.length)[0];
  const hanRun = [...text.matchAll(/\p{Script=Han}{2,}/gu)].map((match) => match[0])[0];
  if (hanRun) return hanRun.slice(0, 2);
  const words = [...text.matchAll(/[A-Za-z][A-Za-z0-9]*/g)].map((match) => match[0]);
  const candidate = words.filter((word) => word.length >= 3).sort((a, b) => b.length - a.length)[0];
  if (candidate) return candidate;
  throw new Error('Cannot pick a search query: the article body has no usable text');
}

async function expectEmptyBlog(page: Page) {
  await expect(page.locator('.bl-empty')).toBeVisible();
  await expect(page.locator('.bl-empty')).not.toHaveText('');
  await expect(page.locator('a.rpo')).toHaveCount(0);
}

async function openFirstPublishedPost(page: Page): Promise<SearchTarget | null> {
  await page.goto('/blog');
  const firstCard = page.locator('a.rpo').first();
  if ((await firstCard.count()) === 0) return null;
  const href = await firstCard.getAttribute('href');
  if (!href) throw new Error('The first blog card has no link');
  const targetUrl = new URL(href, page.url());
  const response = await page.goto(targetUrl.pathname);
  expect(response?.status(), `GET ${targetUrl.pathname}`).toBe(200);
  const body = ((await page.locator('article [data-pagefind-body]').first().textContent()) ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  expect(body.length, `${targetUrl.pathname} should have indexable body text`).toBeGreaterThan(0);
  return {
    path: normalizePath(targetUrl.pathname),
    query: pickSearchQuery(body),
  };
}

async function expectSearchHit(page: Page, target: SearchTarget) {
  await expect(page.locator('#search-results-section')).toBeVisible();
  await expect
    .poll(
      async () =>
        page.locator('#search-results a').evaluateAll(
          (links, wanted) =>
            links.some((link) => {
              const anchor = link as HTMLAnchorElement;
              const path = new URL(anchor.href, location.href).pathname.replace(/\/+$/, '') || '/';
              const title = anchor.querySelector('.search-hit__title')?.textContent?.trim();
              const excerpt = anchor.querySelector('.search-hit__excerpt')?.textContent?.trim();
              return path === wanted && Boolean(title) && Boolean(excerpt);
            }),
          target.path
        ),
      { timeout: 10_000 }
    )
    .toBe(true);
}

async function expectNoResults(page: Page, query: string) {
  await expect(page.locator('#search-results-section')).toBeVisible();
  await expect(page.locator('#search-results li')).toHaveCount(0);
  await expect(page.locator('#search-status')).toContainText(query);
}

test.describe('site search (Pagefind)', () => {
  test('finds a published post using words from its rendered body', async ({ page }) => {
    const target = await openFirstPublishedPost(page);
    if (!target) {
      // An empty site is a valid state: assert the explicit empty state instead of skipping.
      await expectEmptyBlog(page);
      await page.goto('/search');
      await expect(page.locator('#search-form')).toBeVisible();
      await expect(page.locator('a[href*="/blog/tag/"]')).toHaveCount(0);
      return;
    }

    await page.goto('/search');
    await page.getByRole('searchbox').fill(target.query);
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(target.query);
    await expectSearchHit(page, target);
  });

  test('reads an encoded query from the URL', async ({ page }) => {
    const target = await openFirstPublishedPost(page);
    if (!target) {
      await expectEmptyBlog(page);
      await page.goto(`/search?q=${encodeURIComponent(MISSING_QUERY)}`);
      await expect(page.getByRole('searchbox')).toHaveValue(MISSING_QUERY);
      expect(new URL(page.url()).searchParams.get('q')).toBe(MISSING_QUERY);
      await expectNoResults(page, MISSING_QUERY);
      return;
    }

    await page.goto(`/search?q=${encodeURIComponent(target.query)}`);
    await expect(page.getByRole('searchbox')).toHaveValue(target.query);
    expect(new URL(page.url()).searchParams.get('q')).toBe(target.query);
    await expectSearchHit(page, target);
  });

  test('decodes a Chinese query from the URL and shows the empty result state', async ({ page }) => {
    await page.goto(`/search?q=${encodeURIComponent(MISSING_QUERY)}`);
    await expect(page.getByRole('searchbox')).toHaveValue(MISSING_QUERY);
    expect(new URL(page.url()).searchParams.get('q')).toBe(MISSING_QUERY);
    await expectNoResults(page, MISSING_QUERY);
  });

  test('does not index the components showcase', async ({ page }) => {
    await page.goto('/search?q=Dropdown');
    await expect(page.locator('#search-status')).toBeVisible();
    await expect(page.locator('#search-results a[href^="/components"]')).toHaveCount(0);
  });
});
