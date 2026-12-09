import { ChevronDown, ChevronUp, Maximize2, Search, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import { ICON_SIZE, KEY } from '@/constants/archeion';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import filterFieldStyles from '@/styles/modules/filterField.module.css';

import type { PdfViewerModule } from '../usePdfDocument/usePdfDocument';
import styles from './PdfReader.module.css';
import { usePdfViewer } from './usePdfViewer';

type PdfReaderProps = {
	readonly document: PDFDocumentProxy;
	readonly module: PdfViewerModule;
};

const SEARCH_DELAY_MS = 300;

export default function PdfReader({ document, module }: PdfReaderProps): ReactElement {
	const { t } = useTranslation();
	const searchId = useId();
	const containerRef = useRef<HTMLDivElement>(null);
	const pdf = usePdfViewer({ containerRef, document, module });
	const [query, setQuery] = useState('');
	const settledQuery = useDebouncedValue(query.trim(), SEARCH_DELAY_MS);
	const { find } = pdf;
	const hasMatches = pdf.matches.total > 0;

	// The search runs once typing pauses; Enter and the arrows step through what it found.
	useEffect(() => {
		find(settledQuery, 'first');
	}, [find, settledQuery]);

	function handleQueryChange(event: ChangeEvent<HTMLInputElement>): void {
		setQuery(event.target.value);
	}

	function handleQueryKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
		if (event.key !== KEY.enter) {
			return;
		}

		event.preventDefault();
		find(query.trim(), event.shiftKey ? 'previous' : 'next');
	}

	return (
		<div className={styles.pdfReader}>
			<div className={styles.pdfToolbar}>
				<p className={styles.pdfPageStatus} aria-live="polite">
					{t('preview.page', { page: pdf.pageNumber, count: pdf.pageCount })}
				</p>
				<div className={styles.pdfZoom}>
					<IconButton label={t('preview.zoomOut')} icon={ZoomOut} onClick={pdf.zoomOut} />
					<span className={styles.pdfZoomValue}>{t('preview.zoom', { percent: pdf.zoom })}</span>
					<IconButton label={t('preview.zoomIn')} icon={ZoomIn} onClick={pdf.zoomIn} />
					<IconButton label={t('preview.fitWidth')} icon={Maximize2} onClick={pdf.fitWidth} />
				</div>
				<div className={styles.pdfSearch} role="search">
					<div className="filter-field">
						<label htmlFor={searchId} className={filterFieldStyles.filterFieldLabel}>
							<Search size={ICON_SIZE.md} aria-hidden="true" />
							<span>{t('preview.searchLabel')}</span>
						</label>
						<input
							id={searchId}
							type="search"
							value={query}
							autoComplete="off"
							onChange={handleQueryChange}
							onKeyDown={handleQueryKeyDown}
						/>
					</div>
					{settledQuery !== '' && (
						<span className={styles.pdfSearchCount} role="status">
							{hasMatches
								? t('preview.matches', { current: pdf.matches.current, total: pdf.matches.total })
								: t('preview.noMatches')}
						</span>
					)}
					<IconButton
						label={t('preview.previousMatch')}
						icon={ChevronUp}
						isDisabled={!hasMatches}
						onClick={() => find(query.trim(), 'previous')}
					/>
					<IconButton
						label={t('preview.nextMatch')}
						icon={ChevronDown}
						isDisabled={!hasMatches}
						onClick={() => find(query.trim(), 'next')}
					/>
				</div>
			</div>
			<div className={styles.pdfStage}>
				{/* pdf.js needs its container absolutely placed, with the pages' box as its child. */}
				<div
					ref={containerRef}
					className={styles.pdfContainer}
					// oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the pages scroll in this box: it takes focus so the keyboard alone can scroll them.
					tabIndex={0}
					role="region"
					aria-label={t('preview.pdfPages')}
				>
					<div className="pdfViewer" />
				</div>
			</div>
		</div>
	);
}
