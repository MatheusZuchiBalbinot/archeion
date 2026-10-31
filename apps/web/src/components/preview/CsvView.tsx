import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { numericColumnsOf, type CsvTable } from '@/domain/preview/csv';

type CsvViewProps = {
	readonly table: CsvTable;
	readonly caption: string;
};

/**
 * A CSV as a sheet: how many rows and columns above it, each row numbered, the header staying in
 * view while the rows scroll, and number columns lined up on the right. A file's rows and columns
 * never reorder, so their place serves as their key.
 */
export default function CsvView({ table, caption }: CsvViewProps): ReactElement {
	const { t } = useTranslation();
	const numericColumns = numericColumnsOf(table);
	const rowCount = t('preview.rows', { count: table.rows.length });
	const columnCount = t('preview.columns', { count: table.header.length });

	return (
		<div className="preview-sheet">
			<p className="preview-sheet-summary">
				{rowCount} · {columnCount}
				{table.isTruncated && <span>{t('preview.csvTruncated', { count: table.rows.length })}</span>}
			</p>
			<div className="preview-sheet-scroll">
				<table className="preview-table">
					<caption className="visually-hidden">{caption}</caption>
					<thead>
						<tr>
							<th scope="col" className="preview-row-number">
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
								<th scope="row" className="preview-row-number">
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
