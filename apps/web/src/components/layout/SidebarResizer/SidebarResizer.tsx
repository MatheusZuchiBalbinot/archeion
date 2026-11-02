import { useRef, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useDismissibleTooltip } from '@/components/ui/useDismissibleTooltip/useDismissibleTooltip';
import { clampSidebarWidth, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH, widthAfterKey } from '@/domain/layout/sidebarWidth';

type SidebarResizerProps = {
	readonly width: number;
	// The sidebar it sizes.
	readonly controls: string;
	readonly onResize: (width: number) => void;
	readonly onReset: () => void;
};

// Where a drag started: the pointer's x and the width then.
type DragStart = {
	readonly x: number;
	readonly width: number;
};

/**
 * The edge between the sidebar and the page, as a window splitter: dragged with a mouse, a pen or a
 * finger, stepped with the arrows (Shift for more) and sent to its ends with Home and End once it
 * has the focus; a double click puts the default width back. Its tooltip says so.
 */
export default function SidebarResizer({ width, controls, onResize, onReset }: SidebarResizerProps): ReactElement {
	const { t } = useTranslation();
	const dragStartRef = useRef<DragStart | null>(null);
	const tooltipProps = useDismissibleTooltip();

	// The pointer stays with the edge while it is held, however far it goes: no listener on the document.
	function handlePointerDown(event: PointerEvent<HTMLDivElement>): void {
		if (event.button !== 0) {
			return;
		}

		// No text selected across the page while dragging.
		event.preventDefault();
		event.currentTarget.setPointerCapture(event.pointerId);
		dragStartRef.current = { x: event.clientX, width };
	}

	function handlePointerMove(event: PointerEvent<HTMLDivElement>): void {
		const start = dragStartRef.current;

		if (start === null) {
			return;
		}

		onResize(clampSidebarWidth(start.width + event.clientX - start.x));
	}

	function handlePointerEnd(event: PointerEvent<HTMLDivElement>): void {
		dragStartRef.current = null;

		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}
	}

	function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
		tooltipProps.onKeyDown(event);

		const next = widthAfterKey(width, event.key, event.shiftKey);

		if (next === null) {
			return;
		}

		event.preventDefault();
		onResize(next);
	}

	return (
		<div
			className="sidebar-resizer"
			role="separator"
			aria-orientation="vertical"
			aria-label={t('layout.resizeSidebar')}
			aria-controls={controls}
			aria-valuenow={width}
			aria-valuemin={SIDEBAR_MIN_WIDTH}
			aria-valuemax={SIDEBAR_MAX_WIDTH}
			tabIndex={0}
			data-tooltip={t('layout.resizeSidebarHint')}
			data-tooltip-dismissed={tooltipProps['data-tooltip-dismissed']}
			onMouseLeave={tooltipProps.onMouseLeave}
			onBlur={tooltipProps.onBlur}
			onPointerDown={handlePointerDown}
			onPointerMove={handlePointerMove}
			onPointerUp={handlePointerEnd}
			onPointerCancel={handlePointerEnd}
			onDoubleClick={onReset}
			onKeyDown={handleKeyDown}
		/>
	);
}
