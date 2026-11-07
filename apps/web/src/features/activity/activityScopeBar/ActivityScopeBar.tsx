import type { TFunction } from 'i18next';
import { FileText, FolderOpen, X } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeId } from '@archeion/shared';

import { ICON_SIZE, STATUS } from '@/constants/archeion';
import type { ActivityScope } from '@/domain/activity/activityScope';
import { useFolderPath } from '@/features/items/data/useFolderPath';

import styles from './ActivityScopeBar.module.css';

type ActivityScopeBarProps = {
	readonly scope: ActivityScope;
	// The item's name, read from its events; null while none is listed.
	readonly itemName: string | null;
	readonly onClear: () => void;
};

type ScopeLineProps = {
	readonly folderId: NodeId;
};

/**
 * Says whose activity the page shows when an item's "Audit" opened it, with the way back to the
 * whole drive's.
 */
export default function ActivityScopeBar({ scope, itemName, onClear }: ActivityScopeBarProps): ReactElement {
	const { t } = useTranslation();
	const isFolder = 'folderId' in scope;
	const Icon = isFolder ? FolderOpen : FileText;

	return (
		<div className={styles.activityScope}>
			<Icon size={ICON_SIZE.md} aria-hidden="true" />
			<p className={styles.activityScopeText}>{isFolder ? <FolderScopeLine folderId={scope.folderId} /> : itemLineOf(itemName, t)}</p>
			<button type="button" className="button button-quiet" onClick={onClear}>
				<X size={ICON_SIZE.sm} aria-hidden="true" />
				{t('activityPage.scope.clear')}
			</button>
		</div>
	);
}

function FolderScopeLine({ folderId }: ScopeLineProps): ReactElement {
	const { t } = useTranslation();
	const path = useFolderPath(folderId);
	const name = path.status === STATUS.ready ? path.folder.name : null;

	return <>{name === null ? t('activityPage.scope.someFolder') : t('activityPage.scope.folder', { name })}</>;
}

function itemLineOf(itemName: string | null, t: TFunction): string {
	return itemName === null ? t('activityPage.scope.someItem') : t('activityPage.scope.item', { name: itemName });
}
