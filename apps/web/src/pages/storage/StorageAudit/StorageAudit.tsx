import { Sparkles } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { useAssistant } from '@/components/assistant/assistantContext/assistantContext';
import { ROUTES } from '@/constants/routes';

const ICON_SIZE = 16;
const BADGE_ICON_SIZE = 18;

/**
 * Hands the storage to the assistant: it reads the same figures through its tools and suggests a
 * clean-up as cards, which change nothing until the person confirms each one.
 */
export default function StorageAudit(): ReactElement {
	const { t } = useTranslation();
	const titleId = useId();
	const { send } = useAssistant();
	const navigate = useNavigate();

	function startAudit(): void {
		send(t('storagePage.audit.prompt'));
		void navigate(ROUTES.assistant);
	}

	return (
		<section className="storage-audit" aria-labelledby={titleId}>
			<span className="storage-audit-badge" aria-hidden="true">
				<Sparkles size={BADGE_ICON_SIZE} />
			</span>
			<div className="storage-audit-text">
				<h2 id={titleId} className="storage-section-title">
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
