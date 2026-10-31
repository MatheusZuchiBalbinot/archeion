import { Check, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';

import { useDismissibleTooltip } from './useDismissibleTooltip';
import { useEscapeKey } from './useEscapeKey';
import { useOutsidePointerDown } from './useOutsidePointerDown';

export type MenuItem = {
	readonly key: string;
	readonly label: string;
	readonly icon: LucideIcon;
	readonly tone?: 'danger';
	// A toggle (favorite): pressed while on, with a check, its name the same either way.
	readonly isChecked?: boolean;
	readonly onSelect: () => void;
};

export type MenuPlacement = 'below-end' | 'below-start' | 'above-start';

type MenuProps = {
	// The trigger's accessible name; it contains whatever the trigger shows.
	readonly label: string;
	readonly trigger: ReactNode;
	readonly triggerClassName: string;
	// Only for a trigger that shows an icon alone.
	readonly tooltip?: string;
	readonly placement: MenuPlacement;
	readonly header?: ReactNode;
	// Below the actions, for a control that is not an action, like a language picker.
	readonly footer?: ReactNode;
	readonly items: ReadonlyArray<MenuItem>;
	readonly className?: string;
};

const ICON_SIZE = 16;

/**
 * A button that shows a short list of actions: the disclosure pattern, with buttons inside, so Tab
 * walks through them as usual. The arrows also move between the actions; Escape, a click outside or
 * leaving with Tab closes it. Picking an action gives focus back to the trigger first, so a dialog
 * the action opens returns focus there when it closes.
 */
export default function Menu({ label, trigger, triggerClassName, tooltip, placement, header, footer, items, className }: MenuProps): ReactElement {
	const [isOpen, setIsOpen] = useState(false);
	const panelId = useId();
	const containerRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const listRef = useRef<HTMLUListElement>(null);
	const tooltipProps = useDismissibleTooltip();

	useOutsidePointerDown(containerRef, isOpen, () => setIsOpen(false));
	useEscapeKey(isOpen, closeAndRefocus);

	useEffect(() => {
		if (!isOpen) {
			return;
		}

		listRef.current?.querySelector('button')?.focus();
	}, [isOpen]);

	function closeAndRefocus(): void {
		setIsOpen(false);
		triggerRef.current?.focus();
	}

	function select(item: MenuItem): void {
		closeAndRefocus();
		item.onSelect();
	}

	function handleItemKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
		const buttons = Array.from(listRef.current?.querySelectorAll('button') ?? []);
		const target = targetOf(event.key, buttons.indexOf(event.currentTarget), buttons.length);

		if (target === null) {
			return;
		}

		event.preventDefault();
		buttons[target]?.focus();
	}

	function handleBlur(event: FocusEvent<HTMLDivElement>): void {
		// No related target: focus went nowhere, as when Safari clicks a button without focusing it.
		// A click outside is the pointer handler's to close.
		const isFocusLeaving = event.relatedTarget instanceof Node && containerRef.current?.contains(event.relatedTarget) === false;

		if (!isFocusLeaving) {
			return;
		}

		setIsOpen(false);
	}

	return (
		<div ref={containerRef} className={['menu', className].filter(Boolean).join(' ')} onBlur={handleBlur}>
			<button
				ref={triggerRef}
				type="button"
				className={triggerClassName}
				aria-label={label}
				aria-expanded={isOpen}
				aria-controls={isOpen ? panelId : undefined}
				data-tooltip={tooltip}
				onClick={() => setIsOpen(!isOpen)}
				data-tooltip-dismissed={tooltipProps['data-tooltip-dismissed']}
				onMouseLeave={tooltipProps.onMouseLeave}
				onBlur={tooltipProps.onBlur}
				onKeyDown={tooltipProps.onKeyDown}
			>
				{trigger}
			</button>
			{isOpen && (
				<div id={panelId} className="menu-panel" data-placement={placement}>
					{header}
					<ul ref={listRef}>
						{items.map((item) => (
							<li key={item.key}>
								<button
									type="button"
									className="menu-item"
									data-tone={item.tone}
									aria-pressed={item.isChecked}
									onClick={() => select(item)}
									onKeyDown={handleItemKeyDown}
								>
									<item.icon size={ICON_SIZE} aria-hidden="true" />
									{item.label}
									{item.isChecked === true && <Check className="menu-item-check" size={ICON_SIZE} aria-hidden="true" />}
								</button>
							</li>
						))}
					</ul>
					{footer !== undefined && <div className="menu-footer">{footer}</div>}
				</div>
			)}
		</div>
	);
}

// Where an arrow key, Home or End moves focus in a list of `count` items, or null for other keys.
function targetOf(key: string, current: number, count: number): number | null {
	switch (key) {
		case 'ArrowDown':
			return (current + 1) % count;
		case 'ArrowUp':
			return (current - 1 + count) % count;
		case 'Home':
			return 0;
		case 'End':
			return count - 1;
		default:
			return null;
	}
}
