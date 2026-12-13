import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const templateDir = join(import.meta.dirname, '..', 'template');
export const docsDir = join(import.meta.dirname, '..', 'docs');

const SITE_URL = 'https://datajournal.org/schon-wieder/';

/** Das Original. Es liegt im Wurzelverzeichnis, damit seine URL unverändert bleibt. */
export const ORIGINAL = 'de';

// Reihenfolge im Sprachmenü. Eine Sprache erscheint erst, wenn es sowohl den Text
// (template/<lang>.html) als auch die Oberflächentexte (template/<lang>.json) gibt.
const ORDER = [ORIGINAL, 'en', 'fr', 'it', 'pl', 'da'];

export interface Translation {
	/** Tag der Übersetzung, JJJJ-MM-TT. */
	date: string;
	/** sourceHash() des deutschen Texts, der übersetzt wurde. */
	source: string;
	/** Der Teil in eckigen Klammern wird zum Link auf das Original. */
	notice: string;
	outdated: string;
	footerLabel: string;
	footerText: string;
	report: string;
}

export interface Strings {
	name: string;
	ogLocale: string;
	title: string;
	shareTitle: string;
	description: string;
	donateText: string;
	donateButton: string;
	footerPublished: string;
	footerExpanded: string;
	footerChanges: string;
	footerAuthor: string;
	footerLicense: string;
	footerViews: string;
	imprint: string;
	/** Fehlt nur beim Original. */
	translation?: Translation;
}

export function languages(): string[] {
	return ORDER.filter((lang) =>
		['html', 'json'].every((type) => existsSync(join(templateDir, `${lang}.${type}`))),
	);
}

export function readText(lang: string): string {
	return readFileSync(join(templateDir, `${lang}.html`), 'utf8');
}

export function readStrings(lang: string): Strings {
	const strings: Strings = JSON.parse(readFileSync(join(templateDir, `${lang}.json`), 'utf8'));
	// Ohne diese Angaben ginge eine Übersetzung ohne Hinweis online.
	if (lang !== ORIGINAL && !/\[.+\]/.test(strings.translation?.notice ?? '')) {
		throw new Error(`template/${lang}.json: "translation.notice" needs a [link] to the original`);
	}
	return strings;
}

/** Kennung des deutschen Texts. Reine Umformatierungen ändern sie nicht. */
export function sourceHash(): string {
	const text = readText(ORIGINAL).replace(/\s+/g, ' ').trim();
	return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

/** Wurde der deutsche Text seit der Übersetzung geändert? */
export function isOutdated(lang: string): boolean {
	const { translation } = readStrings(lang);
	return translation !== undefined && translation.source !== sourceHash();
}

/** Tag der Erstveröffentlichung, JJJJ-MM-TT. */
export function publishedDate(): string {
	return JSON.parse(readFileSync(join(docsDir, 'meta.json'), 'utf8')).published;
}

/** Tag der jüngsten Ergänzung laut den data-added-Vermerken im deutschen Text, JJJJ-MM-TT. */
export function expandedDate(text: string = readText(ORIGINAL)): string {
	const dates = [...text.matchAll(/data-added="(.*?)"/g)].map(([, label]) => {
		const date = label.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
		if (!date) throw new Error(`data-added="${label}" must end with a date like 31.7.2026`);
		const [, day, month, year] = date;
		return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
	});
	// JJJJ-MM-TT sortiert sich als Text in zeitlicher Reihenfolge.
	return dates.sort().at(-1) ?? publishedDate();
}

/** Pfad relativ zum Projektverzeichnis: '' für das Original, sonst z.B. 'en/'. */
export function pathOf(lang: string): string {
	return lang === ORIGINAL ? '' : `${lang}/`;
}

export function urlOf(lang: string): string {
	return SITE_URL + pathOf(lang);
}
