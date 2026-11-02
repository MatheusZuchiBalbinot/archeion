import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DiffRow } from '@/domain/preview/textDiff';
import { assertUnreachable } from '@/lib/assertUnreachable';

type DiffViewProps = {
	readonly caption: string;
	readonly rows: ReadonlyArray<DiffRow>;
};

type DiffRowViewProps = {
	readonly row: DiffRow;
};

/**
 * A diff as a table: the line numbers before and after, the sign, and the line. A sign (and words
 * for screen readers) says what changed, so the colors never carry it alone. A diff never
 * reorders, so a row's place serves as its key.
 */
export default function DiffView({ caption, rows }: DiffViewProps): ReactElement {
	const { t } = useTranslation();

	return (
		<table className="diff">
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
		case 'skipped':
			return (
				<tr className="diff-skipped">
					<td colSpan={4}>{t('diff.skipped', { count: row.count })}</td>
				</tr>
			);
		case 'same':
			return (
				<tr>
					<td className="diff-number">{row.oldNumber}</td>
					<td className="diff-number">{row.newNumber}</td>
					<td className="diff-sign">
						<span className="visually-hidden">{t('diff.unchanged')}</span>
					</td>
					<td className="diff-text">{row.text}</td>
				</tr>
			);
		case 'removed':
			return (
				<tr data-change="removed">
					<td className="diff-number">{row.oldNumber}</td>
					<td className="diff-number">
						<span className="visually-hidden">{t('diff.noLine')}</span>
					</td>
					<td className="diff-sign">
						<span aria-hidden="true">−</span>
						<span className="visually-hidden">{t('diff.removed')}</span>
					</td>
					<td className="diff-text">{row.text}</td>
				</tr>
			);
		case 'added':
			return (
				<tr data-change="added">
					<td className="diff-number">
						<span className="visually-hidden">{t('diff.noLine')}</span>
					</td>
					<td className="diff-number">{row.newNumber}</td>
					<td className="diff-sign">
						<span aria-hidden="true">+</span>
						<span className="visually-hidden">{t('diff.added')}</span>
					</td>
					<td className="diff-text">{row.text}</td>
				</tr>
			);
		default:
			return assertUnreachable(row);
	}
}
