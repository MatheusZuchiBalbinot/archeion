import { useQuery } from '@tanstack/react-query';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { useId, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { CENTS_PER_UNIT } from '@archeion/shared';

import { documentSummaryQuery } from '@/api/drive/documentsApi';
import { ICON_SIZE, KEY, PERCENT } from '@/constants/archeion';
import type { DocumentFilters } from '@/domain/documents/documentFilters';
import { formatAmount } from '@/features/details/domain/documentFields/documentFields';
import { dateTimeFormat, localeOf } from '@/lib/locale';

import {
	changeFromPrevious,
	spendingSeriesOf,
	type SpendingMonth,
	type SpendingSeries,
} from '../spendingMonths/spendingMonths';
import styles from './SpendingChart.module.css';

type SpendingChartProps = {
	readonly filters: DocumentFilters;
	// A month picked again lets go of it: null.
	readonly onPickMonth: (month: string | null) => void;
};

type MonthTooltipProps = {
	readonly id: string;
	readonly series: SpendingSeries;
	readonly index: number;
	readonly isPicked: boolean;
};

type ChangeLineProps = {
	// A fraction of the month before: 0.25 is a quarter more.
	readonly change: number;
	readonly previousMonth: string;
};

type Formats = {
	readonly amount: (cents: number) => string;
	readonly compact: (cents: number) => string;
	readonly percent: (fraction: number) => string;
	readonly shortMonth: (month: string) => string;
	readonly longMonth: (month: string) => string;
	readonly year: (month: string) => string;
};

// Gridlines at these shares of the scale's top; the baseline is the axis itself.
const GRID_SHARES: ReadonlyArray<number> = [1, 0.5];

/**
 * Picking a month filters the list and keeps the chart, its bar marked. Each bar is a button with its month and amount
 * in words; hover or focus adds the share of the period and the change from the month before.
 */
export default function SpendingChart({ filters, onPickMonth }: SpendingChartProps): ReactElement | null {
	const { t } = useTranslation();
	const allMonths: DocumentFilters = { ...filters, month: null };
	const { data } = useQuery(documentSummaryQuery(allMonths));
	const [activeIndex, setActiveIndex] = useState<number | null>(null);
	const tooltipId = useId();
	const series = data?.ok === true ? spendingSeriesOf(data.data.spentByMonth) : null;
	const formats = useFormats(series?.currency ?? null);

	if (series === null) {
		return null;
	}

	const pickedMonth = filters.month;
	const scale = series.scaleMaxCents;
	const averageShare = (series.averageCents / scale) * PERCENT;

	function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		// The details shown on focus go away on Escape, as WCAG asks of content on hover or focus.
		if (event.key === KEY.escape && activeIndex !== null) {
			event.stopPropagation();
			setActiveIndex(null);
		}
	}

	function pick(month: string): void {
		onPickMonth(month === pickedMonth ? null : month);
	}

	return (
		<figure className={styles.spending} aria-labelledby={`${tooltipId}-title`}>
			<header className={styles.spendingHeader}>
				<div>
					<h2 id={`${tooltipId}-title`} className={styles.spendingTitle}>
						{t('documents.spending.title')}
					</h2>
					<p className={styles.spendingSubtitle}>{t('documents.spending.subtitle', { currency: series.currency })}</p>
				</div>
				<dl className={styles.spendingStats}>
					<div>
						<dt>{t('documents.spending.total')}</dt>
						<dd>{formats.amount(series.totalCents)}</dd>
					</div>
					<div>
						<dt>{t('documents.spending.average')}</dt>
						<dd>{formats.amount(series.averageCents)}</dd>
					</div>
					<div>
						<dt>{t('documents.spending.peak')}</dt>
						<dd>
							{formats.amount(series.peak.amountCents)}
							<span className={styles.spendingStatNote}>{formats.longMonth(series.peak.month)}</span>
						</dd>
					</div>
				</dl>
			</header>
			<div className={styles.spendingPlot}>
				<ol className={styles.spendingAxis} aria-hidden="true">
					{GRID_SHARES.map((share) => (
						<li key={share} style={{ bottom: `${String(share * PERCENT)}%` }}>
							{formats.compact(scale * share)}
						</li>
					))}
					<li style={{ bottom: '0%' }}>{formats.compact(0)}</li>
					<li className={styles.spendingAverageLabel} style={{ bottom: `${String(averageShare)}%` }}>
						{t('documents.spending.averageLine')}
					</li>
				</ol>
				<div className={styles.spendingArea}>
					{GRID_SHARES.map((share) => (
						<span
							key={share}
							className={styles.spendingGrid}
							style={{ bottom: `${String(share * PERCENT)}%` }}
							aria-hidden="true"
						/>
					))}
					<span className={styles.spendingAverage} style={{ bottom: `${String(averageShare)}%` }} aria-hidden="true" />
					<ol className={styles.spendingBars}>
						{series.months.map((entry, index) => {
							const isPicked = entry.month === pickedMonth;
							const isActive = index === activeIndex;
							const isDimmed =
								(activeIndex !== null && !isActive) || (pickedMonth !== null && !isPicked && activeIndex === null);

							return (
								<li key={entry.month}>
									<button
										type="button"
										className={styles.spendingBar}
										aria-pressed={isPicked}
										aria-label={t('documents.summary.monthBar', {
											month: formats.longMonth(entry.month),
											amount: formats.amount(entry.amountCents),
										})}
										aria-describedby={isActive ? tooltipId : undefined}
										data-dimmed={isDimmed ? '' : undefined}
										onMouseEnter={() => setActiveIndex(index)}
										onMouseLeave={() => setActiveIndex(null)}
										onFocus={() => setActiveIndex(index)}
										onBlur={() => setActiveIndex(null)}
										onKeyDown={handleKeyDown}
										onClick={() => pick(entry.month)}
									>
										<span
											className={styles.spendingFill}
											style={{ height: `${String((entry.amountCents / scale) * PERCENT)}%` }}
										/>
									</button>
									{/* Beside the button, not in it: the button is named by the month and its exact amount, and a
									    rounded figure inside it would not be part of that name (WCAG 2.5.3). */}
									{entry === series.peak && (
										<span
											className={styles.spendingPeakLabel}
											style={{ bottom: `${String((entry.amountCents / scale) * PERCENT)}%` }}
											aria-hidden="true"
										>
											{formats.compact(entry.amountCents)}
										</span>
									)}
								</li>
							);
						})}
					</ol>
					{activeIndex !== null && (
						<MonthTooltip
							id={tooltipId}
							series={series}
							index={activeIndex}
							isPicked={series.months[activeIndex]?.month === pickedMonth}
						/>
					)}
				</div>
				<ol className={styles.spendingMonths} aria-hidden="true">
					{series.months.map((entry, index) => (
						<li key={entry.month}>
							{formats.shortMonth(entry.month)}
							{(index === 0 || entry.month.endsWith('-01')) && (
								<span className={styles.spendingYear}>{formats.year(entry.month)}</span>
							)}
						</li>
					))}
				</ol>
			</div>
		</figure>
	);
}

