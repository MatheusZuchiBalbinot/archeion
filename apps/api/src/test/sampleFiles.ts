import { crc32, deflateSync } from 'node:zlib';

import { MIME_TYPE } from '@archeion/shared';

type ZipEntry = {
	readonly name: string;
	readonly content: string;
};

const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_HEADER_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const ZIP_VERSION = 20;
const LOCAL_HEADER_BYTES = 30;
const CENTRAL_HEADER_BYTES = 46;
const END_RECORD_BYTES = 22;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_IHDR_BYTES = 13;
const PNG_BIT_DEPTH = 8;
const PNG_RGB = 2;
const FTYP_BOX_BYTES = 24;

// Real bytes for each allowed format, as small as the magic-byte detection accepts them, and
// impostors: the same bytes under the wrong name.
export const SAMPLE_FILES = {
	pdf: bytesOf('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'),
	png: buildOnePixelPng(),
	jpeg: Uint8Array.from([
		0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9,
	]),
	executable: Uint8Array.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff, 0, 0]),
	// An MP4's first box, `ftyp` with the `mp42` brand: what the content check reads.
	mp4: Uint8Array.from([
		0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0, 0, 0, 0, 0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f,
		0x6d,
	]),
	// The same first box with the brand of each: what the content check reads.
	m4a: ftypBox('M4A '),
	mov: ftypBox('qt  '),
	// One MPEG audio frame header (MPEG-1 layer III, 128 kbit/s), as a file without an ID3 tag starts.
	mp3: Uint8Array.from([0xff, 0xfb, 0x90, 0x64, ...Array.from({ length: 60 }, () => 0)]),
	// OpenDocument says what it is in a `mimetype` entry stored first.
	odt: buildZip([{ name: 'mimetype', content: 'application/vnd.oasis.opendocument.text' }]),
	ods: buildZip([{ name: 'mimetype', content: 'application/vnd.oasis.opendocument.spreadsheet' }]),
	json: bytesOf('{"contas": ["luz", "água"]}\n'),
	text: bytesOf('Contas de outubro\nluz;água;internet\n'),
	textWithNul: Uint8Array.from([0x61, 0x62, 0x00, 0x63]),
	invalidUtf8: Uint8Array.from([0x61, 0xc3, 0x28, 0x62]),
	zip: buildZip([{ name: 'leia-me.txt', content: 'olá' }]),
	docx: buildZip([
		{ name: '[Content_Types].xml', content: contentTypesOf(MIME_TYPE.docxMainPart, '/word/document.xml') },
		{ name: 'word/document.xml', content: '<w:document/>' },
	]),
	xlsx: buildZip([
		{ name: '[Content_Types].xml', content: contentTypesOf(MIME_TYPE.xlsxWorkbookPart, '/xl/workbook.xml') },
		{ name: 'xl/workbook.xml', content: '<workbook/>' },
	]),
} as const;

/**
 * A zip with the entries stored as they are (no compression): enough for the content check.
 */
export function buildZip(entries: ReadonlyArray<ZipEntry>): Uint8Array {
	const localParts: Buffer[] = [];
	const centralParts: Buffer[] = [];
	let offset = 0;

	for (const entry of entries) {
		const name = Buffer.from(entry.name, 'utf8');
		const content = Buffer.from(entry.content, 'utf8');
		const checksum = crc32(content);
		const local = Buffer.alloc(LOCAL_HEADER_BYTES);
		const central = Buffer.alloc(CENTRAL_HEADER_BYTES);

		local.writeUInt32LE(LOCAL_HEADER_SIGNATURE, 0);
		local.writeUInt16LE(ZIP_VERSION, 4);
		local.writeUInt32LE(checksum, 14);
		local.writeUInt32LE(content.length, 18);
		local.writeUInt32LE(content.length, 22);
		local.writeUInt16LE(name.length, 26);
		central.writeUInt32LE(CENTRAL_HEADER_SIGNATURE, 0);
		central.writeUInt16LE(ZIP_VERSION, 4);
		central.writeUInt16LE(ZIP_VERSION, 6);
		central.writeUInt32LE(checksum, 16);
		central.writeUInt32LE(content.length, 20);
		central.writeUInt32LE(content.length, 24);
		central.writeUInt16LE(name.length, 28);
		central.writeUInt32LE(offset, 42);
		localParts.push(local, name, content);
		centralParts.push(central, name);
		offset += local.length + name.length + content.length;
	}

	const centralDirectory = Buffer.concat(centralParts);
	const end = Buffer.alloc(END_RECORD_BYTES);

	end.writeUInt32LE(END_OF_CENTRAL_DIRECTORY_SIGNATURE, 0);
	end.writeUInt16LE(entries.length, 8);
	end.writeUInt16LE(entries.length, 10);
	end.writeUInt32LE(centralDirectory.length, 12);
	end.writeUInt32LE(offset, 16);

	return new Uint8Array(Buffer.concat([...localParts, centralDirectory, end]));
}

