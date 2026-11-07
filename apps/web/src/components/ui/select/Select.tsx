import { Check, ChevronDown } from 'lucide-react';
import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode } from 'react';

import { ICON_SIZE, KEY } from '@/constants/archeion';
import { useOutsidePointerDown } from '@/hooks/useOutsidePointerDown';
import { useViewportChange } from '@/hooks/useViewportChange';

import { movedIndexOf, openingIndexOf } from './listboxKeys';
import { placeListbox } from './listboxPlacement';

export type SelectOption<Value extends string> = {
	readonly value: Value;
	readonly label: string;
	// The label's language when it is not the page's, as a language written in its own name.
	readonly lang?: string;
	// One of the options of the group above it: drawn a step in, under it.
	readonly isNested?: boolean;
};

type SelectProps<Value extends string> = {
	// The visible label's id: it names the select and its list of options.
	readonly labelId: string;
	readonly value: Value;
	readonly options: ReadonlyArray<SelectOption<Value>>;
	readonly onChange: (value: Value) => void;
	// Inside the box, before the value: an icon and the label itself (carrying `labelId`), for a
	// toolbar where a label beside the box would only take room.
	readonly leading?: ReactNode;
	// A look of the box: "select-toolbar" in a page's bar, "select-facet" for a filter.
	readonly variant?: 'toolbar' | 'facet';
	// A filter that narrows the list right now: the facet look lights up.
	readonly isActive?: boolean;
};

/**
 * The select-only combobox of the WAI-ARIA practices. Escape stops here, so a menu or a dialog
 * around the select stays open. The list is fixed to the window, so a dialog that scrolls does not
 * cut it.
 */
export default function Select<Value extends string>({
	labelId,
	value,
	options,
	onChange,
	leading,
	variant,
	isActive,
}: SelectProps<Value>): ReactElement {
	// The option the arrows are on, or null while the list is closed.
	const [activeIndex, setActiveIndex] = useState<number | null>(null);
	const listboxId = useId();
	const containerRef = useRef<HTMLDivElement>(null);
	// Stable, so the outside-click listener is not set up again on every render.
	const insideRefs = useMemo(() => [containerRef], []);
	const triggerRef = useRef<HTMLDivElement>(null);
	const listboxRef = useRef<HTMLDivElement>(null);
	const isOpen = activeIndex !== null;
	const valueIndex = options.findIndex((option) => option.value === value);
	const selectedIndex = Math.max(0, valueIndex);

	useOutsidePointerDown(insideRefs, isOpen, close);
	useViewportChange(isOpen, reposition);

	useLayoutEffect(() => {
		if (!isOpen) {
			return;
		}

		placeListbox(triggerRef.current, listboxRef.current);
	}, [isOpen]);

	function reposition(): void {
		placeListbox(triggerRef.current, listboxRef.current);
	}

	function close(): void {
		setActiveIndex(null);
	}

	function pick(index: number): void {
		const option = options[index];

		close();

		// The current option picked again is reported too: a filter facet turns itself off with it.
		if (option === undefined) {
			return;
		}

		onChange(option.value);
	}

	function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
		if (activeIndex === null) {
			const opening = openingIndexOf(event.key, selectedIndex, options.length);

			if (opening === null) {
				return;
			}

			event.preventDefault();
			setActiveIndex(opening);

			return;
		}

		handleOpenKeyDown(event, activeIndex);
	}

	function handleOpenKeyDown(event: KeyboardEvent<HTMLDivElement>, current: number): void {
		const target = movedIndexOf(event.key, current, options.length);

		if (target !== null) {
			event.preventDefault();
			setActiveIndex(target);

			return;
		}

		if (event.key === KEY.enter || event.key === KEY.space) {
			event.preventDefault();
			pick(current);

			return;
		}

		// Tab picks as it leaves, as a native select does; focus moves on as usual.
		if (event.key === KEY.tab) {
			pick(current);

			return;
		}

		if (event.key !== KEY.escape) {
			return;
		}

		// Kept from the menu's Escape listener and from the dialog's cancel.
		event.preventDefault();
		event.stopPropagation();
		close();
	}

	function toggle(): void {
		setActiveIndex(isOpen ? null : selectedIndex);
	}

	// A click on an option would move focus to it; it stays on the box, which handles the keys.
	function keepFocus(event: MouseEvent<HTMLDivElement>): void {
		event.preventDefault();
	}

	return (
		<div ref={containerRef} className="select" data-variant={variant} data-active={isActive === true ? '' : undefined}>
			<div
				ref={triggerRef}
				role="combobox"
				tabIndex={0}
				className="select-trigger"
				aria-labelledby={labelId}
				aria-haspopup="listbox"
				aria-expanded={isOpen}
				aria-controls={isOpen ? listboxId : undefined}
				aria-activedescendant={isOpen ? optionIdOf(listboxId, activeIndex) : undefined}
				onClick={toggle}
				onKeyDown={handleKeyDown}
				onBlur={close}
			>
				{leading !== undefined && <span className="select-leading">{leading}</span>}
				<span className="select-value" lang={options[selectedIndex]?.lang}>
					{options[selectedIndex]?.label}
				</span>
				<ChevronDown size={ICON_SIZE.md} aria-hidden="true" />
			</div>
			{isOpen && (
				<div
					ref={listboxRef}
					id={listboxId}
					role="listbox"
					tabIndex={-1}
					className="select-listbox"
					aria-labelledby={labelId}
					onMouseDown={keepFocus}
				>
					{options.map((option, index) => (
						<button
							key={option.value}
							id={optionIdOf(listboxId, index)}
							type="button"
							role="option"
							tabIndex={-1}
							className="select-option"
							lang={option.lang}
							data-nested={option.isNested === true ? '' : undefined}
							aria-selected={index === selectedIndex}
							data-active={index === activeIndex ? '' : undefined}
							onMouseEnter={() => setActiveIndex(index)}
							onClick={() => pick(index)}
						>
							{option.label}
							<Check size={ICON_SIZE.md} aria-hidden="true" />
						</button>
					))}
				</div>
			)}
		</div>
	);
}

function optionIdOf(listboxId: string, index: number): string {
	return `${listboxId}-option-${index}`;
}
