import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { numericColumnsOf, type CsvTable } from '../../domain/csv/csv';
import styles from './CsvView.module.css';

type CsvViewProps = {
	readonly table: CsvTable;
	readonly caption: string;
};

/**
 * A file's rows and columns never reorder, so their place serves as their key.
 */
export default function CsvView({ table, caption }: CsvViewProps): ReactElement {
	const { t } = useTranslation();
	const numericColumns = numericColumnsOf(table);
	const rowCount = t('preview.rows', { count: table.rows.length });
	const columnCount = t('preview.columns', { count: table.header.length });

	return (
		<div className={styles.previewSheet}>
			<p className={styles.previewSheetSummary}>
				{rowCount} · {columnCount}
				{table.isTruncated && <span>{t('preview.csvTruncated', { count: table.rows.length })}</span>}
			</p>
			<div className={styles.previewSheetScroll}>
				<table className={styles.previewTable}>
					<caption className="visually-hidden">{caption}</caption>
					<thead>
						<tr>
							<th scope="col" className={styles.previewRowNumber}>
								<span className="visually-hidden">{t('preview.rowNumber')}</span>
							</th>
							{table.header.map((cell, index) => (
								<th key={index} scope="col" data-numeric={numericColumns[index] === true ? '' : undefined}>
									{cell}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{table.rows.map((row, rowIndex) => (
							<tr key={rowIndex}>
								<th scope="row" className={styles.previewRowNumber}>
									{rowIndex + 1}
								</th>
								{row.map((cell, cellIndex) => (
									<td key={cellIndex} title={cell} data-numeric={numericColumns[cellIndex] === true ? '' : undefined}>
										{cell}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
}
