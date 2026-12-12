import { ORIGINAL } from '../script/languages.js';
import { PAGES, expect, test } from './helpers.js';

// The links in the menu are checked for every language in tests/unit. What needs a
// browser is the popup itself, so one round trip through all languages is enough.
test('language menu leads through all languages and the notice back', async ({ page }) => {
	const menu = page.locator('#languages');
	const button = page.getByRole('button', { name: 'Language' });
	const notice = page.locator('.notice');

	await page.goto('/');
	await expect(notice).toHaveCount(0);

	for (const { lang, path } of PAGES.filter(({ lang }) => lang !== ORIGINAL)) {
		await test.step(`menu leads to ${lang}`, async () => {
			await expect(menu).toBeHidden();
			await button.click();
			await expect(menu).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(menu).toBeHidden();

			await button.click();
			await menu.locator(`a[lang=${lang}]`).click();
			await expect(page).toHaveURL(path);
			await expect(page.locator('html')).toHaveAttribute('lang', lang);
			await expect(notice).toBeInViewport();
		});
	}

	await test.step('notice leads back to the original', async () => {
		await notice.locator('a').click();
		await expect(page).toHaveURL('/');
		await expect(page.locator('html')).toHaveAttribute('lang', ORIGINAL);
	});
});
