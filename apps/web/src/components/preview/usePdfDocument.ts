import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useState } from 'react';

import type * as PdfViewerModuleNamespace from './pdfViewerModule';

export type PdfViewerModule = typeof PdfViewerModuleNamespace;

export type PdfDocument = { status: 'loading' } | { status: 'damaged' } | { status: 'ready'; document: PDFDocumentProxy; module: PdfViewerModule };

/**
 * The PDF in these bytes, read by pdf.js (loaded the first time a PDF opens): a file it cannot read
 * (damaged, or not a PDF at all) comes out as 'damaged', for the preview to say so and offer the
 * download.
 */
export function usePdfDocument(bytes: Uint8Array): PdfDocument {
	const [state, setState] = useState<PdfDocument>({ status: 'loading' });

	useEffect(() => {
		let isCurrent = true;
		let destroyTask: (() => void) | null = null;

		async function load(): Promise<void> {
			try {
				const module = await import('./pdfViewerModule');
				// pdf.js takes ownership of the buffer it gets: a copy keeps the cached bytes whole.
				const task = module.pdfjs.getDocument({ data: bytes.slice() });

				destroyTask = () => void task.destroy();

				const document = await task.promise;

				if (isCurrent) {
					setState({ status: 'ready', document, module });
				}
			} catch {
				if (isCurrent) {
					setState({ status: 'damaged' });
				}
			}
		}

		void load();

		return () => {
			isCurrent = false;
			destroyTask?.();
		};
	}, [bytes]);

	return state;
}
