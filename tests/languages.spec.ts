import { ORIGINAL, readStrings } from '../script/languages.js';
import { PAGES, expect, test } from './helpers.js';

const TRANSLATIONS = PAGES.filter(({ lang }) => lang !== ORIGINAL);

for (const { lang, path } of PAGES) {
	test.describe(lang, () => {
		test('language menu opens, closes and leads to every language', async ({ page }) => {
			for (const target of PAGES) {
				await page.goto(path);
				const menu = page.locator('#languages');
				await expect(menu).toBeHidden();

				await page.getByRole('button', { name: 'Language' }).click();
				await expect(menu).toBeVisible();
				await expect(menu.locator('a')).toHaveCount(PAGES.length);
				await expect(menu.locator('a[aria-current=page]')).toHaveAttribute('lang', lang);

				await page.keyboard.press('Escape');
				await expect(menu).toBeHidden();

				await page.getByRole('button', { name: 'Language' }).click();
				await menu.locator(`a[lang=${target.lang}]`).click();
				await expect(page).toHaveURL(target.path);
				await expect(page.locator('html')).toHaveAttribute('lang', target.lang);
			}
		});

		for (const width of [320, 1280]) {
			test(`top bar does not cover the headline at ${width}px`, async ({ page }) => {
				await page.setViewportSize({ width, height: 600 });
				await page.goto(path);

				const bar = (await page.locator('.top').boundingBox())!;
				const headline = (await page.locator('.content h1').boundingBox())!;
				expect(bar.y).toBe(0);
				expect(bar.x + bar.width).toBeLessThanOrEqual(width);
				expect(bar.y + bar.height).toBeLessThan(headline.y);
			});
		}
	});
}

for (const { lang, path } of TRANSLATIONS) {
	test.describe(`translation ${lang}`, () => {
		test('notice is visible on arrival and links to the original', async ({ page }) => {
			await page.goto(path);

			const notice = page.locator('.notice');
			await expect(notice).toBeInViewport();
			await expect(notice).toContainText(
				readStrings(lang).translation!.notice.replace(/[[\]]/g, ''),
			);
			await notice.locator('a').click();
			await expect(page).toHaveURL('/');
		});

		test('path without trailing slash redirects', async ({ request }) => {
			const response = await request.get(`/${lang}`, { maxRedirects: 0 });
			expect(response.status()).toBe(302);
			expect(response.headers().location).toBe(path);
		});
	});
}
