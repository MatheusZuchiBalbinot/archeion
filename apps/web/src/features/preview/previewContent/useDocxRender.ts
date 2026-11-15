import type * as DocxPreviewModule from 'docx-preview';
import type { Options } from 'docx-preview';
import type * as DomPurifyModule from 'dompurify';
import { useEffect, useState } from 'react';

import { importReader } from '../importReader';
import { sanitizeRenderedDocument } from './sanitizeRenderedDocument';

// 'unavailable': the reader itself did not load, which says nothing about the file.
export type DocxRender =
	| { readonly status: 'loading' }
	| { readonly status: 'damaged' }
	| { readonly status: 'unavailable' }
	| { readonly status: 'ready'; readonly page: string };

type DocxModules = [typeof DocxPreviewModule, typeof DomPurifyModule];

// What docx-preview draws, and what it must not: the HTML a file may embed (altChunk) runs as a
// page of its own, so it is off; comments and tracked changes are drafts, not the document.
const DOCX_OPTIONS: Partial<Options> = {
	className: 'docx',
	inWrapper: true,
	breakPages: true,
	renderHeaders: true,
	renderFooters: true,
	renderFootnotes: true,
	renderEndnotes: true,
	renderComments: false,
	renderChanges: false,
	renderAltChunks: false,
	experimental: false,
	// Images inline: object URLs would stay alive until the tab closes.
	useBase64URL: true,
};

// The frame's page, before the document's own styles: the pages on the app's stage instead of
// docx-preview's grey backdrop, centered, and scrolling sideways on a narrow screen. A file that
// sets no page size or margins (Word always does; generated ones may not) gets a sheet's.
const STAGE_CSS = `
html, body { margin: 0; background: transparent; }
.docx-wrapper { background: transparent; padding: 1.5rem 1rem 0.5rem; align-items: safe center; overflow-x: auto; }
.docx-wrapper > section.docx { box-shadow: 0 2px 10px rgb(0 0 0 / 18%); border-radius: 4px; margin-bottom: 1.5rem; }
.docx-wrapper > section.docx:not([style*="width"]) { width: min(100%, 48rem); }
.docx-wrapper > section.docx:not([style*="padding"]) { padding: 3rem 3.5rem; }
`;

// What the frame's page may load: nothing but what it carries inline. The document's own CSS is
// written by docx-preview from the file's values and cannot be trusted (a font name can close a rule
// and open another), so it never reaches the app's page and fetches nothing from outside.
const FRAME_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";

// A `</style` inside the document's CSS would end its <style> early; `\/` is the same `/` to CSS.
const STYLE_END = /<\/style/gi;

/**
 * Draws a Word file with docx-preview (loaded the first time a .docx opens) into elements outside
 * the page, where nothing loads and no style applies, sanitizes the result (DOMPurify, then
 * `sanitizeRenderedDocument`) and hands it back as the page of a sandboxed frame: the document's
 * CSS and anything it would draw stay inside that frame, under a policy of its own.
 */
export function useDocxRender(bytes: Uint8Array): DocxRender {
	const [render, setRender] = useState<DocxRender>({ status: 'loading' });

	useEffect(() => {
		let isCurrent = true;

		async function draw(): Promise<void> {
			const modules = await importReader(() => Promise.all([import('docx-preview'), import('dompurify')]));

			if (modules === null) {
				if (isCurrent) {
					setRender({ status: 'unavailable' });
				}

				return;
			}

			try {
				const page = await drawDocumentPage(bytes, modules);

				if (isCurrent) {
					setRender({ status: 'ready', page });
				}
			} catch {
				if (isCurrent) {
					setRender({ status: 'damaged' });
				}
			}
		}

		void draw();

		return () => {
			isCurrent = false;
		};
	}, [bytes]);

	return render;
}

async function drawDocumentPage(bytes: Uint8Array, [{ renderAsync }, { default: DOMPurify }]: DocxModules): Promise<string> {
	const documentStyles = document.createElement('div');
	const body = document.createElement('div');

	await renderAsync(bytes.slice(), body, documentStyles, DOCX_OPTIONS);
	// DOMPurify first, the tested net for whatever the renderer let through; then the app's own rules
	// (links leave in a new tab, headings are announced).
	DOMPurify.sanitize(body, { IN_PLACE: true, USE_PROFILES: { html: true, svg: true } });
	sanitizeRenderedDocument(body);

	const documentCss = Array.from(documentStyles.querySelectorAll('style'), (style) => style.textContent ?? '').join('\n');

	return [
		'<!doctype html><html><head><meta charset="utf-8">',
		`<meta http-equiv="Content-Security-Policy" content="${FRAME_POLICY}">`,
		`<style>${STAGE_CSS}</style><style>${documentCss.replace(STYLE_END, '<\\/style')}</style>`,
		`</head><body>${body.innerHTML}</body></html>`,
	].join('');
}
