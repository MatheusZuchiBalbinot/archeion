import { ChevronsUpDown, Keyboard, LogOut, MonitorSmartphone, UserRound } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useCurrentUser } from '@/components/session/useCurrentUser/useCurrentUser';
import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext/shortcutsContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog/ConfirmDialog';
import Menu, { type MenuItem } from '@/components/ui/Menu/Menu';

import DensitySwitch from '../DensitySwitch/DensitySwitch';
import LanguageSwitcher from '../LanguageSwitcher/LanguageSwitcher';
import ThemeSwitcher from '../ThemeSwitcher/ThemeSwitcher';
import { describeApiHealth, useApiHealth } from '../useApiHealth/useApiHealth';
import styles from './SessionMenu.module.css';
import { useSignOut } from './useSignOut';

const CHEVRON_SIZE = 14;
const AVATAR_ICON_SIZE = 15;

export default function SessionMenu(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { signOutFrom } = useSignOut();
	const apiHealth = useApiHealth();
	const { openHelp } = useShortcutsSettings();
	// Ending every session, this one too, is asked first; signing out here is not.
	const [isConfirmingEverywhere, setIsConfirmingEverywhere] = useState(false);

	if (currentUser.status !== 'signedIn') {
		return null;
	}

	const { email } = currentUser.user;
	const items: ReadonlyArray<MenuItem> = [
		{ key: 'shortcuts', label: t('shortcuts.title'), icon: Keyboard, onSelect: openHelp },
		{ key: 'signOut', label: t('session.signOut'), icon: LogOut, onSelect: () => signOutFrom('thisDevice') },
		{
			key: 'signOutEverywhere',
			label: t('session.signOutEverywhere'),
			icon: MonitorSmartphone,
			tone: 'danger',
			onSelect: () => setIsConfirmingEverywhere(true),
		},
	];

	return (
		<>
			<Menu
				className="account-menu"
				panelClassName="account-menu-panel"
				label={t('session.accountLabel', { email })}
				triggerClassName="account-trigger"
				trigger={
					<>
						{/* An icon, not the address's first letter: a letter would be visible text missing from the name. */}
						<span className={styles.avatar} aria-hidden="true">
							<UserRound size={AVATAR_ICON_SIZE} />
						</span>
						<span className={styles.accountEmail}>{email}</span>
						<ChevronsUpDown size={CHEVRON_SIZE} aria-hidden="true" />
					</>
				}
				placement="above-start"
				header={<p className="menu-header">{t('session.signedInAs', { email })}</p>}
				footer={
					<>
						<LanguageSwitcher />
						<ThemeSwitcher />
						<DensitySwitch />
						<p className="api-status" data-state={apiHealth.status}>
							{describeApiHealth(apiHealth, t)}
						</p>
					</>
				}
				items={items}
			/>
			{isConfirmingEverywhere && (
				<ConfirmDialog
					title={t('session.signOutEverywhereConfirm.title')}
					confirmLabel={t('session.signOutEverywhereConfirm.confirm')}
					onConfirm={() => signOutFrom('everywhere')}
					onClose={() => setIsConfirmingEverywhere(false)}
				>
					<p>{t('session.signOutEverywhereConfirm.text', { email })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
