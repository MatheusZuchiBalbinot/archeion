import { crc32, deflateSync } from 'node:zlib';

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
const OFFICE = 'application/vnd.openxmlformats-officedocument';
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_IHDR_BYTES = 13;
const PNG_BIT_DEPTH = 8;
const PNG_RGB = 2;

// Real bytes for each allowed format, as small as the magic-byte detection accepts them, and
// impostors: the same bytes under the wrong name.
export const SAMPLE_FILES = {
	pdf: bytesOf('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n'),
	png: buildOnePixelPng(),
	jpeg: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]),
	executable: Uint8Array.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff, 0, 0]),
	text: bytesOf('Contas de outubro\nluz;água;internet\n'),
	textWithNul: Uint8Array.from([0x61, 0x62, 0x00, 0x63]),
	invalidUtf8: Uint8Array.from([0x61, 0xc3, 0x28, 0x62]),
	zip: buildZip([{ name: 'leia-me.txt', content: 'olá' }]),
	docx: buildZip([
		{ name: '[Content_Types].xml', content: contentTypesOf(`${OFFICE}.wordprocessingml.document.main+xml`, '/word/document.xml') },
		{ name: 'word/document.xml', content: '<w:document/>' },
	]),
	xlsx: buildZip([
		{ name: '[Content_Types].xml', content: contentTypesOf(`${OFFICE}.spreadsheetml.sheet.main+xml`, '/xl/workbook.xml') },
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
