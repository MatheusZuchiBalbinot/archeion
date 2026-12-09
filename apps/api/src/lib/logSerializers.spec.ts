import { describe, expect, it } from 'vitest';

import { serializeError } from './logSerializers';

const EMAIL = 'ana@example.com';
const FILE_NAME = 'demissao-joao-silva.pdf';

// The two shapes a database failure reaches the logs in: the query builder's wrapper, with the
// statement's values in its message and fields, and the driver's own error, with the row in `detail`.
function driverError(): Error {
	return Object.assign(new Error(`invalid input syntax: "${FILE_NAME}"`), {
		code: '23505',
		severity: 'ERROR',
		detail: `Key (name_key)=(${FILE_NAME}) already exists.`,
		constraint: 'nodes_unique_name_in_parent',
		table: 'nodes',
		routine: '_bt_check_unique',
	});
}

function queryBuilderError(): Error {
	const query = 'insert into users (email) values ($1)';
	const params = [EMAIL];

	return Object.assign(new Error(`Failed query: ${query}\nparams: ${params.join(',')}`, { cause: driverError() }), {
		name: 'DrizzleQueryError',
		query,
		params,
	});
}

describe('serializeError', () => {
	it('keeps where a database failure happened and none of the values it was given', () => {
		const serialized = JSON.stringify(serializeError(queryBuilderError()));

		expect(serialized).toContain('insert into users (email) values ($1)');
		expect(serialized).toContain('nodes_unique_name_in_parent');
		expect(serialized).not.toContain(EMAIL);
		expect(serialized).not.toContain(FILE_NAME);
	});

	it('leaves out the row a driver error quotes', () => {
		const serialized = serializeError(driverError());

		expect(serialized).toMatchObject({
			driver: { code: '23505', constraint: 'nodes_unique_name_in_parent', table: 'nodes' },
		});
		expect(JSON.stringify(serialized)).not.toContain(FILE_NAME);
	});

	it('logs any other error as pino would, message included', () => {
		expect(serializeError(new Error('storage is down'))).toMatchObject({ type: 'Error', message: 'storage is down' });
	});
});
