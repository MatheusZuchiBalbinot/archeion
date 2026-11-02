import { Check, ChevronDown } from 'lucide-react';
import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode } from 'react';

import { useOutsidePointerDown } from '@/hooks/useOutsidePointerDown';
import { useViewportChange } from '@/hooks/useViewportChange';

import { listboxPlacement } from './listboxPlacement';

export type SelectOption<Value extends string> = {
	readonly value: Value;
	readonly label: string;
	// The label's language when it is not the page's, as a language written in its own name.
	readonly lang?: string;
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

const ICON_SIZE = 16;

/**
 * A select drawn by the app: the select-only combobox of the WAI-ARIA practices. Focus stays on
 * the box, and `aria-activedescendant` points at the option the arrows reach; Enter, Space or Tab
 * picks it, Escape closes without picking. Escape stops here, so a menu or a dialog around the
 * select stays open. The list is fixed to the window, so a dialog that scrolls does not cut it, and
 * follows the box when the page scrolls.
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

		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			pick(current);

			return;
		}

		// Tab picks as it leaves, as a native select does; focus moves on as usual.
		if (event.key === 'Tab') {
			pick(current);

			return;
		}

		if (event.key !== 'Escape') {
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
				<ChevronDown size={ICON_SIZE} aria-hidden="true" />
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
							aria-selected={index === selectedIndex}
							data-active={index === activeIndex ? '' : undefined}
							onMouseEnter={() => setActiveIndex(index)}
							onClick={() => pick(index)}
						>
							{option.label}
							<Check size={ICON_SIZE} aria-hidden="true" />
						</button>
					))}
				</div>
			)}
		</div>
	);
}

// Set on the element, not in state: it only places the list, and measuring needs it rendered.
function placeListbox(trigger: HTMLElement | null, listbox: HTMLElement | null): void {
	if (trigger === null || listbox === null) {
		return;
	}

	const list = { width: listbox.offsetWidth, height: listbox.offsetHeight };
	const viewport = { width: window.innerWidth, height: window.innerHeight };

	Object.assign(listbox.style, listboxPlacement(trigger.getBoundingClientRect(), list, viewport));
}

function optionIdOf(listboxId: string, index: number): string {
	return `${listboxId}-option-${index}`;
}

// Where a key opens the list, or null for a key that leaves it closed.
function openingIndexOf(key: string, selected: number, count: number): number | null {
	switch (key) {
		case 'ArrowDown':
		case 'ArrowUp':
		case 'Enter':
		case ' ':
			return selected;
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
		default:
			return null;
	}
}

// Where a key moves inside the open list, without wrapping, or null for other keys.
function movedIndexOf(key: string, current: number, count: number): number | null {
	switch (key) {
		case 'ArrowDown':
			return Math.min(current + 1, count - 1);
		case 'ArrowUp':
			return Math.max(current - 1, 0);
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
		default:
			return null;
	}
}
