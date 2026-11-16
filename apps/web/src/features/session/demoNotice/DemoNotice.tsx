import { Info } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { ICON_SIZE } from '@/constants/archeion';

import styles from './DemoNotice.module.css';

/**
 * Over every page of the shared demonstration: what visitors leave there, others see, and it all
 * starts over soon. A status, read once, never a dialog in the way.
 */
export default function DemoNotice(): ReactElement {
	const { t } = useTranslation();

	return (
		<p role="status" className={styles.demoNotice}>
			<Info size={ICON_SIZE.md} aria-hidden="true" />
			{t('demo.notice')}
		</p>
	);
}
