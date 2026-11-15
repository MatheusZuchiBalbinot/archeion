import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'error';

// One thing the toast offers to do, such as undoing what it reports or going to where it happened.
export type ToastAction = {
	readonly label: string;
	readonly onAction: () => void;
	// A way to somewhere ("Open folder"), not a recovery like "Undo": a toast of shortcuts alone
	// goes after a while, since nothing is lost when it does.
	readonly isShortcut?: boolean;
};

export type ToastInput = {
	readonly tone: ToastTone;
	readonly message: string;
	// "Undo" first, then a way to where the change happened; two at most, to keep the toast short.
	readonly actions?: ReadonlyArray<ToastAction>;
};

export type ToastApi = {
	readonly showToast: (toast: ToastInput) => void;
};

export const ToastContext = createContext<ToastApi | null>(null);

/**
 * Where API failures and action results are announced (never `alert` or `console`).
 */
export function useToast(): ToastApi {
	const toastApi = useContext(ToastContext);

	if (toastApi === null) {
		throw new Error('useToast must be used inside ToastProvider');
	}

	return toastApi;
}
