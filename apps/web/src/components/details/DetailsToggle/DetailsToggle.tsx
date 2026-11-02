import { PanelRight } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton/IconButton';

import type { DetailsPanel } from '../useDetailsPanel/useDetailsPanel';

type DetailsToggleProps = {
	readonly details: DetailsPanel;
};

// Opens and closes the details panel; its tooltip says the panel stays open across pages.
export default function DetailsToggle({ details }: DetailsToggleProps): ReactElement {
	const { t } = useTranslation();

	return <IconButton label={t('details.toggle')} icon={PanelRight} isPressed={details.isOpen} onClick={details.toggle} />;
}
