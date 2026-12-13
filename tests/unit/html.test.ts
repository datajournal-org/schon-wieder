import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { build } from '../../script/build.js';
import {
	ORIGINAL,
	expandedDate,
	languages,
	pathOf,
	publishedDate,
	readStrings,
	urlOf,
} from '../../script/languages.js';

// Checks on the generated HTML that need no browser. Everything that depends on
// rendering, scrolling or clicking is tested with Playwright in tests/*.spec.ts.

const LANGUAGES = languages();

// Complete switch: wrapper, old variant, new variant.
const SWITCH = /<span class="switch"[^>]*><span>([^<]*)<\/span><span>([^<]*)<\/span><\/span>/g;

test('the original stays at the root', () => {
	assert.equal(LANGUAGES[0], 'de');
	assert.equal(pathOf('de'), '');
	assert.equal(urlOf('de'), 'https://datajournal.org/schon-wieder/');
});

test('the latest added section sets the date of the last expansion', () => {
	const text = ['Erweitert am 31.7.2026', 'Hinzugefügt am 12.12.2026', 'Hinzugefügt am 2.5.2026']
		.map((label) => `<section class="added" data-added="${label}"></section>`)
		.join('\n');
	assert.equal(expandedDate(text), '2026-12-12');
	assert.equal(expandedDate('<p></p>'), publishedDate());
	assert.throws(
		() => expandedDate('<section data-added="Neu"></section>'),
		/must end with a date/,
	);
});

