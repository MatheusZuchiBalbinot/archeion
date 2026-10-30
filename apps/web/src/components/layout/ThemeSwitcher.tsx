import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { applyTheme, readStoredTheme, storeTheme, THEME_CHOICES, type ThemeChoice } from '@/theme/theme';

type ThemeOptionProps = {
	readonly choice: ThemeChoice;
	readonly groupName: string;
	readonly isPicked: boolean;
	readonly onPick: (choice: ThemeChoice) => void;
};

const CHOICE_ICONS: Readonly<Record<ThemeChoice, LucideIcon>> = { system: Monitor, light: Sun, dark: Moon };
const ICON_SIZE = 15;

/**
 * The theme as three segments (the system's, light, dark) with a lit thumb that slides to the picked
 * one. Native radios underneath: the arrows move the pick, as in any radio group.
 */
export default function ThemeSwitcher(): ReactElement {
	const { t } = useTranslation();
	const labelId = useId();
	const groupName = useId();
	const [choice, setChoice] = useState<ThemeChoice>(readStoredTheme);

	function pick(value: ThemeChoice): void {
		setChoice(value);
		applyTheme(value);
		storeTheme(value);
	}

	return (
		<div className="language-switcher">
			<span id={labelId}>{t('theme.label')}</span>
			<div role="radiogroup" aria-labelledby={labelId} className="theme-switch" data-choice={choice}>
				<span className="theme-switch-thumb" aria-hidden="true" />
				{THEME_CHOICES.map((option) => (
					<ThemeOption key={option} choice={option} groupName={groupName} isPicked={option === choice} onPick={pick} />
				))}
			</div>
		</div>
	);
}

function ThemeOption({ choice, groupName, isPicked, onPick }: ThemeOptionProps): ReactElement {
	const { t } = useTranslation();
	const Icon = CHOICE_ICONS[choice];
	const label = t(`theme.choices.${choice}`);

	return (
		<label className="theme-switch-option" data-tooltip={label}>
			<input type="radio" className="theme-switch-input" name={groupName} value={choice} checked={isPicked} onChange={() => onPick(choice)} />
			<Icon size={ICON_SIZE} aria-hidden="true" />
			<span className="visually-hidden">{label}</span>
		</label>
	);
}
