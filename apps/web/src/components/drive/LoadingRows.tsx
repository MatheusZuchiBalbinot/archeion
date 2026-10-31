import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

const LOADING_ROWS = 6;

// Grey rows where the items will be, so the page keeps its shape while it loads; the words are for
// screen readers, the bars only for the eye.
export default function LoadingRows(): ReactElement {
	const { t } = useTranslation();

	return (
		<div className="card loading-rows">
			<p role="status" className="visually-hidden">
				{t('folders.loading')}
			</p>
			{Array.from({ length: LOADING_ROWS }, (_, index) => (
				<div key={index} className="loading-row" aria-hidden="true">
					<span className="loading-icon" />
					<span className="loading-bar" />
					<span className="loading-bar loading-bar-short" />
				</div>
			))}
		</div>
	);
}
