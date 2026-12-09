import { Plus } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Menu from '@/components/ui/overlays/menu/Menu';
import { ICON_SIZE } from '@/constants/archeion';
import { newActionItems, useNewActions, type NewActions } from '@/features/items/newActionsContext';
import { maxFileSizeOf } from '@/features/uploads/uploadTexts';
import { cx } from '@/lib/cx';
import { localeOf } from '@/lib/format/locale';
import menuHeaderStyles from '@/styles/modules/menuHeader.module.css';

import styles from './NewMenu.module.css';

type NewMenuHeaderProps = {
	readonly actions: NewActions;
};

export default function NewMenu(): ReactElement | null {
	const { t } = useTranslation();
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
				header={<NewMenuHeader actions={actions} />}
				items={() => newActionItems(actions, t)}
			/>
		</div>
	);
}

// Drawn only while the menu is open: the size is the page's first number, and the first number a
// page formats loads the language's number and date data (~40 ms of a slow phone), which would
// otherwise land in the frame's first render.
function NewMenuHeader({ actions }: NewMenuHeaderProps): ReactElement {
	const { t, i18n } = useTranslation();

	return (
		<p className={menuHeaderStyles.menuHeader}>
			{t('newMenu.target', { folder: actions.targetName, maxSize: maxFileSizeOf(localeOf(i18n)) })}
		</p>
	);
}