for (const lang of LANGUAGES) {
	describe(lang, () => {
		const { html } = build(lang);
		const content = between(html, '<div class="content">', '<section class="donate">');
		const switches = [...content.matchAll(SWITCH)].map(([, alt, neu]) => ({ alt, neu }));

		test('no placeholder is left over', () => {
			assert.doesNotMatch(html, /\{\{|\}\}|<!--\w+-->|\/\*style\*\/|undefined/);
		});

		test('no markup of the source syntax leaks into the text', () => {
			assert.doesNotMatch(content.replace(/<[^>]*>/g, ''), /[[\]$]/);
		});

		test('every switch holds exactly an old and a new variant', () => {
			assert.ok(switches.length > 100);
			// A switch that does not match the pattern is malformed.
			assert.equal(switches.length, content.split('class="switch"').length - 1);
			// One side may be empty, but never both.
			assert.deepEqual(
				switches.filter(({ alt, neu }) => (alt + neu).trim() === ''),
				[],
			);
		});

		test('old variants tell the story of the NSDAP, new ones that of the AfD', () => {
			const alt = switches.map(({ alt }) => alt).join(' ');
			const neu = switches.map(({ neu }) => neu).join(' ');
			assert.match(alt, /NSDAP/);
			assert.doesNotMatch(alt, /AfD/);
			assert.match(neu, /AfD/);
			assert.doesNotMatch(neu, /NSDAP/);
		});

		test('the last switch only exists in the new variant', () => {
			const { alt, neu } = switches.at(-1)!;
			assert.equal(alt, '');
			assert.equal(neu.toLowerCase(), `${readStrings(lang).shareTitle}.`.toLowerCase());
		});

		test('a switch inside a word is glued to the rest of that word', () => {
			const loose = content.replace(/<nobr>.*?<\/nobr>/gs, ' ');
			assert.doesNotMatch(loose, /[\p{L}\p{N}]<span class="switch"/u);
			assert.doesNotMatch(loose, /<\/span><\/span>[\p{L}\p{N}]/u);
		});

		test('text has one headline, one subtitle, chapters and the closing quote', () => {
			assert.equal(content.match(/<h1\b/g)?.length, 1);
			assert.equal(content.match(/<h2\b/g)?.length, 1);
			assert.ok(content.match(/<h3\b/g)!.length > 3);
			assert.equal(content.match(/<blockquote\b/g)?.length, 1);
		});

		test('links in the text point to https targets', () => {
			const links = hrefs(content);
			assert.ok(links.length > 0);
			for (const link of links) assert.match(link, /^https:\/\//);
		});

		test('added sections carry their date', () => {
			const labels = [...content.matchAll(/<section class="added" data-added="(.*?)"/g)];
			assert.ok(labels.length > 0);
			for (const [, label] of labels) assert.match(label, /\d.*\d{4}$/);
		});

		test('head names title, language and social previews', () => {
			const { title, shareTitle, description, ogLocale } = readStrings(lang);
			const preview = 'https://datajournal.org/schon-wieder/preview.png';
			for (const expected of [
				`<html lang="${lang}">`,
				`<title>${title}</title>`,
				'name="viewport" content="width=device-width',
				`<meta name="description" content="${description}" />`,
				`<link rel="canonical" href="${urlOf(lang)}" />`,
				`<meta property="og:url" content="${urlOf(lang)}" />`,
				`<meta property="og:locale" content="${ogLocale}" />`,
				`<meta property="og:title" content="${shareTitle}" />`,
				`<meta property="og:image" content="${preview}" />`,
				`<meta name="twitter:image" content="${preview}" />`,
				'<meta name="twitter:card" content="summary_large_image" />',
			]) {
				assert.ok(html.includes(expected), `missing: ${expected}`);
			}
		});

		test('head lists all languages as alternates', () => {
			const alternates = [...html.matchAll(/rel="alternate" hreflang="(.*?)" href="(.*?)"/g)];
			assert.deepEqual(
				alternates.map(([, code, href]) => [code, href]),
				[...LANGUAGES.map((lang) => [lang, urlOf(lang)]), ['x-default', urlOf(ORIGINAL)]],
			);
		});

		test('language menu leads to every language and marks the current one', () => {
			const menu = between(html, '<nav id="languages"', '</nav>');
			assert.deepEqual(
				hrefs(menu).map((href) => new URL(href, urlOf(lang)).href),
				LANGUAGES.map(urlOf),
			);
			assert.deepEqual(menu.match(/lang="\w+" hreflang="\w+" aria-current="page"/g), [
				`lang="${lang}" hreflang="${lang}" aria-current="page"`,
			]);
			assert.match(html, /popovertarget="languages"[^>]*aria-label="Language"/);
		});

		test('paper texture is referenced relative to the page', () => {
			const [, url] = html.match(/url\("?([^")]*paper\.webp)"?\)/)!;
			assert.equal(new URL(url, urlOf(lang)).href, `${urlOf(ORIGINAL)}paper.webp`);
		});

		test('footer and head name the dates of publication and last expansion', () => {
			const { footerPublished, footerExpanded, footerChanges } = readStrings(lang);
			const footer = between(html, '<footer>', '</footer>')
				.replace(/<[^>]*>/g, '')
				.replace(/\s+/g, ' ');
			assert.ok(footer.includes(`${footerPublished} ${publishedDate()}`));
			assert.ok(footer.includes(`${footerExpanded} ${expandedDate()} (${footerChanges})`));
			assert.ok(html.includes(`"article:published_time" content="${publishedDate()}"`));
			assert.ok(html.includes(`"article:modified_time" content="${expandedDate()}"`));
		});

		test('donation link and footer are complete', () => {
			const tip = html.match(/<a\s+class="tip"[^>]*>/)![0];
			assert.match(tip, /href="https:\/\/donate\.stripe\.com\/.+schon-wieder"/);
			assert.match(tip, /target="_blank"/);
			assert.match(tip, /rel="noopener/);

			const links = hrefs(between(html, '<footer>', '</footer>'));
			for (const href of [
				'https://michael-kreil.de/',
				'https://creativecommons.org/licenses/by/4.0/',
				'https://github.com/datajournal-org/schon-wieder',
				'https://github.com/datajournal-org/schon-wieder/commits/main/template/de.html',
				'https://datajournal.org/impressum',
			]) {
				assert.ok(links.includes(href), `missing: ${href}`);
			}
		});
	});
}

describe('switch syntax in the German text', () => {
	const { html } = build();

	test('$ markers align the variants towards the rest of the word', () => {
		// [Reich/Bunde$]stag — the word continues on the right.
		assert.match(html, /style="text-align: right"><span>Reich<\/span><span>Bunde<\/span>/);
		// [Lenin/Wagenknecht$]-[$Bund/Bündnis] — the word continues on the left.
		assert.match(html, /style="text-align: left"><span>Bund<\/span><span>Bündnis<\/span>/);
		// Without a marker the variants are centered by the stylesheet.
		assert.match(html, /class="switch"><span>historischer<\/span>/);
	});

	test('[Reich/Bunde$]stagswahl stays one word', () => {
		const words = [...html.matchAll(/<nobr>(.*?)<\/nobr>/gs)].map(([, word]) =>
			word.replace(/<[^>]*>/g, ''),
		);
		assert.ok(words.includes('ReichBundestagswahl'));
	});
});

function between(html: string, start: string, end: string): string {
	const from = html.indexOf(start);
	const to = html.indexOf(end, from);
	assert.ok(from >= 0 && to > from, `"${start}" … "${end}" not found`);
	return html.slice(from, to);
}

function hrefs(html: string): string[] {
	return [...html.matchAll(/<a\b[^>]*?\shref="(.*?)"/g)].map(([, href]) => href);
}
