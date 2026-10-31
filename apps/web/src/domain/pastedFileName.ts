// Browsers name every image pasted from the clipboard "image.png" (or .jpg, .gif…), so a second
// screenshot would clash with the first; those get the time they were pasted instead.
const CLIPBOARD_IMAGE_NAME = /^image\.(png|jpe?g|gif|webp)$/i;
const DATE_PART_LENGTH = 2;

/**
 * The name a pasted file is uploaded under: its own, or "<prefix> 2026-10-30 21.15.03.png" for
 * a clipboard image. Dots, not colons, between the hours: names stay valid on every system.
 */
export function pastedFileName(name: string, prefix: string, at: Date): string {
	const extension = CLIPBOARD_IMAGE_NAME.exec(name)?.[1];

	if (extension === undefined) {
		return name;
	}

	const date = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map(padded).join('-');
	const time = [at.getHours(), at.getMinutes(), at.getSeconds()].map(padded).join('.');

	return `${prefix} ${date} ${time}.${extension.toLowerCase()}`;
}

function padded(value: number): string {
	return String(value).padStart(DATE_PART_LENGTH, '0');
}
