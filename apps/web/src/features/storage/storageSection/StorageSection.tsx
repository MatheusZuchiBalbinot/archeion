import { useId, type ReactElement, type ReactNode } from 'react';

import storageSectionStyles from '@/styles/modules/storageSection.module.css';

import styles from './StorageSection.module.css';

type StorageSectionProps = {
	readonly title: string;
	readonly description: string;
	readonly children: ReactNode;
};

// One part of the storage page: a heading, what it lists, and the items.
export default function StorageSection({ title, description, children }: StorageSectionProps): ReactElement {
	const titleId = useId();

	return (
		<section className={styles.storageSection} aria-labelledby={titleId}>
			<h2 id={titleId} className={storageSectionStyles.storageSectionTitle}>
				{title}
			</h2>
			<p className={storageSectionStyles.storageSectionDesc}>{description}</p>
			{children}
		</section>
	);
}
