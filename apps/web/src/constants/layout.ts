// Where a floating panel sits beside what opened it.

export const ALIGN = { end: 'end', start: 'start' } as const;

export const VERTICAL_SIDE = { above: 'above', below: 'below' } as const;

// A floating panel (a menu, a select's list) keeps this gap from what opened it, and this margin from
// the window's edges.
export const FLOATING_GAP_PX = 4;
export const VIEWPORT_EDGE_PX = 8;

// The storage page's sections its overview's cards lead to.
export const STORAGE_ANCHOR = { copies: 'storage-copies', stale: 'storage-stale' } as const;

// The CSS properties holding how much of the bottom of the page each floating layer covers. The
// toasts sit above the dock, the selection bar above both, and the page keeps that much room below
// what it scrolls to, so nothing a person reaches ends up under them (`scroll-padding-bottom`).
export const BOTTOM_LAYER_SPACE = { uploadDock: '--upload-dock-space', toasts: '--toast-space' } as const;
// The gap between a floating layer and what sits above it.
export const BOTTOM_LAYER_GAP_PX = 12;
