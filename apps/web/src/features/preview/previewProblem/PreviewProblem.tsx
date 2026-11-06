import { Download } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ICON_SIZE } from '@/constants/archeion';
import previewStyles from '@/styles/modules/preview.module.css';

import styles from './PreviewProblem.module.css';

type PreviewProblemProps = {
	// The file's own icon when there is no reader for it, a generic one when it could not open.
	readonly icon: ReactNode;
	readonly message: string;
	readonly onDownload: () => void;
};

/**
 * What the preview cannot show, and why, with the download one click away.
 */
export default function PreviewProblem({ icon, message, onDownload }: PreviewProblemProps): ReactElement {
	const { t } = useTranslation();

	return (
		<div data-preview-stage className={previewStyles.previewStage}>
			<div className={styles.previewProblem}>
				<span className={styles.previewProblemIcon} aria-hidden="true">
					{icon}
				</span>
				<p className={styles.previewProblemTitle}>{message}</p>
				<button type="button" className="button" onClick={onDownload}>
					<Download size={ICON_SIZE.lg} aria-hidden="true" />
					{t('folders.download')}
				</button>
			</div>
		</div>
	);
}
