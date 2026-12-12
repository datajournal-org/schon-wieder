import { test as base, type Locator, type Page } from '@playwright/test';
import { languages, pathOf } from '../script/languages.js';

export { expect } from '@playwright/test';

interface Asset {
	status: number;
	contentType: string;
	body: Buffer;
}

// Every test starts with an empty browser cache, so without this each page load would
// fetch the stylesheet and the icons from the live site again. Lives as long as the
// worker process.
const assets = new Map<string, Promise<Asset>>();

async function fetchAsset(url: string): Promise<Asset> {
	const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
	return {
		status: response.status,
		contentType: response.headers.get('content-type') ?? '',
		body: Buffer.from(await response.arrayBuffer()),
	};
}

export const test = base.extend({
	context: async ({ context }, use) => {
		await context.route('https://datajournal.org/assets/**', async (route) => {
			const url = route.request().url();
			if (!assets.has(url)) assets.set(url, fetchAsset(url));
			try {
				await route.fulfill(await assets.get(url)!);
			} catch {
				// Site not reachable: the page has to work without these files as well.
				await route.abort().catch(() => {});
			}
		});
		await use(context);
	},
});

/** Every published language with its path on the dev server. */
export const PAGES = languages().map((lang) => ({ lang, path: `/${pathOf(lang)}` }));

export const SWITCH = '.content span.switch';

/**
 * Scrolls so that the vertical center of `target` ends up `offset` pixels below
 * the viewport center (negative values put it above).
 */
export async function scrollToCenter(target: Locator, offset = 0): Promise<void> {
	await target.evaluate((element, offset) => {
		const rect = element.getBoundingClientRect();
		window.scrollBy(0, rect.top + rect.height / 2 - window.innerHeight / 2 - offset);
	}, offset);
}

export async function scrollToBottom(page: Page): Promise<void> {
	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
}

export async function scrollToTop(page: Page): Promise<void> {
	await page.evaluate(() => window.scrollTo(0, 0));
}

export function stage(page: Page): Promise<number> {
	return page.evaluate(() =>
		Number(getComputedStyle(document.documentElement).getPropertyValue('--stage')),
	);
}
