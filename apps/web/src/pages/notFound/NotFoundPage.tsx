import { SearchX } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '@/app/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const HERO_ICON_SIZE = 24;

export default function NotFoundPage(): ReactElement {
	const { t } = useTranslation();

	useDocumentTitle(t('notFound.title'));

	return (
		<div className="center-page">
			<div className="hero-card">
				<span className="hero-icon" aria-hidden="true">
					<SearchX size={HERO_ICON_SIZE} />
				</span>
				<h1 tabIndex={-1}>{t('notFound.heading')}</h1>
				<p className="muted">{t('notFound.description')}</p>
				<Link className="button button-secondary" to={ROUTES.home}>
					{t('notFound.backHome')}
				</Link>
			</div>
		</div>
	);
}
