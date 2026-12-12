import { SWITCH, scrollToBottom, expect, test } from './helpers.js';

test('page loads and scrolls without script errors', async ({ page }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));

	await page.goto('/');
	await expect(page.locator(SWITCH).first()).toBeAttached();
	await scrollToBottom(page);
	await expect(page.locator(`${SWITCH}:not(.neu)`)).toHaveCount(0);

	expect(errors).toEqual([]);
});

test('donation card opens Stripe in a new tab', async ({ page }) => {
	await page.goto('/');

	const tip = page.locator('.donate a.tip');
	await expect(tip).toHaveText('Trinkgeld hinterlassen');
	await expect(tip).toHaveAttribute('href', /^https:\/\/donate\.stripe\.com\/.+schon-wieder$/);
	await expect(tip).toHaveAttribute('target', '_blank');
	await expect(tip).toHaveAttribute('rel', /noopener/);

	await tip.scrollIntoViewIfNeeded();
	await expect(tip).toBeVisible();
});

test('donation card and footer come after the text', async ({ page }) => {
	await page.goto('/');

	const bottom = (await page.locator('.content').boundingBox())!;
	const donate = (await page.locator('.donate').boundingBox())!;
	const footer = (await page.locator('footer').boundingBox())!;

	expect(donate.y).toBeGreaterThanOrEqual(bottom.y + bottom.height);
	expect(footer.y).toBeGreaterThanOrEqual(donate.y + donate.height);
});
