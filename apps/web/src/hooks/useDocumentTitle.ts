import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Sets a unique `<title>` per page: "Page · Archeion", or just "Archeion" while the page does not
 * know its own name yet (a folder still loading), rather than a "Loading" that would flash in the tab.
 */
export function useDocumentTitle(pageTitle: string | null): void {
	const { t } = useTranslation();
	const appName = t('app.name');

	useEffect(() => {
		document.title = pageTitle === null ? appName : `${pageTitle} · ${appName}`;
	}, [pageTitle, appName]);
}
