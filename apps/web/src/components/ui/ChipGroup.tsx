import type { ReactElement } from 'react';

type ChipGroupProps<TValue extends string> = {
	readonly label: string;
	readonly options: ReadonlyArray<{ readonly value: TValue | null; readonly label: string }>;
	readonly selected: TValue | null;
	readonly onChange: (value: TValue | null) => void;
};

/**
 * A row of toggles (aria-pressed) of which one is on, under a label: one way to narrow a list.
 * The option with no value clears it, and so does pressing the chip that is on.
 */
export default function ChipGroup<TValue extends string>({ label, options, selected, onChange }: ChipGroupProps<TValue>): ReactElement {
	function handleClick(value: TValue | null): void {
		onChange(value === selected ? null : value);
	}

	return (
		<div className="chip-group" role="group" aria-label={label}>
			<span className="chip-label" aria-hidden="true">
				{label}
			</span>
			{options.map((option) => (
				<button
					key={option.value ?? 'any'}
					type="button"
					className="chip"
					aria-pressed={option.value === selected}
					onClick={() => handleClick(option.value)}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}
