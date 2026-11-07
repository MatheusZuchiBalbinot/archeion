// Carried by the links of a folder's path: the page they open is the way back up, where the folder
// the person came from is pointed out.
export const GOING_UP_STATE = { isGoingUp: true } as const;

export function isGoingUpState(state: unknown): boolean {
	return typeof state === 'object' && state !== null && 'isGoingUp' in state && state.isGoingUp === true;
}
