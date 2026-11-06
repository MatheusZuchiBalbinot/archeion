import { useEffect, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from 'react';

import { KEY } from '@/constants/archeion';
import { narrowerThan } from '@/theme/breakpoints';

import { isTooltipSide, TOOLTIP_SIDE, tooltipPlacement, type TooltipSide } from './tooltipPlacement';

// What is showing: the element it names and the words, read from its `data-tooltip`.
type Tip = {
	readonly target: HTMLElement;
	readonly text: string;
	readonly side: TooltipSide;
};

// Under the pointer a tooltip waits a moment, so sweeping across a row of icons does not flash a
// name over each; from the keyboard it shows at once. Leaving, a short grace carries the pointer
// across the gap into the tooltip, which keeps it open (WCAG 1.4.13).
const SHOW_DELAY_MS = 350;
const HIDE_GRACE_MS = 120;
const TOOLTIP_SELECTOR = '[data-tooltip]';
// A button whose words give way to its icon on a narrow screen: its tooltip, the same words, only
// shows once the words are gone.
const COLLAPSIBLE_SELECTOR = '.button-collapsible';

/**
 * The one tooltip of the app, for every element with a `data-tooltip`. It lives in the browser's
 * top layer, so no card that clips its content, no panel and no dialog covers it. The element keeps
 * its own accessible name: the tooltip only shows it, and is hidden from screen readers.
 */
export default function TooltipLayer(): ReactElement {
	const [tip, setTip] = useState<Tip | null>(null);
	const tooltipRef = useRef<HTMLDivElement>(null);

	useTooltipTriggers(tooltipRef, setTip);

	useLayoutEffect(() => {
		const tooltip = tooltipRef.current;

		if (tooltip === null) {
			return;
		}

		if (tip === null) {
			hidePopover(tooltip);

			return;
		}

		showPopover(tooltip);

		const viewport = { width: window.innerWidth, height: window.innerHeight };
		const position = tooltipPlacement(
			tip.target.getBoundingClientRect(),
			{ width: tooltip.offsetWidth, height: tooltip.offsetHeight },
			viewport,
			tip.side,
		);

		tooltip.style.top = `${String(position.top)}px`;
		tooltip.style.left = `${String(position.left)}px`;
		tooltip.dataset.side = position.side;
	}, [tip]);

	return (
		<div ref={tooltipRef} className="tooltip" popover="manual" aria-hidden="true">
			{tip?.text}
		</div>
	);
}

/**
 * Follows the pointer and the focus over the whole page: one set of listeners for every tooltip,
 * instead of one per element.
 */
function useTooltipTriggers(tooltipRef: RefObject<HTMLDivElement | null>, setTip: (tip: Tip | null) => void): void {
	useEffect(() => {
		let current: HTMLElement | null = null;
		// Hidden with Escape: it stays hidden until the pointer or the focus leaves it.
		let dismissed: HTMLElement | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const narrowScreen = window.matchMedia(narrowerThan('mobile'));

		function show(target: HTMLElement): void {
			clearTimeout(timer);
			current = target;
			setTip(tipOf(target));
		}

		function hide(): void {
			clearTimeout(timer);
			current = null;
			setTip(null);
		}

		function later(action: () => void, delayMs: number): void {
			clearTimeout(timer);
			timer = setTimeout(action, delayMs);
		}

		function isShowable(target: HTMLElement): boolean {
			const isOpenTrigger = target.getAttribute('aria-expanded') === String(true);
			const isCollapsedWords = target.matches(COLLAPSIBLE_SELECTOR) && !narrowScreen.matches;
			const hasText = (target.dataset.tooltip ?? '') !== '';

			return hasText && !isOpenTrigger && !isCollapsedWords && target !== dismissed;
		}

		function handlePointerOver(event: PointerEvent): void {
			const node = event.target instanceof Element ? event.target : null;
			const isOverTooltip = node !== null && tooltipRef.current?.contains(node) === true;
			const target = node?.closest<HTMLElement>(TOOLTIP_SELECTOR) ?? null;

			if (isOverTooltip || (target !== null && target === current)) {
				clearTimeout(timer);

				return;
			}

			if (target !== null && isShowable(target)) {
				later(() => show(target), SHOW_DELAY_MS);

				return;
			}

			if (current !== null) {
				later(hide, HIDE_GRACE_MS);
			}
		}

		function handlePointerOut(event: PointerEvent): void {
			const target = event.target instanceof Element ? event.target.closest<HTMLElement>(TOOLTIP_SELECTOR) : null;
			const isLeavingDismissed = target !== null && target === dismissed;

			if (isLeavingDismissed) {
				dismissed = null;
			}
		}

		function handleFocusIn(event: FocusEvent): void {
			const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(TOOLTIP_SELECTOR) : null;
			const isKeyboardFocus = target !== null && isFocusVisible(target);

			if (isKeyboardFocus && isShowable(target)) {
				show(target);
			}
		}

		function handleFocusOut(event: FocusEvent): void {
			if (event.target === dismissed) {
				dismissed = null;
			}

			if (event.target === current) {
				hide();
			}
		}

		// Escape hides it without moving the pointer or the focus (WCAG 1.4.13), and goes on to
		// whatever else answers Escape.
		function handleKeyDown(event: KeyboardEvent): void {
			const isHidingShown = event.key === KEY.escape && current !== null;

			if (!isHidingShown) {
				return;
			}

			dismissed = current;
			hide();
		}

		document.addEventListener('pointerover', handlePointerOver);
		document.addEventListener('pointerout', handlePointerOut);
		document.addEventListener('focusin', handleFocusIn);
		document.addEventListener('focusout', handleFocusOut);
		document.addEventListener('keydown', handleKeyDown);
		// A click, a scroll or a resize moves things under it: it goes, and comes back on the next hover.
		document.addEventListener('pointerdown', hide);
		document.addEventListener('scroll', hide, true);
		window.addEventListener('resize', hide);

		return () => {
			clearTimeout(timer);
			document.removeEventListener('pointerover', handlePointerOver);
			document.removeEventListener('pointerout', handlePointerOut);
			document.removeEventListener('focusin', handleFocusIn);
			document.removeEventListener('focusout', handleFocusOut);
			document.removeEventListener('keydown', handleKeyDown);
			document.removeEventListener('pointerdown', hide);
			document.removeEventListener('scroll', hide, true);
			window.removeEventListener('resize', hide);
		};
	}, [tooltipRef, setTip]);
}

function tipOf(target: HTMLElement): Tip {
	const placement = target.dataset.tooltipPlacement ?? '';
	const side = isTooltipSide(placement) ? placement : TOOLTIP_SIDE.above;

	return { target, text: target.dataset.tooltip ?? '', side };
}

// jsdom does not know `:focus-visible`; there, any focus counts as the keyboard's.
function isFocusVisible(element: Element): boolean {
	try {
		return element.matches(':focus-visible');
	} catch {
		return true;
	}
}

// In the top layer, above any dialog opened before it. Browsers without popovers (and jsdom) show
// it as a fixed element on the highest layer instead.
function showPopover(element: HTMLElement): void {
	if (typeof element.showPopover !== 'function' || element.matches(':popover-open')) {
		return;
	}

	element.showPopover();
}

function hidePopover(element: HTMLElement): void {
	if (typeof element.hidePopover !== 'function' || !element.matches(':popover-open')) {
		return;
	}

	element.hidePopover();
}
