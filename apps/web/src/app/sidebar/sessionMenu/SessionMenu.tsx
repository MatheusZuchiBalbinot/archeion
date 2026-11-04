import { ChevronsUpDown, Keyboard, LogOut, MonitorSmartphone, UserRound, UserX } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import appStyles from '@/app/app.module.css';
import sidebarStyles from '@/app/sidebar/sidebar.module.css';
import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Menu, { type MenuItem } from '@/components/ui/overlays/menu/Menu';
import { useCurrentUser } from '@/features/session/useCurrentUser';
import menuHeaderStyles from '@/styles/menuHeader.module.css';

import DensitySwitch from '../../preferences/DensitySwitch';
import LanguageSwitcher from '../../preferences/LanguageSwitcher';
import ThemeSwitcher from '../../preferences/themeSwitcher/ThemeSwitcher';
import { describeApiHealth, useApiHealth } from '../../useApiHealth';
import DeleteAccountDialog from '../DeleteAccountDialog';
import styles from './SessionMenu.module.css';
import { useSignOut } from './useSignOut';

// What the menu opens: each asks before something that cannot be taken back.
type AccountDialog = 'signOutEverywhere' | 'deleteAccount';

const CHEVRON_SIZE = 14;
const AVATAR_ICON_SIZE = 15;

export default function SessionMenu(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { signOutFrom, leave } = useSignOut();
	const apiHealth = useApiHealth();
	const { openHelp } = useShortcutsSettings();
	// Ending every session, this one too, is asked first; signing out here is not.
	const [openDialog, setOpenDialog] = useState<AccountDialog | null>(null);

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
			onSelect: () => setOpenDialog('signOutEverywhere'),
		},
		{ key: 'deleteAccount', label: t('session.deleteAccount.menu'), icon: UserX, tone: 'danger', onSelect: () => setOpenDialog('deleteAccount') },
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
			{openDialog === 'signOutEverywhere' && (
				<ConfirmDialog
					title={t('session.signOutEverywhereConfirm.title')}
					confirmLabel={t('session.signOutEverywhereConfirm.confirm')}
					onConfirm={() => signOutFrom('everywhere')}
					onClose={() => setOpenDialog(null)}
				>
					<p>{t('session.signOutEverywhereConfirm.text', { email })}</p>
				</ConfirmDialog>
			)}
			{openDialog === 'deleteAccount' && <DeleteAccountDialog email={email} onDeleted={leave} onClose={() => setOpenDialog(null)} />}
		</>
	);
}
