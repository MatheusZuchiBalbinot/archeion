// Where a tooltip sits beside its element: above by default, below where there is no room above
// (a toolbar at the top of a dialog), beside a tall strip (the sidebar's edge).
export const TOOLTIP_SIDE = { above: 'above', below: 'below', right: 'right' } as const;

export type TooltipSide = (typeof TOOLTIP_SIDE)[keyof typeof TOOLTIP_SIDE];

export type AnchorBox = {
	readonly top: number;
	readonly bottom: number;
	readonly left: number;
	readonly right: number;
};

export type BoxSize = {
	readonly width: number;
	readonly height: number;
};

export type TooltipPosition = {
	readonly top: number;
	readonly left: number;
	readonly side: TooltipSide;
};

const GAP_PX = 6;
// Kept from the window's edges, so a tooltip never touches them nor makes the page scroll.
const EDGE_PX = 8;

export function isTooltipSide(value: string): value is TooltipSide {
	return Object.values(TOOLTIP_SIDE).some((side) => side === value);
}

/**
 * Places a tooltip by its element, inside the window: on the side asked for, or the opposite one
 * when it does not fit there. Above and below it lines up with the element's right edge, as the
 * icon buttons sit at the end of a row; it slides back in when that would cross the window's edge.
 */
export function tooltipPlacement(anchor: AnchorBox, tooltip: BoxSize, viewport: BoxSize, preferred: TooltipSide): TooltipPosition {
	if (preferred === TOOLTIP_SIDE.right) {
		const middle = (anchor.top + anchor.bottom) / 2;

		return { top: clamp(middle - tooltip.height / 2, viewport.height - tooltip.height), left: anchor.right + GAP_PX, side: preferred };
	}

	const left = clamp(anchor.right - tooltip.width, viewport.width - tooltip.width);
	const above = anchor.top - GAP_PX - tooltip.height;
	const below = anchor.bottom + GAP_PX;
	const fitsAbove = above >= EDGE_PX;
	const fitsBelow = below + tooltip.height <= viewport.height - EDGE_PX;
	const isBelow = preferred === TOOLTIP_SIDE.below ? fitsBelow || !fitsAbove : !fitsAbove && fitsBelow;

	return isBelow ? { top: below, left, side: TOOLTIP_SIDE.below } : { top: above, left, side: TOOLTIP_SIDE.above };
}

function clamp(value: number, highest: number): number {
	return Math.max(EDGE_PX, Math.min(value, highest - EDGE_PX));
}
