import { test, expect } from '@playwright/test';
import { build, flatten } from '../script/build.js';
import { ORIGINAL, isOutdated, readStrings, readText, urlOf } from '../script/languages.js';
import { PAGES } from './helpers.js';

const TRANSLATIONS = PAGES.filter(({ lang }) => lang !== ORIGINAL);

test('the original stays at the root', () => {
	expect(PAGES[0]).toEqual({ lang: 'de', path: '/' });
	expect(urlOf('de')).toBe('https://datajournal.org/schon-wieder/');
});

for (const { lang, path } of PAGES) {
	test.describe(lang, () => {
		test('head names language, canonical URL and all alternates', async ({ page }) => {
			await page.goto(path);

			await expect(page.locator('html')).toHaveAttribute('lang', lang);
			await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', urlOf(lang));
			await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
				'content',
				urlOf(lang),
			);

			const alternates = await page
				.locator('link[rel=alternate]')
				.evaluateAll((links) =>
					links.map((link) => [link.getAttribute('hreflang'), link.getAttribute('href')]),
				);
			expect(alternates).toEqual([
				...PAGES.map(({ lang }) => [lang, urlOf(lang)]),
				['x-default', urlOf(ORIGINAL)],
			]);
		});

		test('no placeholder is left over', async ({ request }) => {
			const html = await (await request.get(path)).text();
			expect(html).not.toMatch(/\{\{|\}\}|<!--\w+-->|undefined/);
		});

		test('paper texture is found from here', async ({ page }) => {
			const response = page.waitForResponse((response) => response.url().endsWith('paper.webp'));
			await page.goto(path);
			expect((await response).status()).toBe(200);
		});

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

test('the original carries no translation notice', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('.notice')).toHaveCount(0);
});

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

		test('notice says so if, and only if, the German text is newer', () => {
			const { outdated } = readStrings(lang).translation!;
			expect(build(lang).html.includes(outdated)).toBe(isOutdated(lang));
		});

		// An outdated translation is announced on the page. It must not keep changes to
		// the German text from being published, so these comparisons are skipped then.
		test.describe('compared with the German text', () => {
			test.skip(isOutdated(lang), 'translation is outdated');

			test('has the same structure', () => {
				expect(blocks(readText(lang)).map(({ tag }) => tag)).toEqual(
					blocks(readText(ORIGINAL)).map(({ tag }) => tag),
				);
			});

			for (const variant of ['alt', 'neu'] as const) {
				test(`has the same numbers in every paragraph (${variant})`, () => {
					const numbers = (lang: string) =>
						blocks(flatten(readText(lang))[variant]).map(({ text }) =>
							(text.match(/\d+(?:[.,]\d+)?/g) ?? [])
								.map((number) => number.replace(',', '.'))
								.sort(),
						);
					expect(numbers(lang)).toEqual(numbers(ORIGINAL));
				});
			}

			test('links to the same pages', () => {
				const links = (lang: string) =>
					[...readText(lang).matchAll(/href="(.*?)"/g)].map((match) => match[1]);
				expect(links(lang)).toEqual(links(ORIGINAL));
			});
		});
	});
}

/** Headings, paragraphs and quotes in order, without markup. */
function blocks(html: string): { tag: string; text: string }[] {
	return [...html.matchAll(/<(h[1-6]|p|blockquote)\b[^>]*>(.*?)<\/\1>/gs)].map(
		([, tag, text]) => ({ tag, text: text.replace(/<[^>]*>/g, ' ') }),
	);
}
