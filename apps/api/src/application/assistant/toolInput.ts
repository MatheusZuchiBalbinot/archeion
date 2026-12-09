import { z } from 'zod';

import { JSON_TYPE } from '../../constants/archeion';
import type { ToolInputSchema, ToolProperty } from '../ai/assistantModel';

export type ParsedToolInput<T> =
	{ readonly success: true; readonly data: T } | { readonly success: false; readonly problem: string };

type JsonProperty = z.core.JSONSchema.JSONSchema;

export const NO_INPUT: ToolInputSchema = { type: 'object', properties: {}, required: [], additionalProperties: false };

/**
 * Derived from the schema the tool parses its input with, so the two never drift. Only the keywords the provider's
 * strict mode takes come through; the rest (a pattern, a length) still holds through that parse. Throws on a field it
 * cannot describe, when the tools are built, never in a conversation.
 */
export function toolInputSchemaOf(schema: z.ZodObject): ToolInputSchema {
	const jsonSchema = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
	const entries = Object.entries(jsonSchema.properties ?? {});
	const properties = Object.fromEntries(entries.map(([name, property]) => [name, toolPropertyOf(name, property)]));

	return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

// The problem goes back to the model, which can fix the call and try again.
export function parseToolInput<TSchema extends z.ZodType>(
	schema: TSchema,
	input: unknown,
): ParsedToolInput<z.output<TSchema>> {
	const parsed = schema.safeParse(input);

	if (!parsed.success) {
		return { success: false, problem: `invalid input: ${z.prettifyError(parsed.error)}` };
	}

	return { success: true, data: parsed.data };
}

function toolPropertyOf(name: string, property: JsonProperty | boolean): ToolProperty {
	const isDescribed = typeof property === 'object' && property.description !== undefined;

	if (!isDescribed) {
		throw new Error(`The tool field "${name}" has no description for the model`);
	}

	const description = property.description ?? '';

	if (property.type === JSON_TYPE.string) {
		return property.enum === undefined
			? { type: JSON_TYPE.string, description }
			: { type: JSON_TYPE.string, description, enum: property.enum.map(String) };
	}

	if (property.type === JSON_TYPE.integer && property.minimum !== undefined) {
		return { type: JSON_TYPE.integer, description, minimum: property.minimum };
	}

	const { items, maxItems } = property;
	const hasStringItems = typeof items === 'object' && !Array.isArray(items) && items.type === JSON_TYPE.string;
	const isBoundedStringArray = property.type === JSON_TYPE.array && hasStringItems && maxItems !== undefined;

	if (isBoundedStringArray) {
		return { type: JSON_TYPE.array, description, items: { type: JSON_TYPE.string }, maxItems };
	}

	throw new Error(`The tool field "${name}" has a shape the model cannot be told about`);
}
