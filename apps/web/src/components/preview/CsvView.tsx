import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CsvTable } from '@/domain/preview/csv';

type CsvViewProps = {
	readonly table: CsvTable;
	readonly caption: string;
};

/**
 * A CSV as a table, its first line as the header that stays in view while the rows scroll. A
 * file's rows and columns never reorder, so their place serves as their key.
 */
export default function CsvView({ table, caption }: CsvViewProps): ReactElement {
	const { t } = useTranslation();

	return (
		<>
			<table className="preview-table">
				<caption className="visually-hidden">{caption}</caption>
				<thead>
					<tr>
						{table.header.map((cell, index) => (
							<th key={index} scope="col">
								{cell}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{table.rows.map((row, rowIndex) => (
						<tr key={rowIndex}>
							{row.map((cell, cellIndex) => (
								<td key={cellIndex}>{cell}</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
			{table.isTruncated && <p className="preview-note">{t('preview.csvTruncated', { count: table.rows.length })}</p>}
		</>
	);
}
