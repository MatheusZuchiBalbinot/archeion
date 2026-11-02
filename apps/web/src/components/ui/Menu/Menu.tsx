import { Check, type LucideIcon } from 'lucide-react';
import {
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type FocusEvent,
	type KeyboardEvent,
	type ReactElement,
	type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useOutsidePointerDown } from '@/hooks/useOutsidePointerDown';
import { useViewportChange } from '@/hooks/useViewportChange';

import { useDismissibleTooltip } from '../useDismissibleTooltip/useDismissibleTooltip';
import { menuPlacement, type MenuAlign, type MenuPlacementInput, type MenuSide } from './menuPlacement';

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
	// Told each time the panel opens, as a list of notifications is then read.
	readonly onOpen?: () => void;
};

// Closed, or open with the element its panel lives in (the page, or the open dialog).
type MenuState = { isOpen: false } | { isOpen: true; host: HTMLElement };

const ICON_SIZE = 16;
// What Tab stops on inside the panel.
const FOCUSABLE_SELECTOR = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"]), a[href]';
const SIDES_OF: Readonly<Record<MenuPlacement, readonly [MenuSide, MenuAlign]>> = {
	'below-end': ['below', 'end'],
	'below-start': ['below', 'start'],
	'above-start': ['above', 'start'],
};

/**
 * A button that shows a short list of actions: the disclosure pattern, with buttons inside, so Tab
 * walks through them as usual. The panel floats in a portal beside the trigger, as Radix and
 * shadcn menus do, so no card or scrolling box clips it; it flips to fit the window. The arrows also move between the actions; Escape, a click outside or
 * leaving with Tab closes it. Picking an action gives focus back to the trigger first, so a dialog
 * the action opens returns focus there when it closes.
 */
export default function Menu({
	label,
	trigger,
	triggerClassName,
	tooltip,
	placement,
	header,
	footer,
	items,
	className,
	onOpen,
}: MenuProps): ReactElement {
	const [state, setState] = useState<MenuState>({ isOpen: false });
	const panelId = useId();
	const triggerId = useId();
	const containerRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLUListElement>(null);
	// Stable, so the outside-click listener is not set up again on every render.
	const insideRefs = useMemo(() => [containerRef, panelRef], []);
	const tooltipProps = useDismissibleTooltip();
	const isOpen = state.isOpen;

	useOutsidePointerDown(insideRefs, isOpen, close);
	useEscapeKey(isOpen, closeAndRefocus);
	useViewportChange(isOpen, place);

	// Placed before it paints, so it never flashes at the page's corner.
	useLayoutEffect(() => {
		if (!isOpen) {
			return;
		}

		placePanel(triggerRef.current, panelRef.current, placement);
		listRef.current?.querySelector('button')?.focus();
	}, [isOpen, placement]);

	// Tab out of the panel's last control, or Shift+Tab out of its first, closes the menu and carries
	// on from the trigger, as if the panel sat right after it (it lives at the end of the page).
	useEffect(() => {
		const panel = panelRef.current;

		if (!isOpen || panel === null) {
			return;
		}

		function handleKeyDown(event: globalThis.KeyboardEvent): void {
			const controls = Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);
			const isLeavingForward = event.key === 'Tab' && !event.shiftKey && document.activeElement === controls.at(-1);
			const isLeavingBack = event.key === 'Tab' && event.shiftKey && document.activeElement === controls[0];

			if (isLeavingBack) {
				event.preventDefault();
				closeAndRefocus();

				return;
			}

			if (isLeavingForward) {
				// No preventDefault: from the trigger, the browser moves on to what follows it.
				closeAndRefocus();
			}
		}

		panel.addEventListener('keydown', handleKeyDown);

		return () => panel.removeEventListener('keydown', handleKeyDown);
	}, [isOpen]);

	function toggle(): void {
		if (isOpen) {
			close();

			return;
		}

		// Inside a modal dialog the panel must live in the dialog: the page outside it is behind it.
		const host = triggerRef.current?.closest('dialog') ?? document.body;

		setState({ isOpen: true, host });
		onOpen?.();
	}

	function close(): void {
		setState({ isOpen: false });
	}

	function closeAndRefocus(): void {
		close();
		triggerRef.current?.focus();
	}

	function select(item: MenuItem): void {
		closeAndRefocus();
		item.onSelect();
	}

	function place(): void {
		placePanel(triggerRef.current, panelRef.current, placement);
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
		// A click outside is the pointer handler's to close. The panel counts as inside: it is in a
		// portal, but React still brings its focus events here.
		const next = event.relatedTarget instanceof Node ? event.relatedTarget : null;
		const isFocusLeaving = next !== null && insideRefs.every((ref) => ref.current?.contains(next) !== true);

		if (!isFocusLeaving) {
			return;
		}

		close();
	}

	return (
		<div ref={containerRef} className={['menu', className].filter(Boolean).join(' ')} onBlur={handleBlur}>
			<button
				ref={triggerRef}
				id={triggerId}
				type="button"
				className={triggerClassName}
				aria-label={label}
				aria-expanded={isOpen}
				aria-controls={isOpen ? panelId : undefined}
				data-tooltip={tooltip}
				onClick={toggle}
				data-tooltip-dismissed={tooltipProps['data-tooltip-dismissed']}
				onMouseLeave={tooltipProps.onMouseLeave}
				onBlur={tooltipProps.onBlur}
				onKeyDown={tooltipProps.onKeyDown}
			>
				{trigger}
			</button>
			{state.isOpen &&
				createPortal(
					// A region named by its trigger: the portal puts the panel outside the page's landmarks.
					<div
						ref={panelRef}
						id={panelId}
						role="region"
						aria-labelledby={triggerId}
						className={['menu-panel', className === undefined ? '' : `${className}-panel`].join(' ')}
					>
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
					</div>,
					state.host,
				)}
		</div>
	);
}

// Set on the element, not in state: it only places the panel, and measuring needs it rendered.
function placePanel(trigger: HTMLElement | null, panel: HTMLElement | null, placement: MenuPlacement): void {
	if (trigger === null || panel === null) {
		return;
	}

	const [side, align] = SIDES_OF[placement];
	const input: MenuPlacementInput = {
		anchor: trigger.getBoundingClientRect(),
		panel: { width: panel.offsetWidth, height: panel.offsetHeight },
		viewport: { width: window.innerWidth, height: window.innerHeight },
		side,
		align,
	};
	const position = menuPlacement(input);

	panel.style.top = `${String(position.top)}px`;
	panel.style.left = `${String(position.left)}px`;
	panel.dataset['side'] = position.side;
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
