import type { Options } from 'docx-preview';
import { useEffect, useState, type RefObject } from 'react';

import { sanitizeRenderedDocument } from './sanitizeRenderedDocument';

export type DocxRender = 'loading' | 'damaged' | 'ready';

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

// Inside the shadow root, after the document's own styles: the pages on the app's stage instead of
// docx-preview's grey backdrop, centered, and scrolling sideways on a narrow screen. A file that
// sets no page size or margins (Word always does; generated ones may not) gets a sheet's.
const STAGE_CSS = `
.docx-wrapper { background: transparent; padding: 1.5rem 1rem 0.5rem; align-items: safe center; overflow-x: auto; }
.docx-wrapper > section.docx { box-shadow: 0 2px 10px rgb(0 0 0 / 18%); border-radius: 4px; margin-bottom: 1.5rem; }
.docx-wrapper > section.docx:not([style*="width"]) { width: min(100%, 48rem); }
.docx-wrapper > section.docx:not([style*="padding"]) { padding: 3rem 3.5rem; }
`;

/**
 * Draws a Word file inside the host's shadow root with docx-preview (loaded the first time a .docx
 * opens), then sanitizes the result (DOMPurify, then `sanitizeRenderedDocument`) before showing it. The shadow root keeps the document's CSS
 * from touching the app, and the app's from bending the document.
 */
export function useDocxRender(hostRef: RefObject<HTMLDivElement | null>, bytes: Uint8Array): DocxRender {
	const [status, setStatus] = useState<DocxRender>('loading');

	useEffect(() => {
		const host = hostRef.current;

		if (host === null) {
			return;
		}

		let isCurrent = true;
		const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
		const documentStyles = document.createElement('div');
		const body = document.createElement('div');
		const stageStyles = document.createElement('style');

		stageStyles.textContent = STAGE_CSS;
		root.replaceChildren(documentStyles, stageStyles, body);

		async function draw(): Promise<void> {
			try {
				const [{ renderAsync }, { default: DOMPurify }] = await Promise.all([import('docx-preview'), import('dompurify')]);

				await renderAsync(bytes.slice(), body, documentStyles, DOCX_OPTIONS);
				// DOMPurify first, the tested net for whatever the renderer let through; then the app's
				// own rules (links leave in a new tab, headings are announced).
				DOMPurify.sanitize(body, { IN_PLACE: true, USE_PROFILES: { html: true, svg: true } });
				sanitizeRenderedDocument(body);

				if (isCurrent) {
					setStatus('ready');
				}
			} catch {
				if (isCurrent) {
					setStatus('damaged');
				}
			}
		}

		void draw();

		return () => {
			isCurrent = false;
			root.replaceChildren();
		};
	}, [hostRef, bytes]);

	return status;
}
