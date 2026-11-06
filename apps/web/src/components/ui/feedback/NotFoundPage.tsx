import { SearchX } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import StatusIntro from './statusIntro/StatusIntro';

export default function NotFoundPage(): ReactElement {
	const { t } = useTranslation();

	useDocumentTitle(t('notFound.title'));

	const footer = (
		<Link className="button button-secondary" to={ROUTES.home}>
			{t('notFound.backHome')}
		</Link>
	);

	return (
		<div className="center-page">
			<StatusIntro
				tone="danger"
				icon={SearchX}
				eyebrow={t('notFound.eyebrow')}
				title={t('notFound.heading')}
				description={t('notFound.description')}
				footer={footer}
			/>
		</div>
	);
}
