import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Just "Archeion" while the page does not know its own name yet, rather than a "Loading" that would flash in the tab.
 */
export function useDocumentTitle(pageTitle: string | null): void {
	const { t } = useTranslation();
	const appName = t('app.name');

	useEffect(() => {
		document.title = pageTitle === null ? appName : `${pageTitle} · ${appName}`;
	}, [pageTitle, appName]);
}
