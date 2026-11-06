import { X } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ICON_SIZE } from '@/constants/archeion';
import { cx } from '@/lib/cx';

type FilterBarProps = {
	// Null while nothing filters: "Clear" shows only when there is something to clear.
	readonly onClear: (() => void) | null;
	readonly className?: string;
	readonly children: ReactNode;
};

/**
 * A list's filters in one slim bar, as shadcn's data tables have them: the fields and facets, then
 * "Clear" while any of them filters.
 */
export default function FilterBar({ onClear, className, children }: FilterBarProps): ReactElement {
	const { t } = useTranslation();

	return (
		<div className={cx('filter-bar', className)}>
			{children}
			{onClear !== null && (
				<button type="button" className="button button-quiet button-small filter-clear" onClick={onClear}>
					{t('folders.filter.clear')}
					<X size={ICON_SIZE.sm} aria-hidden="true" />
				</button>
			)}
		</div>
	);
}
