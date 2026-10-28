import { useId, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { changeLanguage, isLanguage, SUPPORTED_LANGUAGES, toLanguage } from '@/i18n/i18n';

export default function LanguageSwitcher(): ReactElement {
	const { t, i18n } = useTranslation();
	const selectId = useId();
	const currentLanguage = toLanguage(i18n.resolvedLanguage);

	function handleLanguageChange(event: ChangeEvent<HTMLSelectElement>): void {
		const { value } = event.target;

		if (!isLanguage(value)) {
			return;
		}

		void changeLanguage(value);
	}

	return (
		<div className="language-switcher">
			<label htmlFor={selectId}>{t('layout.languageLabel')}</label>
			<select id={selectId} value={currentLanguage} onChange={handleLanguageChange}>
				{SUPPORTED_LANGUAGES.map((language) => (
					// Each name is written in its own language, so its `lang` lets screen readers pronounce it.
					<option key={language} value={language} lang={language}>
						{t(`layout.languages.${language}`)}
					</option>
				))}
			</select>
		</div>
	);
}
