// Selecting items and dropping them somewhere.

export const DROP_HOVER = { none: 'none', over: 'over', refused: 'refused' } as const;

export const DROP_RESULT = { accepted: 'accepted', nothingToMove: 'nothingToMove', refused: 'refused' } as const;

export const SELECTION_STATE = { all: 'all', none: 'none', some: 'some' } as const;
