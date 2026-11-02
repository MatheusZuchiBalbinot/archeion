import { CirclePlus } from 'lucide-react';
import { useId, type ReactElement } from 'react';

import Select, { type SelectOption } from '../Select/Select';

type FacetSelectProps<TValue extends string> = {
	readonly label: string;
	readonly value: TValue | null;
	readonly options: ReadonlyArray<SelectOption<TValue>>;
	// The first option, for no filter: "Any type", "Any time".
	readonly anyLabel: string;
	readonly onChange: (value: TValue | null) => void;
};

// The value of the "any" option: no real value is empty.
const ANY = '';
const ICON_SIZE = 14;

/**
 * One way to narrow a list, as a compact button in a filter bar (shadcn's faceted filter): dashed
 * while it filters nothing, lit with its value while it does. Picking the value that is on turns
 * the filter off again, and so does "any".
 */
export default function FacetSelect<TValue extends string>({ label, value, options, anyLabel, onChange }: FacetSelectProps<TValue>): ReactElement {
	const labelId = useId();
	const allOptions: ReadonlyArray<SelectOption<TValue | typeof ANY>> = [{ value: ANY, label: anyLabel }, ...options];

	function handleChange(picked: TValue | typeof ANY): void {
		const isTurningOff = picked === ANY || picked === value;

		onChange(isTurningOff ? null : picked);
	}

	const leading = (
		<>
			<CirclePlus size={ICON_SIZE} aria-hidden="true" />
			<span id={labelId}>{label}</span>
		</>
	);

	return (
		<Select
			labelId={labelId}
			value={value ?? ANY}
			options={allOptions}
			onChange={handleChange}
			leading={leading}
			variant="facet"
			isActive={value !== null}
		/>
	);
}
