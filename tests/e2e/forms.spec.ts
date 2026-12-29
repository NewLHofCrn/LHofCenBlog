import { expect, test } from '@playwright/test';
import { aurora } from '../../src/config/aurora.config.mjs';
import { PAGES, blogPath, hasRoute, posts } from './site';

const contactEnabled = hasRoute('contact');
const newsletterEnabled = aurora.newsletter;
const firstPost = posts[0];

if (contactEnabled) {
  test.describe('contact form (Astro Action)', () => {
    test('submits successfully', async ({ page }) => {
      await page.goto('/contact');
      const form = page.locator('#contact-form');
      // Wait for the form's script, so the click isn't sent the plain way.
      await expect(form).toHaveAttribute('data-init', 'true');
      await form.locator('input[name="name"]').fill('Ada Lovelace');
      await form.locator('input[name="email"]').fill('ada@example.com');
      await form.locator('textarea[name="message"]').fill('Hello from the Playwright suite!');

      const actionCall = page.waitForResponse((r) => r.url().includes('/_actions/contact'));
      await form.locator('button[type="submit"]').click();
      expect((await actionCall).status()).toBe(200);

      const message = page.locator('#form-message');
      await expect(message).toBeVisible();
      await expect(message).toHaveClass(/text-success/);
      await expect(message).not.toHaveText('');
      await expect(form.locator('input[name="name"]')).toHaveValue('');
    });

    test('shows server-side validation errors', async ({ page }) => {
      await page.goto('/contact');
      const form = page.locator('#contact-form');
      // Wait for the form's script, so the click isn't sent the plain way.
      await expect(form).toHaveAttribute('data-init', 'true');
      await form.locator('input[name="name"]').fill('Ada');
      await form.locator('input[name="email"]').fill('ada@example.com');
      await form.locator('textarea[name="message"]').fill('123456789');
      // Skip the browser's own checks (minlength) to reach the 10-char server rule
      await form.evaluate((el: HTMLFormElement) => (el.noValidate = true));
      await form.locator('button[type="submit"]').click();

      const message = page.locator('#form-message');
      await expect(message).toBeVisible();
      await expect(message).toHaveClass(/text-destructive/);
      await expect(message).toContainText('10');
    });

    test('shows a field error only after interaction, linked for screen readers', async ({ page }) => {
      await page.goto('/contact');
      const form = page.locator('#contact-form');
      // Wait for the form's script, so the click isn't sent the plain way.
      await expect(form).toHaveAttribute('data-init', 'true');
      const message = form.locator('textarea[name="message"]');
      const error = form.locator('[data-field-error]').filter({ has: page.locator('[data-field-error-text]') });

      // Nothing on load, even though the empty required field is invalid
      await expect(message).not.toHaveAttribute('aria-invalid', 'true');
      await expect(error.first()).toBeHidden();

      await message.fill('123456789');
      await message.blur();
      await expect(message).toHaveAttribute('aria-invalid', 'true');
      const errorId = await message.getAttribute('data-error-id');
      await expect(message).toHaveAttribute('aria-describedby', new RegExp(`\\b${errorId}\\b`));
      // In the site's language, with the min and current lengths filled in.
      await expect(page.locator(`#${errorId}`)).toContainText('10');
      await expect(page.locator(`#${errorId}`)).toContainText('9');

      // Clears as soon as the value is valid
      await message.fill('Long enough to pass the check');
      await expect(message).not.toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator(`#${errorId}`)).toBeHidden();
    });

    test('keeps help text the page linked itself while the error comes and goes', async ({ page }) => {
      await page.goto('/contact');
      const email = page.locator('#contact-form input[name="email"]');
      await email.evaluate((el) => {
        const help = document.createElement('p');
        help.id = 'external-help';
        help.textContent = 'Help text tied to the field.';
        el.closest('form')!.prepend(help);
        el.setAttribute('aria-describedby', 'external-help');
      });
      const errorId = await email.getAttribute('data-error-id');
      await email.fill('not-an-email');
      await email.blur();
      await expect(email).toHaveAttribute('aria-describedby', `external-help ${errorId}`);
      await email.fill('ada@example.com');
      await expect(email).toHaveAttribute('aria-describedby', 'external-help');
    });
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    test('forms still reach their Action', async ({ page }) => {
      await page.goto('/contact');
      const form = page.locator('#contact-form');
      await form.locator('input[name="name"]').fill('Ada Lovelace');
      await form.locator('input[name="email"]').fill('ada@example.com');
      await form.locator('textarea[name="message"]').fill('Hello from a browser without JavaScript');

      const actionCall = page.waitForResponse((r) => r.url().includes('/_actions/contact'));
      await form.locator('button[type="submit"]').click();
      expect((await actionCall).status()).toBe(200);
    });
  });

  test('a press on Send that ends a too-short message still sends the form', async ({ page }) => {
    // Pressing the button blurs the message field, which then shows its error
    // above the button. If the error came at once, the button would move from
    // under the pointer before the release and the click would be lost.
    await page.goto('/contact');
    const form = page.locator('#contact-form');
    await expect(form).toHaveAttribute('data-init', 'true');
    await form.locator('input[name="name"]').fill('Ada');
    await form.locator('input[name="email"]').fill('ada@example.com');
    await form.locator('textarea[name="message"]').fill('123456789');
    await form.evaluate((el: HTMLFormElement) => (el.noValidate = true));
    const send = form.locator('button[type="submit"]');
    await send.scrollIntoViewIfNeeded();
    const box = await send.boundingBox();
    if (!box) throw new Error('no submit button');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(200);
    await page.mouse.up();
    const message = page.locator('#form-message');
    await expect(message).toHaveClass(/text-destructive/);
    await expect(message).not.toHaveText('');
    await expect(message).toContainText('10');
  });
} else {
  test('contact page, links and form are absent when contact is disabled', async ({ page, request }) => {
    const response = await request.get('/contact');
    expect(response.status()).toBe(404);
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator('a[href^="/contact"]'), path).toHaveCount(0);
      await expect(page.locator('#contact-form'), path).toHaveCount(0);
    }
  });
}

