import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineCollection } from '@nuxt/content';
import { createJiti } from 'jiti';

type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };
type Schema = {
  type?: string | string[];
  properties?: Record<string, Schema>;
  required?: string[];
  enum?: JsonValue[];
  const?: JsonValue;
  default?: JsonValue;
  items?: Schema;
  additionalProperties?: Schema | boolean;
  anyOf?: Schema[];
  oneOf?: Schema[];
  allOf?: Schema[];
  format?: string;
  description?: string;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  pattern?: string;
};

const require = createRequire(import.meta.url);
const contentRequire = createRequire(require.resolve('@nuxt/content'));

export async function pageShape(layer: string) {
  const sourcesFile = join(layer, 'build/sources/sources.ts');
  try {
    // This is the converter Content registers in Nuxt setup for its exported z.
    const { getContext } = await import(
      pathToFileURL(contentRequire.resolve('unctx')).href
    );
    const { zodToJsonSchema, ignoreOverride } = await import(
      pathToFileURL(contentRequire.resolve('zod-to-json-schema')).href
    );
    getContext('@nuxt/content:validators-context')
      .use()
      .set('zod3', {
        toJSONSchema: (schema: unknown, name: string) =>
          zodToJsonSchema(schema, {
            name,
            $refStrategy: 'none',
            dateStrategy: 'format:date',
            // The storage converter describes a literal null as an object.
            override: (definition: { typeName: string; value?: unknown }) =>
              definition.typeName === 'ZodLiteral' && definition.value === null
                ? { type: 'null' }
                : ignoreOverride
          })
      });
    const loader = createJiti(import.meta.url, {
      fsCache: false,
      moduleCache: false
    });
    const { pageSchema } = await loader.import<{
      pageSchema: NonNullable<Parameters<typeof defineCollection>[0]['schema']>;
    }>(sourcesFile);
    const collection = defineCollection({ type: 'page', schema: pageSchema });
    const schema = collection.extendedSchema.definitions.__SCHEMA__ as Schema;
    if (!schema.properties || !schema.required)
      throw new Error('Content did not return a page object schema');
    return { fields: schema.properties, required: schema.required };
  } catch (error) {
    throw new Error(
      `${sourcesFile}: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

// JSON Schema describes stored rows. Required keys in a nested object remain
// visible even when the author can omit the top-level frontmatter field.
export function schemaType(schema: Schema): string {
  const union = schema.anyOf ?? schema.oneOf;
  if (union) return union.map(schemaType).join(' | ');
  if (schema.allOf) return schema.allOf.map(schemaType).join(' & ');
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.enum)
    return schema.enum.map((value) => JSON.stringify(value)).join(' | ');
  if (Array.isArray(schema.type)) return schema.type.join(' | ');
  if (schema.type === 'array') {
    return `Array<${schema.items ? schemaType(schema.items) : 'unknown'}>`;
  }
  if (schema.type === 'object') {
    const properties = Object.entries(schema.properties ?? {}).map(
      ([name, value]) =>
        `${name}${schema.required?.includes(name) ? '' : '?'}: ${schemaType(value)}`
    );
    if (
      schema.additionalProperties &&
      typeof schema.additionalProperties === 'object'
    ) {
      properties.push(
        `[key: string]: ${schemaType(schema.additionalProperties)}`
      );
    } else if (
      schema.additionalProperties === true ||
      (!schema.properties && schema.additionalProperties !== false)
    ) {
      properties.push('[key: string]: unknown');
    }
    return `{ ${properties.join('; ')} }`;
  }
  if (!schema.type) {
    if (
      Object.keys(schema).every(
        (key) =>
          key === 'description' || key === 'default' || key === '$content'
      )
    )
      return 'unknown';
    throw new Error(`Unsupported field schema ${JSON.stringify(schema)}`);
  }
  const limits = [
    schema.format && `format ${schema.format}`,
    schema.minimum !== undefined && `minimum ${schema.minimum}`,
    schema.maximum !== undefined && `maximum ${schema.maximum}`,
    schema.minLength !== undefined && `min length ${schema.minLength}`,
    schema.maxLength !== undefined && `max length ${schema.maxLength}`,
    schema.minItems !== undefined && `min items ${schema.minItems}`,
    schema.maxItems !== undefined && `max items ${schema.maxItems}`,
    schema.pattern && `pattern ${schema.pattern}`
  ].filter(Boolean);
  return schema.type + (limits.length ? ` (${limits.join(', ')})` : '');
}

export function readVersion(layer: string): string {
  const file = join(layer, 'package.json');
  const { version } = JSON.parse(readFileSync(file, 'utf8')) as {
    version?: unknown;
  };
  if (
    typeof version !== 'string' ||
    !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version)
  ) {
    throw new Error(`${file}: invalid Duxt package version`);
  }
  return version;
}
