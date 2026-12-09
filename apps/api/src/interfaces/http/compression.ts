import compress from '@fastify/compress';
import type { FastifyInstance } from 'fastify';

/**
 * From the plugin's 1 KB threshold, where it starts to pay for the CPU. The edge passes the API's answers through
 * uncompressed, and a page of a list shrinks to a fifth: on a slow phone, most of its time on the wire.
 */
export async function registerCompression(app: FastifyInstance): Promise<void> {
	await app.register(compress, { encodings: ['br', 'gzip'] });
}
