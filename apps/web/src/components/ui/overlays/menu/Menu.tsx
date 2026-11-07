import { Check, type LucideIcon } from 'lucide-react';
import {
	useId,
	useImperativeHandle,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type FocusEvent,
	type KeyboardEvent,
	type ReactElement,
	type ReactNode,
	type Ref,
} from 'react';
import { createPortal } from 'react-dom';

import { ICON_SIZE, KEY } from '@/constants/archeion';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useOutsidePointerDown } from '@/hooks/useOutsidePointerDown';
import { useViewportChange } from '@/hooks/useViewportChange';
import { cx } from '@/lib/cx';

import { placePanel, placePanelAt, type MenuPlacement, type MenuPoint } from './menuPlacement';
import { usePanelTabOut } from './usePanelTabOut';

export type MenuItem = {
	readonly key: string;
	readonly label: string;
	readonly icon: LucideIcon;
	readonly tone?: 'danger';
	// A toggle (favorite): pressed while on, with a check, its name the same either way.
	readonly isChecked?: boolean;
	readonly onSelect: () => void;
};

// For a list's row or card, whose right click opens the item's menu where the pointer is.
export type MenuHandle = {
	// At the point, or beside the trigger when there is none (the keyboard's context menu key).
	readonly openAt: (point: MenuPoint | null) => void;
};

type MenuProps = {
	// The trigger's accessible name; it contains whatever the trigger shows.
	readonly label: string;
	readonly trigger: ReactNode;
	readonly triggerClassName?: string;
	// Only for a trigger that shows an icon alone.
	readonly tooltip?: string;
	readonly placement: MenuPlacement;
	readonly header?: ReactNode;
	// Below the actions, for a control that is not an action, like a language picker.
	readonly footer?: ReactNode;
	readonly items: ReadonlyArray<MenuItem>;
	readonly className?: string;
	// The floating panel lives in a portal, away from the menu: its own class reaches it there.
	readonly panelClassName?: string;
	// Told each time the panel opens, as a list of notifications is then read.
	readonly onOpen?: () => void;
	readonly ref?: Ref<MenuHandle>;
};

type OpenPanel = {
	readonly trigger: HTMLElement | null;
	readonly panel: HTMLElement | null;
	readonly at: MenuPoint | null;
	readonly placement: MenuPlacement;
};

// Closed, or open with the element its panel lives in (the page, or the open dialog) and the point it
// opened at, null beside its trigger.
type MenuState = { isOpen: false } | { isOpen: true; host: HTMLElement; at: MenuPoint | null };

/**
 * The disclosure pattern, with buttons inside, so Tab walks through them as usual. The panel floats
 * in a portal, so no card or scrolling box clips it. Picking an action gives focus back to the
 * trigger first, so a dialog the action opens returns focus there when it closes.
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
	panelClassName,
	onOpen,
	ref,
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
	const isOpen = state.isOpen;
	const openedAt = state.isOpen ? state.at : null;

	useOutsidePointerDown(insideRefs, isOpen, close);
	useEscapeKey(isOpen, closeAndRefocus);
	useViewportChange(isOpen, place);

	// Placed before it paints, so it never flashes at the page's corner.
	useLayoutEffect(() => {
		if (!isOpen) {
			return;
		}

		placeOpenPanel({ trigger: triggerRef.current, panel: panelRef.current, at: openedAt, placement });
		listRef.current?.querySelector('button')?.focus();
	}, [isOpen, openedAt, placement]);

	usePanelTabOut(panelRef, isOpen, closeAndRefocus);

	function toggle(): void {
		if (isOpen) {
			close();

			return;
		}

		open(null);
	}

	function open(at: MenuPoint | null): void {
		// Inside a modal dialog the panel must live in the dialog: the page outside it is behind it.
		const host = triggerRef.current?.closest('dialog') ?? document.body;

		setState({ isOpen: true, host, at });
		onOpen?.();
	}

	useImperativeHandle(ref, () => ({ openAt: open }));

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
		placeOpenPanel({ trigger: triggerRef.current, panel: panelRef.current, at: openedAt, placement });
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
		<div ref={containerRef} className={cx('menu', className)} onBlur={handleBlur}>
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
			>
				{trigger}
			</button>
			{state.isOpen &&
				createPortal(
					// A region named by its trigger: the portal puts the panel outside the page's landmarks.
					<div ref={panelRef} id={panelId} role="region" aria-labelledby={triggerId} data-menu-panel className={cx('menu-panel', panelClassName)}>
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
										<item.icon size={ICON_SIZE.md} aria-hidden="true" />
										{item.label}
										{item.isChecked === true && <Check className="menu-item-check" size={ICON_SIZE.md} aria-hidden="true" />}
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

// Where an open panel goes: at the point it opened at, or beside its trigger.
function placeOpenPanel({ trigger, panel, at, placement }: OpenPanel): void {
	if (at !== null) {
		placePanelAt(at, panel);

		return;
	}

	placePanel(trigger, panel, placement);
}

// Where an arrow key, Home or End moves focus in a list of `count` items, or null for other keys.
function targetOf(key: string, current: number, count: number): number | null {
	switch (key) {
		case KEY.arrowDown:
			return (current + 1) % count;
		case KEY.arrowUp:
			return (current - 1 + count) % count;
		case KEY.home:
			return 0;
		case KEY.end:
			return count - 1;
		default:
			return null;
	}
}
