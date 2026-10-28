import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { assertUnreachable } from '@/lib/assertUnreachable';

import { useApiHealth, type ApiHealth } from './hooks/useApiHealth';

export default function HomePage(): ReactElement {
	const { t } = useTranslation();
	const apiHealth = useApiHealth();

	useDocumentTitle(t('home.title'));

	return (
		<>
			<h1 tabIndex={-1}>{t('home.heading')}</h1>
			<p>{t('home.intro')}</p>
			<p role="status" className="muted">
				{describeApiHealth(apiHealth, t)}
			</p>
		</>
	);
}

function describeApiHealth(apiHealth: ApiHealth, t: TFunction): string {
	switch (apiHealth.status) {
		case 'loading':
			return t('home.apiHealth.loading');
		case 'ready':
			return t('home.apiHealth.ready', { version: apiHealth.version });
		case 'unavailable':
			return t('home.apiHealth.unavailable');
		default:
			return assertUnreachable(apiHealth);
	}
}
