import { CircleAlert } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Spinner from '../Spinner/Spinner';

export type PendingState = { status: 'loading' } | { status: 'failed'; retry: () => void };

type InlineStatusProps = {
	readonly state: PendingState;
};

const ICON_SIZE = 16;

/**
 * Loading is announced politely, a failure as an alert.
 */
export default function InlineStatus({ state }: InlineStatusProps): ReactElement {
	const { t } = useTranslation();

	if (state.status === 'loading') {
		return (
			<p className="inline-status" role="status">
				<Spinner size={ICON_SIZE} />
				{t('folders.loading')}
			</p>
		);
	}

	return (
		<div className="inline-status" data-tone="alert" role="alert">
			<CircleAlert size={ICON_SIZE} aria-hidden="true" />
			<span>{t('states.failed')}</span>
			<button type="button" className="button button-quiet button-small" onClick={state.retry}>
				{t('session.retry')}
			</button>
		</div>
	);
}
