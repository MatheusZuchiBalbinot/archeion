import { Plus } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Menu from '@/components/ui/overlays/menu/Menu';
import { ICON_SIZE } from '@/constants/archeion';
import { newActionItems, useNewActions } from '@/features/items/newActionsContext';
import { maxFileSizeOf } from '@/features/uploads/uploadTexts';
import { cx } from '@/lib/cx';
import { localeOf } from '@/lib/locale';
import menuHeaderStyles from '@/styles/modules/menuHeader.module.css';

import styles from './NewMenu.module.css';

export default function NewMenu(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const actions = useNewActions();

	if (actions === null) {
		return null;
	}

	return (
		<div className={styles.newMenu}>
			<Menu
				label={t('newMenu.label')}
				tooltip={t('newMenu.label')}
				triggerClassName={cx('button button-icon', styles.newTrigger)}
				trigger={<Plus size={ICON_SIZE.md} aria-hidden="true" />}
				placement="below-end"
				header={
					<p className={menuHeaderStyles.menuHeader}>{t('newMenu.target', { folder: actions.targetName, maxSize: maxFileSizeOf(localeOf(i18n)) })}</p>
				}
				items={() => newActionItems(actions, t)}
			/>
		</div>
	);
}
