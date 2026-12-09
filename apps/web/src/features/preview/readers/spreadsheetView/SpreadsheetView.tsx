import { useId, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import previewStyles from '@/styles/modules/preview.module.css';

import type { SheetTable } from '../../domain/spreadsheet/spreadsheet';
import CsvView from '../csvView/CsvView';
import styles from './SpreadsheetView.module.css';

type SpreadsheetViewProps = {
	readonly sheets: ReadonlyArray<SheetTable>;
};

/** The tabs follow the WAI-ARIA pattern: one Tab stop for the row, the arrows (and Home, End) move between them. */
export default function SpreadsheetView({ sheets }: SpreadsheetViewProps): ReactElement {
	const { t } = useTranslation();
	const baseId = useId();
	const [activeIndex, setActiveIndex] = useState(0);
	const tabsRef = useRef<HTMLDivElement>(null);
	const active = sheets[activeIndex];

	if (active === undefined) {
		return <p className={previewStyles.previewNote}>{t('preview.emptyWorkbook')}</p>;
	}

	if (sheets.length === 1) {
		return <CsvView table={active.table} caption={active.name} />;
	}

	function select(index: number): void {
		const wrapped = (index + sheets.length) % sheets.length;

		setActiveIndex(wrapped);
		tabsRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[wrapped]?.focus();
	}

	function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		const targets: Readonly<Record<string, number>> = {
			ArrowRight: activeIndex + 1,
			ArrowLeft: activeIndex - 1,
			Home: 0,
			End: sheets.length - 1,
		};
		const target = targets[event.key];

		if (target === undefined) {
			return;
		}

		event.preventDefault();
		select(target);
	}

	return (
		<div className={styles.previewWorkbook}>
			<div ref={tabsRef} role="tablist" aria-label={t('preview.sheets')} className={styles.previewSheetTabs}>
				{sheets.map((sheet, index) => (
					<button
						key={sheet.name}
						id={`${baseId}-tab-${String(index)}`}
						type="button"
						role="tab"
						aria-selected={index === activeIndex}
						aria-controls={`${baseId}-panel`}
						tabIndex={index === activeIndex ? 0 : -1}
						onClick={() => setActiveIndex(index)}
						onKeyDown={handleKeyDown}
					>
						{sheet.name}
					</button>
				))}
			</div>
			<div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${String(activeIndex)}`}>
				<CsvView table={active.table} caption={active.name} />
			</div>
		</div>
	);
}
