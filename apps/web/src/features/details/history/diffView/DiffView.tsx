import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { DIFF_LINE } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';

import type { DiffRow } from '../textDiff/textDiff';
import styles from './DiffView.module.css';

type DiffViewProps = {
	readonly caption: string;
	readonly rows: ReadonlyArray<DiffRow>;
};

type DiffRowViewProps = {
	readonly row: DiffRow;
};

/**
 * A sign (and words for screen readers) says what changed, so the colors never carry it alone. A
 * diff never reorders, so a row's place serves as its key.
 */
export default function DiffView({ caption, rows }: DiffViewProps): ReactElement {
	const { t } = useTranslation();

	return (
		<table className={styles.diff}>
			<caption className="visually-hidden">{caption}</caption>
			<thead className="visually-hidden">
				<tr>
					<th scope="col">{t('diff.before')}</th>
					<th scope="col">{t('diff.after')}</th>
					<th scope="col">{t('diff.change')}</th>
					<th scope="col">{t('diff.line')}</th>
				</tr>
			</thead>
			<tbody>
				{rows.map((row, index) => (
					<DiffRowView key={index} row={row} />
				))}
			</tbody>
		</table>
	);
}

function DiffRowView({ row }: DiffRowViewProps): ReactElement {
	const { t } = useTranslation();

	switch (row.kind) {
		case DIFF_LINE.skipped:
			return (
				<tr className={styles.diffSkipped}>
					<td colSpan={4}>{t('diff.skipped', { count: row.count })}</td>
				</tr>
			);
		case DIFF_LINE.same:
			return (
				<tr>
					<td className={styles.diffNumber}>{row.oldNumber}</td>
					<td className={styles.diffNumber}>{row.newNumber}</td>
					<td className={styles.diffSign}>
						<span className="visually-hidden">{t('diff.unchanged')}</span>
					</td>
					<td className={styles.diffText}>{row.text}</td>
				</tr>
			);
		case DIFF_LINE.removed:
			return (
				<tr data-change="removed">
					<td className={styles.diffNumber}>{row.oldNumber}</td>
					<td className={styles.diffNumber}>
						<span className="visually-hidden">{t('diff.noLine')}</span>
					</td>
					<td className={styles.diffSign}>
						<span aria-hidden="true">−</span>
						<span className="visually-hidden">{t('diff.removed')}</span>
					</td>
					<td className={styles.diffText}>{row.text}</td>
				</tr>
			);
		case DIFF_LINE.added:
			return (
				<tr data-change="added">
					<td className={styles.diffNumber}>
						<span className="visually-hidden">{t('diff.noLine')}</span>
					</td>
					<td className={styles.diffNumber}>{row.newNumber}</td>
					<td className={styles.diffSign}>
						<span aria-hidden="true">+</span>
						<span className="visually-hidden">{t('diff.added')}</span>
					</td>
					<td className={styles.diffText}>{row.text}</td>
				</tr>
			);
		default:
			return assertUnreachable(row);
	}
}
