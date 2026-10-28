import { createContext, useContext } from 'react';

export type ToastTone = 'success' | 'error';

export type ToastInput = {
	readonly tone: ToastTone;
	readonly message: string;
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
