import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '@/constants/archeion';
import { cx } from '@/lib/cx';

import authStyles from './auth.module.css';

type InvalidLinkActionsProps = {
	readonly label: string;
	// The page that sends a new link.
	readonly to: string;
};

/**
 * What an emailed link that no longer works leaves the person: the way to a new one, or back to
 * signing in.
 */
export default function InvalidLinkActions({ label, to }: InvalidLinkActionsProps): ReactElement {
	const { t } = useTranslation();

	return (
		<>
			<Link className={cx('button', 'button-large', authStyles.authSubmit)} to={to}>
				{label}
			</Link>
			<Link className={authStyles.authAside} to={ROUTES.signIn}>
				{t('auth.backToSignIn')}
			</Link>
		</>
	);
}
