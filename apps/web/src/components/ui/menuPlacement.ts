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

const GAP_PX = 4;
const EDGE_PX = 8;

/**
 * Where a menu's panel goes, fixed to the window beside its trigger, as floating menus do: on the
 * side asked for, or the other one when that side has no room and the other has more; lined up
 * with the trigger's start or end edge; and always inside the window.
 */
export function menuPlacement({ anchor, panel, viewport, side, align }: MenuPlacementInput): MenuPosition {
	const roomBelow = viewport.height - anchor.bottom - GAP_PX - EDGE_PX;
	const roomAbove = anchor.top - GAP_PX - EDGE_PX;
	const fitsBelow = panel.height <= roomBelow;
	const fitsAbove = panel.height <= roomAbove;
	const opensBelow = side === 'below' ? fitsBelow || (!fitsAbove && roomBelow >= roomAbove) : !fitsAbove && (fitsBelow || roomBelow > roomAbove);
	const top = opensBelow ? anchor.bottom + GAP_PX : anchor.top - GAP_PX - panel.height;
	const preferredLeft = align === 'start' ? anchor.left : anchor.right - panel.width;

	return {
		top: clamp(top, EDGE_PX, viewport.height - panel.height - EDGE_PX),
		left: clamp(preferredLeft, EDGE_PX, viewport.width - panel.width - EDGE_PX),
		side: opensBelow ? 'below' : 'above',
	};
}

// Within [min, max]; when the panel is larger than the window, its start edge stays in view.
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}
