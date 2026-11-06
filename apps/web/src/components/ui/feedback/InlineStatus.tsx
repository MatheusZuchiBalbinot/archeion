import { CircleAlert } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { ICON_SIZE, STATUS } from '@/constants/archeion';

import Spinner from './Spinner';

export type PendingState = { status: 'loading' } | { status: 'failed'; retry: () => void };

type InlineStatusProps = {
	readonly state: PendingState;
};

/**
 * Loading is announced politely, a failure as an alert.
 */
export default function InlineStatus({ state }: InlineStatusProps): ReactElement {
	const { t } = useTranslation();

	if (state.status === STATUS.loading) {
		return (
			<p className="inline-status" role="status">
				<Spinner size={ICON_SIZE.md} />
				{t('folders.loading')}
			</p>
		);
	}

	return (
		<div className="inline-status" data-tone="alert" role="alert">
			<CircleAlert size={ICON_SIZE.md} aria-hidden="true" />
			<span>{t('states.failed')}</span>
			<button type="button" className="button button-quiet button-small" onClick={state.retry}>
				{t('session.retry')}
			</button>
		</div>
	);
}
