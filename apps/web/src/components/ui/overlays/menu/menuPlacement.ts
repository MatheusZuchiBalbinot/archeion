import { ALIGN, FLOATING_GAP_PX, VERTICAL_SIDE, VIEWPORT_EDGE_PX } from '@/constants/archeion';

// Where the panel goes from its trigger, as the caller asks for it.
export type MenuPlacement = 'below-end' | 'below-start' | 'above-start';

export type MenuSide = 'below' | 'above';

export type MenuAlign = 'start' | 'end';

export type AnchorBox = {
	readonly top: number;
	readonly bottom: number;
	readonly left: number;
	readonly right: number;
};

export type PanelSize = {
	readonly width: number;
	readonly height: number;
};

// A point of the window, in pixels from its top left corner.
export type MenuPoint = {
	readonly x: number;
	readonly y: number;
};

export type MenuPosition = {
	readonly top: number;
	readonly left: number;
	// The side it opened on, for the opening animation to come from the trigger.
	readonly side: MenuSide;
};

export type MenuPlacementInput = {
	readonly anchor: AnchorBox;
	readonly panel: PanelSize;
	readonly viewport: PanelSize;
	readonly side: MenuSide;
	readonly align: MenuAlign;
};

const SIDES_OF: Readonly<Record<MenuPlacement, readonly [MenuSide, MenuAlign]>> = {
	'below-end': ['below', 'end'],
	'below-start': ['below', 'start'],
	'above-start': ['above', 'start'],
};

/**
 * Where a menu's panel goes, fixed to the window beside its trigger, as floating menus do: on the
 * side asked for, or the other one when that side has no room and the other has more; lined up
 * with the trigger's start or end edge; and always inside the window.
 */
export function menuPlacement({ anchor, panel, viewport, side, align }: MenuPlacementInput): MenuPosition {
	const roomBelow = viewport.height - anchor.bottom - FLOATING_GAP_PX - VIEWPORT_EDGE_PX;
	const roomAbove = anchor.top - FLOATING_GAP_PX - VIEWPORT_EDGE_PX;
	const fitsBelow = panel.height <= roomBelow;
	const fitsAbove = panel.height <= roomAbove;
	const shouldOpenBelow =
		side === VERTICAL_SIDE.below ? fitsBelow || (!fitsAbove && roomBelow >= roomAbove) : !fitsAbove && (fitsBelow || roomBelow > roomAbove);
	const top = shouldOpenBelow ? anchor.bottom + FLOATING_GAP_PX : anchor.top - FLOATING_GAP_PX - panel.height;
	const preferredLeft = align === ALIGN.start ? anchor.left : anchor.right - panel.width;

	return {
		top: clamp(top, VIEWPORT_EDGE_PX, viewport.height - panel.height - VIEWPORT_EDGE_PX),
		left: clamp(preferredLeft, VIEWPORT_EDGE_PX, viewport.width - panel.width - VIEWPORT_EDGE_PX),
		side: shouldOpenBelow ? 'below' : 'above',
	};
}

// Set on the element, not in state: it only places the panel, and measuring needs it rendered.
export function placePanel(trigger: HTMLElement | null, panel: HTMLElement | null, placement: MenuPlacement): void {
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

/**
 * Places the panel at a point, as a context menu opens where the pointer was: below and to the right
 * of it, or wherever the window has room.
 */
export function placePanelAt(point: MenuPoint, panel: HTMLElement | null): void {
	if (panel === null) {
		return;
	}

	const input: MenuPlacementInput = {
		anchor: { top: point.y, bottom: point.y, left: point.x, right: point.x },
		panel: { width: panel.offsetWidth, height: panel.offsetHeight },
		viewport: { width: window.innerWidth, height: window.innerHeight },
		side: VERTICAL_SIDE.below,
		align: ALIGN.start,
	};
	const position = menuPlacement(input);

	panel.style.top = `${String(position.top)}px`;
	panel.style.left = `${String(position.left)}px`;
	panel.dataset['side'] = position.side;
}

// Within [min, max]; when the panel is larger than the window, its start edge stays in view.
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}
