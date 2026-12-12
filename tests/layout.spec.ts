import { ORIGINAL } from '../script/languages.js';
import { PAGES, SWITCH, expect, scrollToBottom, test } from './helpers.js';

// Loading the page takes longer than checking it. These tests therefore load it once per
// language and bundle everything that only looks at it. Soft assertions and named steps
// still report each problem separately.

for (const { lang, path } of PAGES) {
	test.describe(lang, () => {
		test('layout fits at every width', async ({ page }) => {
			await page.goto(path);
			await expect(page.locator(SWITCH).first()).toBeAttached();

			for (const width of [320, 375, 768, 1280]) {
				await page.setViewportSize({ width, height: 600 });
				await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
				// Names the width in the error message.
				const soft = <T>(value: T) => expect.soft(value, `at ${width}px`);

				await test.step(`${width}px: text column fits the viewport`, async () => {
					const box = (await page.locator('.content').boundingBox())!;
					soft(box.x).toBeGreaterThanOrEqual(0);
					soft(box.x + box.width).toBeLessThanOrEqual(width);
					soft(box.width).toBeLessThanOrEqual(600);
					soft(await page.evaluate(() => window.scrollX)).toBe(0);
				});

				await test.step(`${width}px: no switch sticks out of the viewport`, async () => {
					const outside = await page.evaluate((selector) => {
						return [...document.querySelectorAll(selector)]
							.filter((element) => {
								const rect = element.getBoundingClientRect();
								return rect.left < 0 || rect.right > window.innerWidth;
							})
							.map((element) =>
								[...element.children].map((child) => child.textContent).join('/'),
							);
					}, SWITCH);
					soft(outside).toEqual([]);
				});

				await test.step(`${width}px: words with a switch are not broken`, async () => {
					const broken = await page.evaluate(() =>
						[...document.querySelectorAll('.content nobr')]
							.filter((element) => {
								// Every part of the word has to overlap vertically with the first one.
								const rects = [...element.getClientRects()];
								return rects.some(
									(rect) => rect.top >= rects[0].bottom || rect.bottom <= rects[0].top,
								);
							})
							.map((element) => element.textContent),
					);
					soft(broken).toEqual([]);
				});

				await test.step(`${width}px: headline starts at the center line`, async () => {
					const offset = await page.locator('.content h1').evaluate((element) => {
						const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
						return element.getBoundingClientRect().top + lineHeight - window.innerHeight / 2;
					});
					// The first line of the headline sits directly on top of the line.
					soft(Math.abs(offset)).toBeLessThan(2);
				});

				await test.step(`${width}px: top bar does not cover the headline`, async () => {
					const bar = (await page.locator('.top').boundingBox())!;
					const headline = (await page.locator('.content h1').boundingBox())!;
					soft(bar.y).toBe(0);
					soft(bar.x + bar.width).toBeLessThanOrEqual(width);
					soft(bar.y + bar.height).toBeLessThan(headline.y);
				});

				await test.step(`${width}px: donation card and footer follow the text`, async () => {
					const content = (await page.locator('.content').boundingBox())!;
					const donate = (await page.locator('.donate').boundingBox())!;
					const footer = (await page.locator('footer').boundingBox())!;
					soft(donate.y).toBeGreaterThanOrEqual(content.y + content.height);
					soft(footer.y).toBeGreaterThanOrEqual(donate.y + donate.height);
				});
			}
		});

		test('scrolling switches every variant without moving the text', async ({ page }) => {
			const errors: Error[] = [];
			page.on('pageerror', (error) => errors.push(error));
			await page.goto(path);
			await expect(page.locator(SWITCH).first()).toBeAttached();

			// Document coordinates, so the scroll position does not matter.
			const boxes = () =>
				page.evaluate(
					(selector) =>
						[...document.querySelectorAll(selector)].map((element) => {
							const rect = element.getBoundingClientRect();
							return [rect.left, rect.top + window.scrollY, rect.width].map(Math.round);
						}),
					SWITCH,
				);
			const height = () => page.evaluate(() => document.body.scrollHeight);
			// In some languages the article switches as well, the party always comes last.
			const headline = page.locator('.content h1 span.switch').last();

			await test.step('nothing is switched before the first scroll', async () => {
				await expect.soft(page.locator(`${SWITCH}.neu`)).toHaveCount(0);
				await expect.soft(headline.locator('> span').first()).toContainText('NSDAP');
				await expect.soft(headline.locator('> span').last()).toContainText('AfD');
			});

			await test.step('both variants of a switch share the same line', async () => {
				const apart = await page.evaluate(
					(selector) =>
						[...document.querySelectorAll(selector)].filter((element) => {
							const [alt, neu] = [...element.children].map((child) =>
								child.getBoundingClientRect(),
							);
							return (
								Math.abs(alt.top - neu.top) > 1 || Math.abs(alt.height - neu.height) > 1
							);
						}).length,
					SWITCH,
				);
				expect.soft(apart).toBe(0);
			});

			const before = { boxes: await boxes(), height: await height() };
			await scrollToBottom(page);

			await test.step('everything is switched at the bottom', async () => {
				await expect(page.locator(`${SWITCH}:not(.neu)`)).toHaveCount(0);
			});

			await test.step('the text has not moved', async () => {
				expect.soft(await boxes()).toEqual(before.boxes);
				expect.soft(await height()).toBe(before.height);
			});

			await test.step('no script errors', async () => {
				expect.soft(errors).toEqual([]);
			});
		});
	});
}

test('switches, added sections and donation button are styled', async ({ page }) => {
	await page.goto(PAGES.find(({ lang }) => lang === ORIGINAL)!.path);
	const first = (text: string) => page.locator(SWITCH).filter({ hasText: text }).first();

	await test.step('variants are aligned towards the rest of the word', async () => {
		// [Reich/Bunde$]stag — the word continues on the right.
		await expect.soft(first('Reich')).toHaveCSS('text-align', 'right');
		// [Lenin/Wagenknecht$]-[$Bund/Bündnis] — the word continues on the left.
		await expect.soft(first('Bündnis')).toHaveCSS('text-align', 'left');
		// Without a marker the variants are centered.
		await expect.soft(first('historischer')).toHaveCSS('text-align', 'center');
	});

	await test.step('added sections show their date', async () => {
		const labels = await page
			.locator('.content section.added')
			.evaluateAll((sections) =>
				sections.map((section) => [
					getComputedStyle(section, '::before').content,
					`"${section.getAttribute('data-added')}"`,
				]),
			);
		expect.soft(labels.length).toBeGreaterThan(0);
		for (const [shown, expected] of labels) expect.soft(shown).toBe(expected);
	});

	await test.step('donation button is visible', async () => {
		const tip = page.locator('.donate a.tip');
		await tip.scrollIntoViewIfNeeded();
		await expect.soft(tip).toBeVisible();
	});
});
