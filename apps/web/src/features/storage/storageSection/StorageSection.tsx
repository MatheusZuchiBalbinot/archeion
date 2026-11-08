import { useId, type ReactElement, type ReactNode } from 'react';

import storageSectionStyles from '@/styles/modules/storageSection.module.css';

import styles from './StorageSection.module.css';

type StorageSectionProps = {
	readonly title: string;
	readonly description: string;
	// Where the overview's cards lead: the heading takes the focus, the section scrolls into view.
	readonly anchorId: string | null;
	readonly children: ReactNode;
};

// One part of the storage page: a heading, what it lists, and the items.
export default function StorageSection({ title, description, anchorId, children }: StorageSectionProps): ReactElement {
	const generatedId = useId();
	const titleId = anchorId ?? generatedId;

	return (
		<section className={styles.storageSection} aria-labelledby={titleId}>
			<h2 id={titleId} className={storageSectionStyles.storageSectionTitle} tabIndex={anchorId === null ? undefined : -1}>
				{title}
			</h2>
			<p className={storageSectionStyles.storageSectionDesc}>{description}</p>
			{children}
		</section>
	);
}
