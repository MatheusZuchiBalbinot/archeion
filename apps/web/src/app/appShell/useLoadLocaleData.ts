import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { loadLocaleData, localeOf } from '@/lib/locale';

/**
 * Loads the language's number and date data in a short task of its own, right after the frame is
 * drawn and before the first list's data arrives. Inside that list's render it made a long task
 * longer; on its own it stays under what counts as blocking.
 */
export function useLoadLocaleData(): void {
	const { i18n } = useTranslation();
	const locale = localeOf(i18n);

	useEffect(() => {
		const timer = setTimeout(() => loadLocaleData(locale), 0);

		return () => clearTimeout(timer);
	}, [locale]);
}
