import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Sets a unique `<title>` per page: "Page · Archeion".
 */
export function useDocumentTitle(pageTitle: string): void {
	const { t } = useTranslation();
	const appName = t('app.name');

	useEffect(() => {
		document.title = `${pageTitle} · ${appName}`;
	}, [pageTitle, appName]);
}