if (newsletterEnabled) {
  test('newsletter form subscribes via Astro Action', async ({ page }) => {
    if (!firstPost) {
      await page.goto(blogPath);
      await expect(page.locator('.newsletter-form')).toHaveCount(0);
      return;
    }
    await page.goto(`${blogPath}/${firstPost}/`);
    const form = page.locator('form.newsletter-form').first();
    await expect(form).toHaveAttribute('data-init', 'true');
    await form.locator('input[name="email"]').fill('ada@example.com');
    const actionCall = page.waitForResponse((r) => r.url().includes('/_actions/newsletter'));
    await form.locator('button[type="submit"]').click();
    expect((await actionCall).status()).toBe(200);
    const message = form.locator('.newsletter-message');
    await expect(message).toBeVisible();
    await expect(message).toHaveClass(/text-success/);
    await expect(message).not.toHaveText('');
  });
} else {
  test('newsletter signup and confirmation entry are absent when newsletter is off', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.locator('.newsletter-form')).toHaveCount(0);
    if (firstPost) {
      await page.goto(`${blogPath}/${firstPost}/`);
      await expect(page.locator('.newsletter-form')).toHaveCount(0);
      await expect(page.locator('.nl-card')).toHaveCount(0);
    }

    const confirmation = await page.goto('/newsletter/');
    if (confirmation?.status() === 200) {
      await expect(page.locator('form[action="/api/newsletter"]')).toHaveCount(0);
      await expect(page.locator('[data-confirm-form]')).toHaveCount(0);
    } else {
      expect(confirmation?.status()).toBe(404);
    }

    const api = await request.post('/api/newsletter', { form: { token: 'disabled' } });
    expect(api.ok(), 'POST /api/newsletter should not succeed when newsletter is off').toBe(false);
  });
}
