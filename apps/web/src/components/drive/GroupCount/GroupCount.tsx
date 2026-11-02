import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './GroupCount.module.css';

type GroupCountProps = {
	readonly count: number;
};

// The number beside a group's heading; a screen reader hears "2 items" instead of a bare "2".
export default function GroupCount({ count }: GroupCountProps): ReactElement {
	const { t } = useTranslation();

	return (
		<>
			<span className={styles.groupCount} aria-hidden="true">
				{count}
			</span>
			<span className="visually-hidden">{t('grouping.count', { count })}</span>
		</>
	);
}
