import { PAGES, SWITCH, scrollToBottom, expect, test } from './helpers.js';

for (const { lang, path } of PAGES) {
	test.describe(lang, () => {
		test.beforeEach(async ({ page }) => {
			await page.goto(path);
			await expect(page.locator(SWITCH).first()).toBeAttached();
		});

		test('headline reads NSDAP first and AfD after scrolling', async ({ page }) => {
			// In some languages the article switches as well, the party always comes last.
			const span = page.locator(`.content h1 ${SWITCH.replace('.content ', '')}`).last();

			await expect(span.locator('> span').first()).toContainText('NSDAP');
			await expect(span.locator('> span').last()).toContainText('AfD');
			await expect(span).not.toHaveClass(/neu/);

			await scrollToBottom(page);
			await expect(span).toHaveClass(/neu/);
		});
	});
}

test.describe('German text', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/');
		await expect(page.locator(SWITCH).first()).toBeAttached();
	});

	test('$ markers align the variants towards the rest of the word', async ({ page }) => {
		// [Reich/Bunde$]stag — the word continues on the right.
		const right = page.locator(SWITCH).filter({ hasText: 'Reich' }).first();
		await expect(right).toHaveCSS('text-align', 'right');

		// [Lenin/Wagenknecht$]-[$Bund/Bündnis] — the word continues on the left.
		const left = page.locator(SWITCH).filter({ hasText: 'Bündnis' }).first();
		await expect(left).toHaveCSS('text-align', 'left');

		// Without a marker the variants are centered.
		const center = page.locator(SWITCH).filter({ hasText: 'historischer' }).first();
		await expect(center).toHaveCSS('text-align', 'center');
	});

	test('added sections are labelled with their date', async ({ page }) => {
		const sections = page.locator('.content section.added');

		expect(await sections.count()).toBeGreaterThan(0);
		for (const section of await sections.all()) {
			await expect(section).toHaveAttribute('data-added', /\d{1,2}\.\d{1,2}\.\d{4}/);
			const label = await section.evaluate(
				(element) => getComputedStyle(element, '::before').content,
			);
			expect(label).toBe(`"${await section.getAttribute('data-added')}"`);
		}
	});
});
