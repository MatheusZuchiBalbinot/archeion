import { isSafeLink } from '../domain/safeLink/safeLink';

// What a document renderer must never leave behind: anything that runs, embeds or navigates.
const ACTIVE_ELEMENTS = 'script, iframe, frame, frameset, object, embed, applet, base, meta, form, link';
const EVENT_ATTRIBUTE = /^on/i;
// Word heading styles as docx-preview names their classes: "docx_heading2", "docx_ttulo1", "docx_title".
const HEADING_CLASS = /(?:^|\s)docx_(?:heading|t[ií]?tulo|title)(\d?)(?:\s|$)/i;
// Under the dialog's own h2: the document's first level is the h3 level.
const FIRST_HEADING_LEVEL = 3;
const LAST_HEADING_LEVEL = 6;

/**
 * Makes a document drawn by a third-party renderer safe and readable in place: active elements and
 * event attributes go, links keep only http(s) and mailto (opening in a new tab without the
 * referrer; any other link stays text), and paragraphs styled as headings are announced as headings.
 * It changes the DOM it is given: that is its job, on a tree the page has not shown yet.
 */
export function sanitizeRenderedDocument(root: ParentNode): void {
	root.querySelectorAll(ACTIVE_ELEMENTS).forEach((element) => element.remove());
	root.querySelectorAll('*').forEach(removeEventAttributes);
	root.querySelectorAll('a').forEach(restrictLink);
	root.querySelectorAll('p[class]').forEach(markHeading);
}

function removeEventAttributes(element: Element): void {
	const handlers = Array.from(element.attributes).filter((attribute) => EVENT_ATTRIBUTE.test(attribute.name));

	handlers.forEach((attribute) => element.removeAttribute(attribute.name));
}

function restrictLink(link: HTMLAnchorElement): void {
	const href = link.getAttribute('href') ?? '';

	// Anchors inside the document would move the app's own address: they stay text too.
	if (!isSafeLink(href)) {
		link.removeAttribute('href');

		return;
	}

	link.setAttribute('target', '_blank');
	link.setAttribute('rel', 'noopener noreferrer');
}

function markHeading(paragraph: Element): void {
	const match = HEADING_CLASS.exec(paragraph.className);

	if (match === null) {
		return;
	}

	const wordLevel = match[1] === '' || match[1] === undefined ? 1 : Number(match[1]);
	const level = Math.min(LAST_HEADING_LEVEL, FIRST_HEADING_LEVEL + wordLevel - 1);

	paragraph.setAttribute('role', 'heading');
	paragraph.setAttribute('aria-level', String(level));
}
