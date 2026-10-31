import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { TextLines } from '@/domain/preview/textLines';

type TextViewProps = {
	readonly text: TextLines;
};

/**
 * Plain text as a page: a readable width, long lines wrapping, and each line numbered in a gutter
 * that copying leaves out. A file's lines never reorder, so their place serves as their key.
 */
export default function TextView({ text }: TextViewProps): ReactElement {
	const { t } = useTranslation();

	return (
		<div className="preview-page">
			<pre className="preview-text">
				{text.lines.map((line, index) => (
					<span key={index} className="preview-text-line">
						<span className="preview-line-number" aria-hidden="true">
							{index + 1}
						</span>
						<span className="preview-line-text">{line}</span>
					</span>
				))}
			</pre>
			{text.isTruncated && <p className="preview-note">{t('preview.textTruncated', { count: text.lines.length })}</p>}
		</div>
	);
}
