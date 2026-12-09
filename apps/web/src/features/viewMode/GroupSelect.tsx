import { Rows3 } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Select, { type SelectOption } from '@/components/ui/select/Select';
import { ICON_SIZE } from '@/constants/archeion';

import { GROUP_BY_OPTIONS, type GroupBy } from './itemGroups/itemGroups';
import { useViewMode } from './viewMode';

export default function GroupSelect(): ReactElement {
	const { t } = useTranslation();
	const { groupBy, setGroupBy } = useViewMode();
	const labelId = useId();
	const options: ReadonlyArray<SelectOption<GroupBy>> = GROUP_BY_OPTIONS.map((value) => ({
		value,
		label: t(`grouping.options.${value}`),
	}));

	const leading = (
		<>
			<Rows3 size={ICON_SIZE.sm} aria-hidden="true" />
			<span id={labelId}>{t('grouping.label')}</span>
		</>
	);

	return (
		<Select
			labelId={labelId}
			value={groupBy}
			options={options}
			onChange={setGroupBy}
			leading={leading}
			variant="toolbar"
		/>
	);
}
