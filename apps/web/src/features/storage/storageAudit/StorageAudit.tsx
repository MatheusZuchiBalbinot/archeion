import { Sparkles } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { ROUTES } from '@/constants/routes';
import { useAssistant } from '@/features/assistant/assistantContext';
import { useIsAssistantAvailable } from '@/features/session/useIsAssistantAvailable';
import storageSectionStyles from '@/styles/storageSection.module.css';

import styles from './StorageAudit.module.css';

const ICON_SIZE = 16;
const BADGE_ICON_SIZE = 18;

/**
 * The assistant's suggestions change nothing until the person confirms each one.
 */
export default function StorageAudit(): ReactElement | null {
	const { t } = useTranslation();
	const titleId = useId();
	const { send } = useAssistant();
	const navigate = useNavigate();
	const isAssistantAvailable = useIsAssistantAvailable();

	function startAudit(): void {
		send(t('storagePage.audit.prompt'));
		void navigate(ROUTES.assistant);
	}

	if (!isAssistantAvailable) {
		return null;
	}

	return (
		<section className={styles.storageAudit} aria-labelledby={titleId}>
			<span className={styles.storageAuditBadge} aria-hidden="true">
				<Sparkles size={BADGE_ICON_SIZE} />
			</span>
			<div className={styles.storageAuditText}>
				<h2 id={titleId} className={storageSectionStyles.storageSectionTitle}>
					{t('storagePage.audit.title')}
				</h2>
				<p>{t('storagePage.audit.description')}</p>
			</div>
			<button type="button" className="button" onClick={startAudit}>
				<Sparkles size={ICON_SIZE} aria-hidden="true" />
				{t('storagePage.audit.start')}
			</button>
		</section>
	);
}
