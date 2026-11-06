import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EventBus, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { FIND_DIRECTION, PERCENT } from '@/constants/archeion';

import type { PdfViewerModule } from '../usePdfDocument/usePdfDocument';

export type PdfMatches = { readonly current: number; readonly total: number };

export type PdfViewerControls = {
	readonly pageNumber: number;
	readonly pageCount: number;
	// Percent of the page's own size.
	readonly zoom: number;
	readonly matches: PdfMatches;
	readonly zoomIn: () => void;
	readonly zoomOut: () => void;
	readonly fitWidth: () => void;
	readonly find: (query: string, direction: FindDirection) => void;
};

export type FindDirection = 'first' | 'next' | 'previous';

export type PdfViewerInput = {
	readonly containerRef: RefObject<HTMLDivElement | null>;
	readonly document: PDFDocumentProxy;
	readonly module: PdfViewerModule;
};

const ZOOM_STEP = 1.25;
const MIN_SCALE = 0.25;
const MAX_SCALE = 5;
const NO_MATCHES: PdfMatches = { current: 0, total: 0 };

/**
 * pdf.js's own viewer in the container: pages drawn as they scroll in, with their text layer (so
 * text selects, copies and is read aloud), links, zoom and search. Links leave in a new tab without
 * the referrer, and the document's scripts never run (no scripting manager is given).
 */
export function usePdfViewer({ containerRef, document, module }: PdfViewerInput): PdfViewerControls {
	const viewerRef = useRef<PDFViewer | null>(null);
	const eventBusRef = useRef<EventBus | null>(null);
	const [pageNumber, setPageNumber] = useState(1);
	const [zoom, setZoom] = useState(PERCENT);
	const [matches, setMatches] = useState<PdfMatches>(NO_MATCHES);

	useEffect(() => {
		const container = containerRef.current;

		if (container === null) {
			return;
		}

		const { EventBus, LinkTarget, PDFFindController, PDFLinkService, PDFViewer } = module.viewer;
		const eventBus = new EventBus();
		const linkService = new PDFLinkService({ eventBus, externalLinkTarget: LinkTarget.BLANK, externalLinkRel: 'noopener noreferrer nofollow' });
		const findController = new PDFFindController({ eventBus, linkService });
		// Links, but no form fields: a preview is for reading.
		const viewer = new PDFViewer({ container, eventBus, linkService, findController, annotationMode: module.pdfjs.AnnotationMode.ENABLE });

		// "auto" fits the page's width up to 125%, as Firefox opens a PDF: a large screen does not
		// blow the text up.
		function handlePagesInit(): void {
			viewer.currentScaleValue = 'auto';
		}

		function handlePageChanging({ pageNumber: current }: { pageNumber: number }): void {
			setPageNumber(current);
		}

		function handleScaleChanging({ scale }: { scale: number }): void {
			setZoom(Math.round(scale * PERCENT));
		}

		function handleMatchesCount({ matchesCount }: { matchesCount: PdfMatches }): void {
			setMatches(matchesCount);
		}

		linkService.setViewer(viewer);
		eventBus.on('pagesinit', handlePagesInit);
		eventBus.on('pagechanging', handlePageChanging);
		eventBus.on('scalechanging', handleScaleChanging);
		eventBus.on('updatefindmatchescount', handleMatchesCount);
		eventBus.on('updatefindcontrolstate', handleMatchesCount);
		viewer.setDocument(document);
		linkService.setDocument(document);
		findController.setDocument(document);
		viewerRef.current = viewer;
		eventBusRef.current = eventBus;

		return () => {
			eventBus.off('pagesinit', handlePagesInit);
			eventBus.off('pagechanging', handlePageChanging);
			eventBus.off('scalechanging', handleScaleChanging);
			eventBus.off('updatefindmatchescount', handleMatchesCount);
			eventBus.off('updatefindcontrolstate', handleMatchesCount);
			// Drops the pages it drew: a viewer set up again on the same box (React's double effect in
			// development, the next file) would otherwise draw its pages under the old ones.
			viewer.setDocument(null);
			linkService.setDocument(null);
			viewerRef.current = null;
			eventBusRef.current = null;
		};
	}, [containerRef, document, module]);

	function setScale(next: number): void {
		const viewer = viewerRef.current;

		if (viewer === null) {
			return;
		}

		viewer.currentScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
	}

	// Stable: the reader runs the search from an effect that depends on it.
	const find = useCallback((query: string, direction: FindDirection): void => {
		const type = direction === FIND_DIRECTION.first ? '' : 'again';

		if (query === '') {
			setMatches(NO_MATCHES);
		}

		eventBusRef.current?.dispatch('find', {
			source: null,
			type,
			query,
			caseSensitive: false,
			entireWord: false,
			highlightAll: true,
			findPrevious: direction === FIND_DIRECTION.previous,
			matchDiacritics: false,
		});
	}, []);

	function zoomIn(): void {
		setScale((viewerRef.current?.currentScale ?? 1) * ZOOM_STEP);
	}

	function zoomOut(): void {
		setScale((viewerRef.current?.currentScale ?? 1) / ZOOM_STEP);
	}

	function fitWidth(): void {
		if (viewerRef.current === null) {
			return;
		}

		viewerRef.current.currentScaleValue = 'page-width';
	}

	return { pageNumber, pageCount: document.numPages, zoom, matches, zoomIn, zoomOut, fitWidth, find };
}
