import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import BusyButton from '../BusyButton/BusyButton';

type LoadMoreFooterProps = {
	readonly isLoading: boolean;
	readonly onLoadMore: () => void;
};

/**
 * The button under a list for its next page, for the keyboard and for anyone who does not scroll.
 */
export default function LoadMoreFooter({ isLoading, onLoadMore }: LoadMoreFooterProps): ReactElement {
	const { t } = useTranslation();

	return (
		<div className="list-footer">
			<BusyButton className="button button-secondary" isBusy={isLoading} onClick={onLoadMore}>
				{t('folders.loadMore')}
			</BusyButton>
		</div>
	);
}
