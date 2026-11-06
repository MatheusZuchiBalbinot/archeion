import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import { listboxPlacement } from '@/components/ui/select/listboxPlacement';
import { ICON_SIZE } from '@/constants/archeion';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useLatest } from '@/hooks/useLatest';
import { useNow } from '@/hooks/useNow';
import { useOutsidePointerDown } from '@/hooks/useOutsidePointerDown';
import { useViewportChange } from '@/hooks/useViewportChange';

import styles from './MonthPicker.module.css';
import { formatMonth, monthOf, movedMonthOf, parseMonth, type MonthValue } from './monthValue';

type MonthPickerProps = {
	readonly label: string;
	// "2026-11", or empty for no month.
	readonly value: string;
	readonly onChange: (value: string) => void;
};

const MONTH_INDEXES = Array.from({ length: 12 }, (_, index) => index);

/**
 * A filter by month, in the look of the other facets: a year at a time, its months in a grid the
 * arrows walk through (the date picker dialog of the WAI-ARIA practices, a month a cell). It opens
 * on the chosen month, or on this one, and gives focus back to its button when it closes.
 */
export default function MonthPicker({ label, value, onChange }: MonthPickerProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	// The month the arrows are on, or null while it is closed; its year is the one shown.
	const [focused, setFocused] = useState<MonthValue | null>(null);
	const dialogId = useId();
	const yearId = useId();
	const containerRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const dialogRef = useRef<HTMLDivElement>(null);
	// Stable, so the outside-click listener is not set up again on every render.
	const insideRefs = useMemo(() => [containerRef], []);
	const selected = parseMonth(value);
	const isOpen = focused !== null;
	const monthName = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }), [locale]);
	const monthAndYear = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }), [locale]);

	const today = monthOf(useNow());

	function reposition(): void {
		placeDialog(triggerRef.current, dialogRef.current);
	}

	useOutsidePointerDown(insideRefs, isOpen, close);
	useViewportChange(isOpen, reposition);
	// The last opened answers first, so a dialog around the filter stays open.
	useEscapeKey(isOpen, closeToTrigger);
	useFocusLeave(containerRef, isOpen, close);

	// Placed and focused once the grid is on the page, and again as the arrows move.
	useLayoutEffect(() => {
		if (focused === null) {
			return;
		}

		placeDialog(triggerRef.current, dialogRef.current);
		dialogRef.current?.querySelector<HTMLButtonElement>(`[data-month="${String(focused.monthIndex)}"]`)?.focus();
	}, [focused]);

	function open(): void {
		setFocused(selected ?? today);
	}

	function close(): void {
		setFocused(null);
	}

	function closeToTrigger(): void {
		close();
		triggerRef.current?.focus();
	}

	function pick(month: MonthValue): void {
		onChange(formatMonth(month));
		closeToTrigger();
	}

	function handleClear(): void {
		onChange('');
		closeToTrigger();
	}

	function shiftYear(years: number): void {
		setFocused((current) => (current === null ? null : { ...current, year: current.year + years }));
	}

	function handleGridKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		const moved = focused === null ? null : movedMonthOf(event.key, focused);

		if (moved === null) {
			return;
		}

		event.preventDefault();
		setFocused(moved);
	}

	return (
		<div ref={containerRef} className="select" data-variant="facet" data-active={selected === null ? undefined : ''}>
			<button
				ref={triggerRef}
				type="button"
				className="select-trigger"
				aria-haspopup="dialog"
				aria-expanded={isOpen}
				aria-controls={isOpen ? dialogId : undefined}
				onClick={isOpen ? close : open}
			>
				<span className="select-leading">
					<CalendarDays size={ICON_SIZE.sm} aria-hidden="true" />
					<span>{label}</span>
				</span>
				{selected !== null && <span className="select-value">{monthAndYear.format(utcDateOf(selected))}</span>}
			</button>
			{focused !== null && (
				<div ref={dialogRef} id={dialogId} role="dialog" aria-labelledby={yearId} className={`select-listbox ${styles.monthPicker}`}>
					<div className={styles.monthPickerHeader}>
						<IconButton label={t('monthPicker.previousYear')} icon={ChevronLeft} onClick={() => shiftYear(-1)} />
						<h2 id={yearId} className={styles.monthPickerYear} aria-live="polite">
							{focused.year}
						</h2>
						<IconButton label={t('monthPicker.nextYear')} icon={ChevronRight} onClick={() => shiftYear(1)} />
					</div>
					{/* One tab stop: the arrows move inside, Page Up and Page Down change the year. */}
					<div role="group" aria-labelledby={yearId} className={styles.monthPickerGrid}>
						{MONTH_INDEXES.map((monthIndex) => {
							const month = { year: focused.year, monthIndex };
							const isSelected = selected !== null && isSameMonth(selected, month);

							return (
								<button
									key={monthIndex}
									type="button"
									data-month={monthIndex}
									className={styles.monthPickerMonth}
									tabIndex={monthIndex === focused.monthIndex ? 0 : -1}
									aria-pressed={isSelected}
									aria-current={isSameMonth(today, month) ? 'date' : undefined}
									onClick={() => pick(month)}
									onKeyDown={handleGridKeyDown}
								>
									{monthName.format(utcDateOf(month))}
								</button>
							);
						})}
					</div>
					<div className={styles.monthPickerFooter}>
						{selected !== null && (
							<button type="button" className="button button-quiet" onClick={handleClear}>
								{t('monthPicker.clear')}
							</button>
						)}
						<button type="button" className="button button-quiet" onClick={() => pick(today)}>
							{t('monthPicker.thisMonth')}
						</button>
					</div>
				</div>
			)}
		</div>
	);
}

function isSameMonth(left: MonthValue, right: MonthValue): boolean {
	return left.year === right.year && left.monthIndex === right.monthIndex;
}

// The first day of the month at noon in UTC: the formats read it in UTC, so no time zone moves it.
function utcDateOf(month: MonthValue): Date {
	return new Date(Date.UTC(month.year, month.monthIndex, 1, 12));
}

// Tabbing out of the picker closes it, as a click elsewhere does.
function useFocusLeave(containerRef: RefObject<HTMLElement | null>, isActive: boolean, onLeave: () => void): void {
	const onLeaveRef = useLatest(onLeave);

	useEffect(() => {
		const container = containerRef.current;

		if (!isActive || container === null) {
			return;
		}

		function handleFocusOut(event: FocusEvent): void {
			const next = event.relatedTarget;
			const staysInside = next instanceof Node && container?.contains(next) === true;

			if (!staysInside) {
				onLeaveRef.current();
			}
		}

		container.addEventListener('focusout', handleFocusOut);

		return () => container.removeEventListener('focusout', handleFocusOut);
	}, [containerRef, isActive, onLeaveRef]);
}

// Set on the element, not in state: it only places the panel, and measuring needs it rendered.
function placeDialog(trigger: HTMLElement | null, dialog: HTMLElement | null): void {
	if (trigger === null || dialog === null) {
		return;
	}

	const size = { width: dialog.offsetWidth, height: dialog.offsetHeight };
	const viewport = { width: window.innerWidth, height: window.innerHeight };

	Object.assign(dialog.style, listboxPlacement(trigger.getBoundingClientRect(), size, viewport));
}
