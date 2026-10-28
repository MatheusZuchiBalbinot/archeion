import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '@/app/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export default function NotFoundPage(): ReactElement {
	const { t } = useTranslation();

	useDocumentTitle(t('notFound.title'));

	return (
		<>
			<h1 tabIndex={-1}>{t('notFound.heading')}</h1>
			<p>{t('notFound.description')}</p>
			<p>
				<Link to={ROUTES.home}>{t('notFound.backHome')}</Link>
			</p>
		</>
	);
}
