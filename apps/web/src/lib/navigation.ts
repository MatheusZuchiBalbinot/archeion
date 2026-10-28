import { isHttpUrl } from './url';

/**
 * Sends the browser to an absolute http(s) URL, such as a download link or the identity
 * provider's logout. Anything else is ignored: never a `javascript:` or `data:` URL. Returns
 * whether it navigated.
 */
export function navigateTo(url: string): boolean {
	if (!isHttpUrl(url)) {
		return false;
	}

	window.location.assign(url);

	return true;
}
