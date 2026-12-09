import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { ICON_SIZE } from '@/constants/archeion';
import { applyTheme, readStoredTheme, storeTheme, THEME_CHOICES, type ThemeChoice } from '@/theme/theme';

import styles from './ThemeSwitcher.module.css';

type ThemeOptionProps = {
	readonly choice: ThemeChoice;
	readonly groupName: string;
	readonly isPicked: boolean;
	readonly onPick: (choice: ThemeChoice) => void;
};

const CHOICE_ICONS: Readonly<Record<ThemeChoice, LucideIcon>> = { system: Monitor, light: Sun, dark: Moon };

/**
 * Native radios underneath: the arrows move the pick, as in any radio group.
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
			<div role="radiogroup" aria-labelledby={labelId} className={styles.themeSwitch} data-choice={choice}>
				<span className={styles.themeSwitchThumb} aria-hidden="true" />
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
		<label className={styles.themeSwitchOption} data-tooltip={label}>
			<input
				type="radio"
				className={styles.themeSwitchInput}
				name={groupName}
				value={choice}
				checked={isPicked}
				onChange={() => onPick(choice)}
			/>
			<Icon size={ICON_SIZE.smPlus} aria-hidden="true" />
			<span className="visually-hidden">{label}</span>
		</label>
	);
}
