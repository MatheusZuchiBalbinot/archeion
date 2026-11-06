import { useId, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { DENSITY } from '@/constants/archeion';
import { applyDensity, readStoredDensity, storeDensity, type Density } from '@/theme/density';

export default function DensitySwitch(): ReactElement {
	const { t } = useTranslation();
	const switchId = useId();
	const [density, setDensity] = useState<Density>(readStoredDensity);
	const isCompact = density === DENSITY.compact;

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		const next: Density = event.target.checked ? 'compact' : 'comfortable';

		setDensity(next);
		applyDensity(next);
		storeDensity(next);
	}

	return (
		<div className="language-switcher">
			<label htmlFor={switchId}>{t('density.compact')}</label>
			<input id={switchId} type="checkbox" role="switch" aria-checked={isCompact} checked={isCompact} onChange={handleChange} />
		</div>
	);
}
