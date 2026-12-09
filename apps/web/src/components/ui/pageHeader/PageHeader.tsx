import type { ReactElement, ReactNode } from 'react';

// Over the title: the part of the drive the page is in, or a line of its own (a folder's path).
type PageHeaderLead = { readonly eyebrow: string } | { readonly kicker: ReactNode };

type PageHeaderProps = PageHeaderLead & {
	readonly title: ReactNode;
	readonly description?: string;
	// Null when the page has none to offer now.
	readonly actions?: ReactNode;
};

/** The title takes focus after a navigation, so it is always rendered, even while what it names loads. */
export default function PageHeader(props: PageHeaderProps): ReactElement {
	const { title, description, actions } = props;
	const hasActions = actions !== undefined && actions !== null;

	return (
		<div className="page-header">
			<div className="page-heading">
				{'eyebrow' in props ? (
					<p className="page-eyebrow">{props.eyebrow}</p>
				) : (
					<div className="page-kicker">{props.kicker}</div>
				)}
				<h1 tabIndex={-1} className="page-title">
					{title}
				</h1>
				{description !== undefined && <p className="page-desc">{description}</p>}
			</div>
			{hasActions && <div className="page-actions">{actions}</div>}
		</div>
	);
}
