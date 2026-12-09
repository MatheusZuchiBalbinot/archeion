import { useEffect, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { SELECTION_STATE } from '@/constants/archeion';

import type { Selection } from './useSelection/useSelection';

type SelectAllCheckboxProps = {
	readonly selection: Selection;
};

// Checked when all are selected, mixed ("indeterminate") when only some are: a state HTML only
// sets from script.
export default function SelectAllCheckbox({ selection }: SelectAllCheckboxProps): ReactElement {
	const { t } = useTranslation();
	const inputRef = useRef<HTMLInputElement>(null);
	const isSome = selection.allState === SELECTION_STATE.some;

	useEffect(() => {
		if (inputRef.current === null) {
			return;
		}

		inputRef.current.indeterminate = isSome;
	}, [isSome]);

	return (
		<input
			ref={inputRef}
			type="checkbox"
			aria-label={t('bulk.selectAll')}
			checked={selection.allState === SELECTION_STATE.all}
			onChange={selection.onToggleAll}
		/>
	);
}
