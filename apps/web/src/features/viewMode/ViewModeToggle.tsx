import { LayoutGrid, List } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import viewToggleStyles from '@/styles/viewToggle.module.css';

import { useViewMode } from './viewMode';

export default function ViewModeToggle(): ReactElement {
	const { t } = useTranslation();
	const { viewMode, setViewMode } = useViewMode();

	return (
		<div className={viewToggleStyles.viewToggle} role="group" aria-label={t('layout.viewMode.label')}>
			<IconButton label={t('layout.viewMode.list')} icon={List} isPressed={viewMode === 'list'} onClick={() => setViewMode('list')} />
			<IconButton label={t('layout.viewMode.grid')} icon={LayoutGrid} isPressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} />
		</div>
	);
}
