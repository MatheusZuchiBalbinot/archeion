import { LayoutGrid, List } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton/IconButton';

import { useViewMode } from '../viewMode/viewMode';

export default function ViewModeToggle(): ReactElement {
	const { t } = useTranslation();
	const { viewMode, setViewMode } = useViewMode();

	return (
		<div className="view-toggle" role="group" aria-label={t('layout.viewMode.label')}>
			<IconButton label={t('layout.viewMode.list')} icon={List} isPressed={viewMode === 'list'} onClick={() => setViewMode('list')} />
			<IconButton label={t('layout.viewMode.grid')} icon={LayoutGrid} isPressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} />
		</div>
	);
}
