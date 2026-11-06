// Where a floating panel sits beside what opened it.

export const ALIGN = { end: 'end', start: 'start' } as const;

export const VERTICAL_SIDE = { above: 'above', below: 'below' } as const;

// A floating panel (a menu, a select's list) keeps this gap from what opened it, and this margin from
// the window's edges.
export const FLOATING_GAP_PX = 4;
export const VIEWPORT_EDGE_PX = 8;
