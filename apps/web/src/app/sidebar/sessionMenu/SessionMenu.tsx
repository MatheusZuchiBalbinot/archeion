import { ChevronsUpDown, Keyboard, LogOut, MonitorSmartphone, ShieldCheck, UserRound } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import appStyles from '@/app/app.module.css';
import sidebarStyles from '@/app/sidebar/sidebar.module.css';
import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Menu, { type MenuItem } from '@/components/ui/overlays/menu/Menu';
import { ROUTES } from '@/constants/routes';
import { useCurrentUser } from '@/features/session/useCurrentUser';
import { useSignOut } from '@/features/session/useSignOut';
import menuHeaderStyles from '@/styles/menuHeader.module.css';

import DensitySwitch from '../../preferences/DensitySwitch';
import LanguageSwitcher from '../../preferences/LanguageSwitcher';
import ThemeSwitcher from '../../preferences/themeSwitcher/ThemeSwitcher';
import { describeApiHealth, useApiHealth } from '../../useApiHealth';
import styles from './SessionMenu.module.css';

const CHEVRON_SIZE = 14;
const AVATAR_ICON_SIZE = 15;

export default function SessionMenu(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { signOutFrom } = useSignOut();
	const navigate = useNavigate();
	const apiHealth = useApiHealth();
	const { openHelp } = useShortcutsSettings();
	// Ending every session, this one too, is asked first; signing out here is not.
	const [isConfirmingEverywhere, setIsConfirmingEverywhere] = useState(false);

	if (currentUser.status !== 'signedIn') {
		return null;
	}

	const { email } = currentUser.user;
	const items: ReadonlyArray<MenuItem> = [
		{ key: 'account', label: t('account.title'), icon: ShieldCheck, onSelect: () => void navigate(ROUTES.account) },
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
				className={appStyles.accountMenu}
				panelClassName={styles.accountMenuPanel}
				label={t('session.accountLabel', { email })}
				triggerClassName={styles.accountTrigger}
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
				header={<p className={menuHeaderStyles.menuHeader}>{t('session.signedInAs', { email })}</p>}
				footer={
					<>
						<LanguageSwitcher />
						<ThemeSwitcher />
						<DensitySwitch />
						<p className={sidebarStyles.apiStatus} data-state={apiHealth.status}>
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