// A real PDF with one page per text, in Helvetica: small, but a reader extracts the words. The
// cross-reference table needs each object's byte offset, so the file is assembled piece by piece.
export function pdfWithPages(pages: ReadonlyArray<string>): Uint8Array {
	const fontId = 3;
	const firstPageId = 4;
	const pageIds = pages.map((_page, index) => firstPageId + index * 2);
	const objects = new Map<number, string>([
		[1, '<< /Type /Catalog /Pages 2 0 R >>'],
		[
			2,
			`<< /Type /Pages /Kids [${pageIds.map((id) => `${String(id)} 0 R`).join(' ')}] /Count ${String(pages.length)} >>`,
		],
		[fontId, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'],
	]);

	for (const [index, text] of pages.entries()) {
		const pageId = pageIds[index] ?? 0;
		const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;

		objects.set(
			pageId,
			`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${String(pageId + 1)} 0 R /Resources << /Font << /F1 ${String(fontId)} 0 R >> >> >>`,
		);
		objects.set(pageId + 1, `<< /Length ${String(stream.length)} >>\nstream\n${stream}\nendstream`);
	}

	let body = '%PDF-1.4\n';
	const offsets: number[] = [];

	for (const [id, content] of [...objects].toSorted(([left], [right]) => left - right)) {
		offsets.push(body.length);
		body += `${String(id)} 0 obj\n${content}\nendobj\n`;
	}

	const xrefAt = body.length;
	const entries = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');

	body += `xref\n0 ${String(objects.size + 1)}\n0000000000 65535 f \n${entries}trailer\n<< /Size ${String(objects.size + 1)} /Root 1 0 R >>\nstartxref\n${String(xrefAt)}\n%%EOF\n`;

	return bytesOf(body);
}

// A JPEG whose EXIF says when it was taken ("2019:07:14 10:30:00" style): an APP1 segment with a
// little-endian TIFF header, IFD0 pointing at the EXIF IFD, and DateTimeOriginal (0x9003) in it.
export function jpegTakenAt(exifDate: string): Uint8Array {
	const date = [...Buffer.from(`${exifDate}\0`, 'ascii')];
	const exifIfdAt = 26;
	const dateAt = 44;
	const header = [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00];
	const firstIfd = [
		0x01,
		0x00,
		0x69,
		0x87,
		0x04,
		0x00,
		0x01,
		0x00,
		0x00,
		0x00,
		exifIfdAt,
		0x00,
		0x00,
		0x00,
		0x00,
		0x00,
		0x00,
		0x00,
	];
	const exifIfd = [
		0x01,
		0x00,
		0x03,
		0x90,
		0x02,
		0x00,
		date.length,
		0x00,
		0x00,
		0x00,
		dateAt,
		0x00,
		0x00,
		0x00,
		0x00,
		0x00,
		0x00,
		0x00,
	];
	const tiff = [...header, ...firstIfd, ...exifIfd, ...date];
	const exifHeader = [...Buffer.from('Exif\0\0', 'ascii')];
	const segmentLength = 2 + exifHeader.length + tiff.length;
	const [, , ...afterStart] = SAMPLE_FILES.jpeg;

	return Uint8Array.from([
		0xff,
		0xd8,
		0xff,
		0xe1,
		segmentLength >> 8,
		segmentLength & 0xff,
		...exifHeader,
		...tiff,
		...afterStart,
	]);
}

// A Word document whose body has these paragraphs, as the content index reads them.
export function wordDocumentWith(paragraphs: ReadonlyArray<string>): Uint8Array {
	const body = paragraphs.map((paragraph) => `<w:p><w:r><w:t>${paragraph}</w:t></w:r></w:p>`).join('');

	return buildZip([
		{ name: '[Content_Types].xml', content: contentTypesOf(MIME_TYPE.docxMainPart, '/word/document.xml') },
		{ name: 'word/document.xml', content: `<w:document><w:body>${body}</w:body></w:document>` },
	]);
}

// A file's first box: its size, `ftyp`, the brand twice (major and the one compatible).
function ftypBox(brand: string): Uint8Array {
	const box = Buffer.alloc(FTYP_BOX_BYTES);

	box.writeUInt32BE(FTYP_BOX_BYTES, 0);
	box.write(`ftyp${brand}`, 4, 'latin1');
	box.write(brand, 16, 'latin1');

	return new Uint8Array(box);
}

// A complete 1×1 RGB image: detection by stream reads the chunks after the header, so a
// truncated PNG would not be recognized.
function buildOnePixelPng(): Uint8Array {
	const header = Buffer.alloc(PNG_IHDR_BYTES);

	header.writeUInt32BE(1, 0);
	header.writeUInt32BE(1, 4);
	header.writeUInt8(PNG_BIT_DEPTH, 8);
	header.writeUInt8(PNG_RGB, 9);

	// One scanline: the filter byte, then one red pixel.
	const pixels = deflateSync(Buffer.from([0, 0xff, 0, 0]));
	const chunks = [pngChunk('IHDR', header), pngChunk('IDAT', pixels), pngChunk('IEND', Buffer.alloc(0))];

	return new Uint8Array(Buffer.concat([Buffer.from(PNG_SIGNATURE), ...chunks]));
}

function pngChunk(type: string, data: Buffer): Buffer {
	const length = Buffer.alloc(4);
	const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
	const checksum = Buffer.alloc(4);

	length.writeUInt32BE(data.length);
	checksum.writeUInt32BE(crc32(typeAndData));

	return Buffer.concat([length, typeAndData, checksum]);
}

function bytesOf(text: string): Uint8Array {
	return new Uint8Array(Buffer.from(text, 'utf8'));
}

function contentTypesOf(mainContentType: string, partName: string): string {
	return `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="${partName}" ContentType="${mainContentType}"/></Types>`;
}
