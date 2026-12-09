import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import previewStyles from '@/styles/modules/preview.module.css';

import type { TextLines } from '../../domain/textLines/textLines';
import styles from './TextView.module.css';

type TextViewProps = {
	readonly text: TextLines;
};

/** The gutter's numbers are left out of a copy. A file's lines never reorder, so their place serves as their key. */
export default function TextView({ text }: TextViewProps): ReactElement {
	const { t } = useTranslation();

	return (
		<div className={styles.previewPage}>
			<pre className={styles.previewText}>
				{text.lines.map((line, index) => (
					<span key={index} className={styles.previewTextLine}>
						<span className={styles.previewLineNumber} aria-hidden="true">
							{index + 1}
						</span>
						<span className={styles.previewLineText}>{line}</span>
					</span>
				))}
			</pre>
			{text.isTruncated && (
				<p className={previewStyles.previewNote}>{t('preview.textTruncated', { count: text.lines.length })}</p>
			)}
		</div>
	);
}
