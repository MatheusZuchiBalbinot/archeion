/**
 * The widths where the layout changes, named by what changes there. The stylesheets write them in
 * their media queries, where CSS cannot read a variable; `styles/tokens.spec.ts` keeps the two in
 * step, so a query never picks a width of its own.
 */
export const BREAKPOINTS = {
	// A phone held upright, at its narrowest.
	compact: '30rem',
	mobile: '40rem',
	tablet: '48rem',
	// Below it, the sidebar becomes a drawer.
	drawer: '54rem',
	// Below it, the details panel lays over the list instead of sitting beside it.
	panel: '64rem',
	wide: '75rem',
} as const;

export type Breakpoint = keyof typeof BREAKPOINTS;

// The media query of a screen narrower than a breakpoint, as the stylesheets write it.
export function narrowerThan(breakpoint: Breakpoint): string {
	return `(max-width: ${BREAKPOINTS[breakpoint]})`;
}
