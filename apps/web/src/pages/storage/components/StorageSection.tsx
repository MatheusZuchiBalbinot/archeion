import { useId, type ReactElement, type ReactNode } from 'react';

type StorageSectionProps = {
	readonly title: string;
	readonly description: string;
	readonly children: ReactNode;
};

// One part of the storage page: a heading, what it lists, and the items.
export default function StorageSection({ title, description, children }: StorageSectionProps): ReactElement {
	const titleId = useId();

	return (
		<section className="storage-section" aria-labelledby={titleId}>
			<h2 id={titleId} className="storage-section-title">
				{title}
			</h2>
			<p className="storage-section-desc">{description}</p>
			{children}
		</section>
	);
}
