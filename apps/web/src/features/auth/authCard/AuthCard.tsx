import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';

import BrandMark from '@/components/ui/brandMark/BrandMark';

import styles from './AuthCard.module.css';

type AuthCardProps = {
	readonly title: string;
	readonly lead: string;
	readonly children: ReactNode;
};

/**
 * The page of one step of an account (signing up, a link from an email, a password typed again):
 * the title, what the step does, and its form or its outcome. When the step moves on in the same
 * page (the form gives way to "check your email"), the new title takes the focus, so whoever uses a
 * screen reader hears where they are instead of a button that vanished.
 */
export default function AuthCard({ title, lead, children }: AuthCardProps): ReactElement {
	const titleRef = useRef<HTMLHeadingElement>(null);
	const previousTitleRef = useRef(title);

	useEffect(() => {
		// Comparing titles, not counting renders, keeps the first load with the browser's own focus.
		if (previousTitleRef.current === title) {
			return;
		}

		previousTitleRef.current = title;
		titleRef.current?.focus();
	}, [title]);

	return (
		<div className={styles.authCard}>
			<BrandMark className={styles.authCardMark} />
			<h1 ref={titleRef} tabIndex={-1} className={styles.authCardTitle}>
				{title}
			</h1>
			<p className={styles.authCardLead}>{lead}</p>
			{children}
		</div>
	);
}
