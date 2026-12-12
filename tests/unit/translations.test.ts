import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { build, flatten } from '../../script/build.js';
import { ORIGINAL, isOutdated, languages, readStrings, readText } from '../../script/languages.js';

test('the original carries no translation notice', () => {
	assert.doesNotMatch(build(ORIGINAL).html, /class="notice"/);
});

for (const lang of languages().filter((lang) => lang !== ORIGINAL)) {
	describe(lang, () => {
		test('notice links to the original', () => {
			const { html } = build(lang);
			const notice = html.match(/<p class="notice">(.*?)<\/p>/s)![1];
			assert.match(notice, /<a href="\.\.\/" hreflang="de">/);
			assert.ok(
				notice
					.replace(/<[^>]*>/g, '')
					.startsWith(readStrings(lang).translation!.notice.replace(/[[\]]/g, '')),
			);
		});

		test('notice says so if, and only if, the German text is newer', () => {
			const { outdated } = readStrings(lang).translation!;
			assert.equal(build(lang).html.includes(outdated), isOutdated(lang));
		});

		// An outdated translation is announced on the page. It must not keep changes to
		// the German text from being published, so these comparisons are skipped then.
		const skip = isOutdated(lang) && 'translation is outdated';
		describe('compared with the German text', { skip }, () => {
			test('has the same structure', () => {
				const tags = (lang: string) => blocks(readText(lang)).map(({ tag }) => tag);
				assert.deepEqual(tags(lang), tags(ORIGINAL));
			});

			for (const variant of ['alt', 'neu'] as const) {
				test(`has the same numbers in every paragraph (${variant})`, () => {
					const numbers = (lang: string) =>
						blocks(flatten(readText(lang))[variant]).map(({ text }) =>
							(text.match(/\d+(?:[.,]\d+)?/g) ?? [])
								.map((number) => number.replace(',', '.'))
								.sort(),
						);
					assert.deepEqual(numbers(lang), numbers(ORIGINAL));
				});
			}

			test('links to the same pages', () => {
				const links = (lang: string) =>
					[...readText(lang).matchAll(/href="(.*?)"/g)].map((match) => match[1]);
				assert.deepEqual(links(lang), links(ORIGINAL));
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
