import { isHttpUrl } from './isHttpUrl';

/** Anything but an absolute http(s) URL is ignored, never a `javascript:` or `data:` URL. */
export function navigateTo(url: string): boolean {
	if (!isHttpUrl(url)) {
		return false;
	}

	window.location.assign(url);

	return true;
}
