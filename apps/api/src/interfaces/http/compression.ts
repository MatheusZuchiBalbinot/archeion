import compress from '@fastify/compress';
import type { FastifyInstance } from 'fastify';

/**
 * Compresses every route's answer for a client that accepts it, from the plugin's 1 KB threshold,
 * where it starts to pay for the CPU. The edge passes the API's answers through uncached and
 * uncompressed, and a page of a list shrinks to a fifth: on a slow phone, most of its time on the
 * wire. Brotli at the plugin's light quality, or gzip. Registered before the routes.
 */
export async function registerCompression(app: FastifyInstance): Promise<void> {
	await app.register(compress, { encodings: ['br', 'gzip'] });
}
