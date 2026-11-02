import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Select, { type SelectOption } from '@/components/ui/select/Select';
import { changeLanguage, SUPPORTED_LANGUAGES, toLanguage, type Language } from '@/i18n/i18n';

export default function LanguageSwitcher(): ReactElement {
	const { t, i18n } = useTranslation();
	const labelId = useId();
	const currentLanguage = toLanguage(i18n.resolvedLanguage);
	// Each name is written in its own language, so its `lang` lets screen readers pronounce it.
	const options: ReadonlyArray<SelectOption<Language>> = SUPPORTED_LANGUAGES.map((language) => ({
		value: language,
		label: t(`layout.languages.${language}`),
		lang: language,
	}));

	function handleLanguageChange(value: Language): void {
		void changeLanguage(value);
	}

	return (
		<div className="language-switcher">
			<span id={labelId}>{t('layout.languageLabel')}</span>
			<Select labelId={labelId} value={currentLanguage} options={options} onChange={handleLanguageChange} />
		</div>
	);
}
