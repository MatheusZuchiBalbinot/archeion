import { FolderClosed } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FolderSpace } from '@archeion/shared';

import { folderRoute, ICON_SIZE, PERCENT, ROUTES } from '@/constants/archeion';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/format/formatBytes';
import { localeOf } from '@/lib/format/locale';

import styles from './SpaceByFolder.module.css';

type SpaceByFolderProps = {
	readonly spaces: ReadonlyArray<FolderSpace>;
};

/**
 * The bar only draws what the figure beside it says.
 */
export default function SpaceByFolder({ spaces }: SpaceByFolderProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const largest = spaces[0]?.bytes ?? 0;

	return (
		<ul className={cx('card', styles.folderSpace)}>
			{spaces.map((space) => (
				<li key={space.folder?.id ?? 'root'}>
					<Link
						className={styles.folderSpaceName}
						to={space.folder === null ? ROUTES.home : folderRoute(space.folder.id)}
					>
						<FolderClosed size={ICON_SIZE.md} aria-hidden="true" />
						<span>{space.folder?.name ?? t('storagePage.byFolder.rootFiles')}</span>
					</Link>
					<span className={styles.folderSpaceBar} aria-hidden="true">
						<span style={{ width: `${(space.bytes / largest) * PERCENT}%` }} />
					</span>
					<span className={styles.folderSpaceBytes}>{formatBytes(space.bytes, locale)}</span>
				</li>
			))}
		</ul>
	);
}
