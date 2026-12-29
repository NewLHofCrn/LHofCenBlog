/**
 * The project pages (the portfolio), which tests/e2e/site.ts doesn't list:
 * every default-locale project loads without errors and passes axe, on a
 * desktop and a phone. Also covers the empty overview and the projects switch.
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { aurora } from '../../src/config/aurora.config.mjs';
import { defaultLocale } from '../../src/i18n/locales.mjs';

const dir = path.join(process.cwd(), 'src/content/projects', defaultLocale);
const slugs = fs.existsSync(dir)
  ? fs
      .readdirSync(dir)
      .filter((f) => /\.mdx?$/.test(f))
      .filter((f) => !/^draft:\s*true/m.test(fs.readFileSync(path.join(dir, f), 'utf8')))
      .map((f) => f.replace(/\.mdx?$/, ''))
  : [];

const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
};

if (aurora.projects) {
  for (const slug of slugs) {
    const url = `/projects/${slug}`;
    test.describe(url, () => {
      test('renders without console errors', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (err) => errors.push(err.message));
        page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
        const response = await page.goto(url);
        expect(response?.status()).toBe(200);
        await expect(page.locator('h1')).toHaveCount(1);
        expect(errors).toEqual([]);
      });

      for (const [device, viewport] of Object.entries(VIEWPORTS)) {
        test(`has no serious accessibility violations on ${device}`, async ({ page }) => {
          await page.setViewportSize(viewport);
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.goto(url);
          const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('astro-dev-toolbar').analyze();
          const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
          expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
        });
      }
    });
  }

  test('projects overview shows the empty state when there are no projects', async ({ page }) => {
    const response = await page.goto('/projects');
    expect(response?.status()).toBe(200);
    if (slugs.length === 0) {
      await expect(page.locator('.pj-empty')).toBeVisible();
      await expect(page.locator('.pj-empty')).not.toHaveText('');
      await expect(page.locator('.pj-grid > li')).toHaveCount(0);
      await expect(page.locator('.pj-tags a[href*="/tag/"]')).toHaveCount(0);
    } else {
      await expect(page.locator('.pj-empty')).toHaveCount(0);
      await expect(page.locator('.pj-grid > li').first()).toBeVisible();
    }
  });

  test('a tag page shows the projects with that tag', async ({ page }) => {
    await page.goto('/projects');
    const tag = page.locator('.pj-tags a.pj-tag[href*="/tag/"]').first();
    if ((await tag.count()) === 0) {
      await expect(page.locator('.pj-tags')).toHaveCount(0);
      return;
    }
    const count = Number((await tag.locator('.pj-tag__count').innerText()).trim());
    await tag.click();
    await expect(page).toHaveURL(/\/projects\/tag\//);
    await expect(page.locator('h1')).toHaveText(/^\s*#/);
    await expect(page.locator('.pj-grid > li')).toHaveCount(count);
  });

  test('a project gallery moves with its buttons', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let exercised = false;
    for (const slug of slugs) {
      const response = await page.goto(`/projects/${slug}`);
      expect(response?.status(), `/projects/${slug}`).toBe(200);
      const next = page.locator('[data-gallery-next]');
      if ((await next.count()) === 0) continue;
      exercised = true;
      const gallery = page.locator('[data-gallery]').first();
      await expect(gallery).toBeVisible();
      const index = gallery.locator('[data-gallery-index]');
      await expect(index).toHaveText('1');
      await next.first().click();
      await expect(index).toHaveText('2');
      const thumbs = gallery.locator('[data-gallery-thumb]');
      if ((await thumbs.count()) > 1) await expect(thumbs.nth(1)).toHaveAttribute('aria-current', 'true');
      break;
    }
    if (!exercised) {
      await page.goto('/projects');
      if (slugs.length === 0) {
        await expect(page.locator('.pj-empty')).toBeVisible();
      } else {
        await expect(page.locator('.pj-grid > li').first()).toBeVisible();
      }
    }
  });
} else {
  test('projects pages and links are absent when the projects switch is off', async ({ page, request }) => {
    expect((await request.get('/projects')).status()).toBe(404);
    expect((await request.get('/projects/any-project')).status()).toBe(404);
    await page.goto('/');
    await expect(page.locator('a[href^="/projects"]')).toHaveCount(0);
    await expect(page.locator('.pj-grid')).toHaveCount(0);
  });
}
