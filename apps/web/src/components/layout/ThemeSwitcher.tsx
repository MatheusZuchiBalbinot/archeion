import { useId, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { applyTheme, isThemeChoice, readStoredTheme, storeTheme, THEME_CHOICES, type ThemeChoice } from '@/theme/theme';

export default function ThemeSwitcher(): ReactElement {
	const { t } = useTranslation();
	const selectId = useId();
	const [choice, setChoice] = useState<ThemeChoice>(readStoredTheme);

	function handleChange(event: ChangeEvent<HTMLSelectElement>): void {
		const { value } = event.target;

		if (!isThemeChoice(value)) {
			return;
		}

		setChoice(value);
		applyTheme(value);
		storeTheme(value);
	}

	return (
		<div className="language-switcher">
			<label htmlFor={selectId}>{t('theme.label')}</label>
			<select id={selectId} value={choice} onChange={handleChange}>
				{THEME_CHOICES.map((option) => (
					<option key={option} value={option}>
						{t(`theme.choices.${option}`)}
					</option>
				))}
			</select>
		</div>
	);
}
