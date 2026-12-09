import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import { BOTTOM_LAYER_GAP_PX, BOTTOM_LAYER_SPACE, ICON_SIZE, TONE } from '@/constants/archeion';
import { useHeightProperty } from '@/hooks/useHeightProperty';
import { cx } from '@/lib/cx';

import { ToastContext, type ToastAction, type ToastInput } from '../toastContext';
import styles from './ToastProvider.module.css';
import { useAutoDismiss } from './useAutoDismiss';

// A toast leaving plays its way out before it is removed.
type Toast = ToastInput & { readonly id: number; readonly isLeaving: boolean };

type ToastItemProps = {
	readonly toast: Toast;
	readonly onDismiss: (id: number) => void;
};

const MAX_VISIBLE_TOASTS = 3;
// Successes fade after a while; errors stay until the person closes them.
const SUCCESS_DURATION_MS = 6000;
// As long as the way out in toasts.css (--duration-slow).
const TOAST_EXIT_MS = 240;

export default function ToastProvider({ children }: { readonly children: ReactNode }): ReactElement {
	const [toasts, setToasts] = useState<ReadonlyArray<Toast>>([]);
	const nextIdRef = useRef(0);
	// The page keeps this much room at its foot, so what a person tabs or scrolls to never lands under a toast.
	const regionRef = useHeightProperty(BOTTOM_LAYER_SPACE.toasts, BOTTOM_LAYER_GAP_PX);
	const exitTimersRef = useRef(new Set<ReturnType<typeof setTimeout>>());

	// The app keeps the provider for good, but a test's page goes away under it: a removal still
	// waiting would then run without a window.
	useEffect(() => {
		const exitTimers = exitTimersRef.current;

		return () => {
			exitTimers.forEach(clearTimeout);
			exitTimers.clear();
		};
	}, []);

	const showToast = useCallback((toast: ToastInput) => {
		const id = nextIdRef.current;

		nextIdRef.current += 1;
		setToasts((current) => [...current, { ...toast, id, isLeaving: false }].slice(-MAX_VISIBLE_TOASTS));
	}, []);

	const dismissToast = useCallback((id: number) => {
		setToasts((current) => current.map((toast) => (toast.id === id ? { ...toast, isLeaving: true } : toast)));
		const timer = setTimeout(() => {
			exitTimersRef.current.delete(timer);
			setToasts((current) => current.filter((toast) => toast.id !== id));
		}, TOAST_EXIT_MS);

		exitTimersRef.current.add(timer);
	}, []);

	// Stable, so components can call showToast from effects without re-running them.
	const toastApi = useMemo(() => ({ showToast }), [showToast]);
	const successes = toasts.filter((toast) => toast.tone === TONE.success);
	const errors = toasts.filter((toast) => toast.tone === TONE.error);

	return (
		<ToastContext value={toastApi}>
			{children}
			{/* Both regions are always in the DOM: screen readers only announce what changes inside a live region. */}
			<div ref={regionRef} className={styles.toastRegion}>
				<div role="status">
					{successes.map((toast) => (
						<ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
					))}
				</div>
				<div role="alert">
					{errors.map((toast) => (
						<ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
					))}
				</div>
			</div>
		</ToastContext>
	);
}

function ToastItem({ toast, onDismiss }: ToastItemProps): ReactElement {
	const { t } = useTranslation();
	const [isHovered, setIsHovered] = useState(false);
	const [isFocused, setIsFocused] = useState(false);
	// A toast that offers a recovery stays until it is used or closed: a time limit on "Undo" would
	// take it away from whoever reads or reaches it slowly (WCAG 2.2.1). One of shortcuts alone goes,
	// though never under the pointer or the focus.
	const actions = toast.actions ?? [];
	const isShortLived = toast.tone === TONE.success && actions.every((action) => action.isShortcut === true);
	const isHeld = isHovered || isFocused;
	const delayMs = isShortLived && !isHeld ? SUCCESS_DURATION_MS : null;

	useAutoDismiss(() => onDismiss(toast.id), delayMs);

	const ToneIcon = toast.tone === TONE.success ? CircleCheck : CircleAlert;

	function runAction(action: ToastAction): void {
		onDismiss(toast.id);
		action.onAction();
	}

	return (
		<div
			className={styles.toastItem}
			data-leaving={toast.isLeaving ? '' : undefined}
			onMouseEnter={() => setIsHovered(true)}
			onMouseLeave={() => setIsHovered(false)}
			onFocus={() => setIsFocused(true)}
			onBlur={() => setIsFocused(false)}
		>
			<div className={styles.toast} data-tone={toast.tone}>
				<ToneIcon size={ICON_SIZE.lg} aria-hidden="true" />
				<div className={styles.toastBody}>
					<p>{toast.message}</p>
					{actions.length > 0 && (
						<div className={styles.toastActions}>
							{actions.map((action) => (
								<button
									key={action.label}
									type="button"
									className={cx('button button-quiet', styles.toastAction)}
									onClick={() => runAction(action)}
								>
									{action.label}
								</button>
							))}
						</div>
					)}
				</div>
				<IconButton label={t('toast.dismiss')} icon={X} onClick={() => onDismiss(toast.id)} />
				{delayMs !== null && (
					<span
						className={styles.toastTimer}
						style={{ animationDuration: `${String(delayMs)}ms` }}
						aria-hidden="true"
					/>
				)}
			</div>
		</div>
	);
}
