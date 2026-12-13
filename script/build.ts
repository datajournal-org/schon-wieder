import * as sass from 'sass';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeHtmlMarkdown } from 'node-html-markdown';
import {
	ORIGINAL,
	docsDir,
	expandedDate,
	isOutdated,
	languages,
	pathOf,
	publishedDate,
	readStrings,
	readText,
	sourceHash,
	templateDir,
	urlOf,
} from './languages.js';

const SWITCH = /\[(.*?)\/(.*?)\]/gs;

export function build(lang: string = ORIGINAL): { alt: string; neu: string; html: string } {
	const content = readText(lang);
	const strings = readStrings(lang);
	// Weg zurück ins Projektverzeichnis, dort liegen paper.webp und das Original.
	const base = lang === ORIGINAL ? '' : '../';
	const linkTo = (target: string) => base + pathOf(target) || './';
	let { alt, neu, html } = generateContent(content);

	alt = NodeHtmlMarkdown.translate(alt);
	neu = NodeHtmlMarkdown.translate(neu);

	const style = sass.compile(join(templateDir, 'main.scss'), {
		style: 'expanded',
		charset: false,
	}).css;

	let template = readFileSync(join(templateDir, 'template.html'), 'utf8');
	template = blockReplace(template, '/*style*/', style);
	template = blockReplace(template, '<!--alternates-->', buildAlternates());
	template = blockReplace(template, '<!--notice-->', buildNotice());
	template = blockReplace(template, '<!--languages-->', buildLanguages());
	template = blockReplace(template, '<!--translation-->', buildTranslationInfo());
	template = fillPlaceholders(template);
	// Der Text kommt zuletzt, damit darin nichts ersetzt wird.
	html = blockReplace(template, '<!--content-->', html);
	return { alt, neu, html };

	function fillPlaceholders(template: string): string {
		const values: Record<string, unknown> = {
			...strings,
			lang,
			base,
			url: urlOf(lang),
			published: publishedDate(),
			expanded: expandedDate(),
		};
		return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
			const value = values[key];
			if (typeof value !== 'string')
				throw new Error(`template/${lang}.json: "${key}" is missing`);
			return value;
		});
	}

	function buildAlternates(): string {
		return [...languages().map((lang) => [lang, lang]), ['x-default', ORIGINAL]]
			.map(([code, lang]) => `<link rel="alternate" hreflang="${code}" href="${urlOf(lang)}" />`)
			.join('\n');
	}

	function buildNotice(): string {
		const { translation } = strings;
		if (!translation) return '';
		const outdated = isOutdated(lang) ? ` ${translation.outdated}` : '';
		const notice = translation.notice.replace(
			/\[(.+?)\]/,
			(_, text: string) => `<a href="${linkTo(ORIGINAL)}" hreflang="${ORIGINAL}">${text}</a>`,
		);
		return `<p class="notice">${notice}${outdated}</p>`;
	}

	function buildLanguages(): string {
		return languages()
			.map((target) => {
				const current = target === lang ? ' aria-current="page"' : '';
				const { name } = readStrings(target);
				return `<a href="${linkTo(target)}" lang="${target}" hreflang="${target}"${current}>${name}</a>`;
			})
			.join('\n');
	}

	function buildTranslationInfo(): string {
		const { translation } = strings;
		if (!translation) return '';
		const { footerLabel, footerText, date, report } = translation;
		const issues = 'https://github.com/datajournal-org/schon-wieder/issues';
		return `<dt>${footerLabel}</dt>\n<dd>${footerText} (${date}) – <a href="${issues}">${report}</a></dd>`;
	}

	function generateContent(content: string): { alt: string; neu: string; html: string } {
		return { ...flatten(content), html: buildHtml() };

		function buildHtml(): string {
			const spans: string[] = [];

			// Erst Platzhalter einsetzen. Sie enthalten keinen Leerraum, damit die
			// Wortgrenzen des Quelltexts erhalten bleiben.
			const marked = content.replace(SWITCH, (_, alt: string, neu: string) => {
				alt = alt.trim();
				neu = neu.trim();

				let style = '';
				if (alt.startsWith('$')) {
					style = ' style="text-align: left"';
				} else if (neu.endsWith('$')) {
					style = ' style="text-align: right"';
				}

				spans.push(
					`<span class="switch"${style}><span>${clean(alt)}</span><span>${clean(neu)}</span></span>`,
				);
				return `\uE000${spans.length - 1}\uE001`;
			});

			// .switch ist inline-grid und damit ein atomarer Kasten — Browser dürfen
			// unmittelbar davor und dahinter umbrechen. Aus "[Reich/Bunde$]stag" würde
			// sonst "Reich" / "stag". Jedes Wort, das einen Umschalter enthält, kommt
			// deshalb in ein <nobr>: auch bei Ziffern ("3[$7,2/2,8]") und bei zwei
			// Klammern in Folge ("[Lenin/Wagenknecht$]-[$Bund/Bündnis]").
			//
			// Wortgrenze ist Leerraum, eine Tag-Grenze, "&" oder ein Bindestrich.
			// "&" bleibt draußen, damit &shy; eine Trennstelle bleibt. Der Bindestrich
			// wird noch mitgenommen, danach endet der Block — so hängt "Wagenknecht-"
			// zusammen, "Bündnis" darf aber in die nächste Zeile rutschen.
			const glued = marked.replace(/[^\s<>&-]*\uE000\d+\uE001[^\s<>&-]*-?/g, (word) =>
				// Ein allein stehender Umschalter braucht keine Klammer drumherum.
				/^\uE000\d+\uE001$/.test(word) ? word : `<nobr>${word}</nobr>`,
			);

			return glued.replace(/\uE000(\d+)\uE001/g, (_, index: string) => spans[Number(index)]);
		}
	}

	function blockReplace(content: string, find: string, replace: string): string {
		const parts = content.split(find);
		if (parts.length !== 2) throw new Error(`"${find}" must be exactly once in the content`);
		const indent = parts[0].match(/[ \t]*$/)![0];
		replace = replace.replace(/\n/gm, `\n${indent}`);
		return parts.join(replace);
	}
}

function clean(text: string): string {
	return text.replace(/^\$+|\$+$/g, '');
}

/** Löst die Umschalter auf: einmal als Text über die NSDAP, einmal als Text über die AfD. */
export function flatten(content: string): { alt: string; neu: string } {
	return {
		alt: content.replace(SWITCH, (_, alt: string) => clean(alt.trim())),
		neu: content.replace(SWITCH, (_, __, neu: string) => clean(neu.trim())),
	};
}

// Nur ausführen, wenn die Datei direkt gestartet wurde — dev.ts importiert
// build() und darf dabei nichts schreiben.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
	for (const lang of languages()) {
		const { alt, neu, html } = build(lang);
		const dir = join(docsDir, pathOf(lang));
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, 'index.html'), html, 'utf8');

		if (process.argv.includes('alt')) {
			writeFileSync(join(dir, 'alt.md'), alt, 'utf8');
			writeFileSync(join(dir, 'neu.md'), neu, 'utf8');
		}

		if (isOutdated(lang)) {
			console.warn(
				`template/${lang}.html is older than the German text. After updating it, set "source" to "${sourceHash()}" in template/${lang}.json.`,
			);
		}
	}
}