function MonthTooltip({ id, series, index, isPicked }: MonthTooltipProps): ReactElement | null {
	const { t } = useTranslation();
	const formats = useFormats(series.currency);
	const entry = series.months[index];

	if (entry === undefined) {
		return null;
	}

	const previous: SpendingMonth | undefined = series.months[index - 1];
	const change = changeFromPrevious(previous, entry);
	const share = series.totalCents === 0 ? 0 : entry.amountCents / series.totalCents;
	const center = ((index + 0.5) / series.months.length) * PERCENT;
	const barTop = (entry.amountCents / series.scaleMaxCents) * PERCENT;

	return (
		<div
			id={id}
			role="tooltip"
			className={styles.spendingTooltip}
			style={{ left: `${String(center)}%`, bottom: `${String(barTop)}%` }}
			data-align={alignOf(index, series.months.length)}
		>
			<p className={styles.spendingTooltipMonth}>{formats.longMonth(entry.month)}</p>
			<p className={styles.spendingTooltipAmount}>{formats.amount(entry.amountCents)}</p>
			<p>{t('documents.spending.share', { share: formats.percent(share) })}</p>
			{change !== null && previous !== undefined && (
				<ChangeLine change={change} previousMonth={formats.longMonth(previous.month)} />
			)}
			<p className={styles.spendingTooltipHint}>
				{t(isPicked ? 'documents.spending.unpick' : 'documents.spending.pick')}
			</p>
		</div>
	);
}

function ChangeLine({ change, previousMonth }: ChangeLineProps): ReactElement {
	const { t } = useTranslation();
	const { percent } = useFormats(null);
	const amount = percent(Math.abs(change));

	if (change === 0) {
		return <p>{t('documents.spending.same', { month: previousMonth })}</p>;
	}

	if (change > 0) {
		return (
			<p className={styles.spendingChange}>
				<TrendingUp size={ICON_SIZE.sm} aria-hidden="true" />
				{t('documents.spending.more', { change: amount, month: previousMonth })}
			</p>
		);
	}

	return (
		<p className={styles.spendingChange}>
			<TrendingDown size={ICON_SIZE.sm} aria-hidden="true" />
			{t('documents.spending.less', { change: amount, month: previousMonth })}
		</p>
	);
}

// The bars at the edges keep their tooltip inside the chart.
function alignOf(index: number, count: number): 'start' | 'center' | 'end' {
	if (index === 0) {
		return 'start';
	}

	return index === count - 1 ? 'end' : 'center';
}

function useFormats(currency: string | null | undefined): Formats {
	const { i18n } = useTranslation();
	const locale = localeOf(i18n);
	const currencyCode = currency ?? null;
	const compactFormat = new Intl.NumberFormat(
		locale,
		currencyCode === null
			? { notation: 'compact' }
			: { style: 'currency', currency: currencyCode, notation: 'compact' },
	);
	const percentFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
	const shortMonthFormat = dateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
	const longMonthFormat = dateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
	const yearFormat = dateTimeFormat(locale, { year: 'numeric', timeZone: 'UTC' });

	function dayOf(month: string): Date {
		return new Date(`${month}-01T00:00:00.000Z`);
	}

	return {
		amount: (cents) => formatAmount(cents, currencyCode, locale),
		compact: (cents) => compactFormat.format(cents / CENTS_PER_UNIT),
		percent: (fraction) => percentFormat.format(fraction),
		shortMonth: (month) => shortMonthFormat.format(dayOf(month)),
		longMonth: (month) => longMonthFormat.format(dayOf(month)),
		year: (month) => yearFormat.format(dayOf(month)),
	};
}
