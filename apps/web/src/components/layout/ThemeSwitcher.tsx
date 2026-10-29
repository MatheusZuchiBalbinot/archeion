import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Select, { type SelectOption } from '@/components/ui/Select';
import { applyTheme, readStoredTheme, storeTheme, THEME_CHOICES, type ThemeChoice } from '@/theme/theme';

export default function ThemeSwitcher(): ReactElement {
	const { t } = useTranslation();
	const labelId = useId();
	const [choice, setChoice] = useState<ThemeChoice>(readStoredTheme);
	const options: ReadonlyArray<SelectOption<ThemeChoice>> = THEME_CHOICES.map((option) => ({ value: option, label: t(`theme.choices.${option}`) }));

	function handleChange(value: ThemeChoice): void {
		setChoice(value);
		applyTheme(value);
		storeTheme(value);
	}

	return (
		<div className="language-switcher">
			<span id={labelId}>{t('theme.label')}</span>
			<Select labelId={labelId} value={choice} options={options} onChange={handleChange} />
		</div>
	);
}
