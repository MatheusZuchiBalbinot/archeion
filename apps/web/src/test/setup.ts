import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeAll } from 'vitest';

import { changeLanguage, initI18n } from '@/i18n/i18n';

import { FakeEventSource } from './fakeEventSource';

// The secondary pages load on demand; with the API's suites running beside these (`pnpm test`),
// importing one cold has taken more than 5 s (the files page after a sign-in, the assistant), and a
// findBy would give up on a page that is still arriving. A wait that succeeds ends at once.
const ASYNC_UTIL_TIMEOUT_MS = 10_000;

configure({ asyncUtilTimeout: ASYNC_UTIL_TIMEOUT_MS });
installDialogShim();
installScrollShim();
installPointerCaptureShim();
installResizeObserverShim();
installMatchMediaShim();
installEventSourceShim();

// jsdom's browser language is en-US, so detection alone would start the first test in English.
beforeAll(async () => {
	await initI18n();
	await changeLanguage('pt-BR');
	localStorage.clear();
});

// Every test starts in pt-BR with empty storage, whatever the previous one switched to.
afterEach(async () => {
	cleanup();
	delete document.documentElement.dataset['theme'];
	await changeLanguage('pt-BR');
	localStorage.clear();
	sessionStorage.clear();
	FakeEventSource.opened.length = 0;
});

// jsdom (checked on version 30) has no showModal or close. The shim only toggles `open`, so
// tests can reach the dialog content; the browser's modal behavior (focus trap, inert page,
// Escape turning into `cancel`) is checked by hand.
function installDialogShim(): void {
	if (typeof HTMLDialogElement.prototype.showModal === 'function') {
		return;
	}

	HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement): void {
		this.setAttribute('open', '');
	};

	HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement): void {
		this.removeAttribute('open');
	};
}

// jsdom has no pointer capture: a captured pointer is remembered, and that is all a test needs.
function installPointerCaptureShim(): void {
	if (typeof Element.prototype.setPointerCapture === 'function') {
		return;
	}

	const captured = new WeakMap<Element, Set<number>>();

	Element.prototype.setPointerCapture = function setPointerCapture(pointerId: number): void {
		captured.set(this, new Set([...(captured.get(this) ?? []), pointerId]));
	};

	Element.prototype.hasPointerCapture = function hasPointerCapture(pointerId: number): boolean {
		return captured.get(this)?.has(pointerId) === true;
	};

	Element.prototype.releasePointerCapture = function releasePointerCapture(pointerId: number): void {
		captured.get(this)?.delete(pointerId);
	};
}

// jsdom lays nothing out, so it has no scrollIntoView; following the newest message is a no-op here.
function installScrollShim(): void {
	if (typeof Element.prototype.scrollIntoView === 'function') {
		return;
	}

	Element.prototype.scrollIntoView = function scrollIntoView(): void {
		// Nothing to scroll in a document without layout.
	};
}

// jsdom has no ResizeObserver: nothing is laid out, so nothing ever changes size.
function installResizeObserverShim(): void {
	if (typeof globalThis.ResizeObserver === 'function') {
		return;
	}

	globalThis.ResizeObserver = class ResizeObserver {
		observe(): void {
			// Sizes never change without layout.
		}

		unobserve(): void {
			// Nothing was observed.
		}

		disconnect(): void {
			// Nothing was observed.
		}
	};
}

// jsdom has no matchMedia: every query answers as on a wide screen with no preferences set. A test
// of the narrow layout stubs its own.
function installMatchMediaShim(): void {
	if (typeof window.matchMedia === 'function') {
		return;
	}

	window.matchMedia = (query: string): MediaQueryList => ({
		matches: false,
		media: query,
		onchange: null,
		addEventListener: () => undefined,
		removeEventListener: () => undefined,
		addListener: () => undefined,
		removeListener: () => undefined,
		dispatchEvent: () => false,
	});
}

// jsdom has no EventSource: the drive's event stream gets one that a test drives by hand.
function installEventSourceShim(): void {
	if (typeof globalThis.EventSource === 'function') {
		return;
	}

	Object.defineProperty(globalThis, 'EventSource', { value: FakeEventSource, writable: true, configurable: true });
}
