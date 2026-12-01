import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';
import { compile } from 'json-schema-to-typescript';
import { parse as parseYaml } from 'yaml';

const HEADER =
  '/* AUTO-GENERATED — DO NOT EDIT MANUALLY. Update contracts/ and run pnpm contracts:codegen. */\n\n';

const ROOT = process.cwd();

function parseArgs(argv) {
  const outIdx = argv.indexOf('--out');
  if (outIdx !== -1 && argv[outIdx + 1]) {
    return path.resolve(ROOT, argv[outIdx + 1]);
  }
  return path.join(ROOT, 'packages', 'generated-types', 'src');
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function generateOpenApi(outDir) {
  const openapiDir = path.join(ROOT, 'contracts', 'openapi');
  const targetDir = path.join(outDir, 'openapi');
  await ensureDir(targetDir);

  const files = (await fs.readdir(openapiDir)).filter((f) => f.endsWith('.yaml') || f.endsWith('.yml')).sort();
  const exports = [];
  for (const file of files) {
    const base = file.replace(/\.(yaml|yml)$/, '');
    const fullPath = path.join(openapiDir, file);
    const ast = await openapiTS(pathToFileURL(fullPath));
    const content = HEADER + astToString(ast);
    await fs.writeFile(path.join(targetDir, `${base}.ts`), content, 'utf8');
    exports.push(`export * as ${toCamelCase(base)}Api from './openapi/${base}.js';`);
  }
  return exports;
}

async function generateJsonSchemas(outDir) {
  const schemaPath = path.join(ROOT, 'contracts', 'jsonschema', 'domain-primitives.json');
  const raw = await fs.readFile(schemaPath, 'utf8');
  const schema = JSON.parse(raw);

  const targetDir = path.join(outDir, 'schemas');
  await ensureDir(targetDir);

  const chunks = [];
  for (const [defName, defSchema] of Object.entries(schema.definitions ?? {})) {
    const compiled = await compile(
      {
        $schema: schema.$schema,
        title: defName,
        definitions: schema.definitions,
        ...defSchema,
      },
      defName,
      {
        bannerComment: '',
        unreachableDefinitions: false,
        declareExternallyReferenced: false,
      },
    );
    chunks.push(compiled.trim());
  }

  // Deduplicate repeated exported type/interface definitions if $ref pulled PrintArea in twice
  const seen = new Set();
  const deduped = [];
  for (const chunk of chunks) {
    const blocks = chunk.split(/\n(?=export (?:interface|type) )/);
    for (const block of blocks) {
      const match = block.match(/^export (?:interface|type) ([A-Za-z0-9_]+)/);
      if (match) {
        if (seen.has(match[1])) continue;
        seen.add(match[1]);
      }
      deduped.push(block);
    }
  }

  await fs.writeFile(
    path.join(targetDir, 'domain-primitives.ts'),
    HEADER + deduped.join('\n\n') + '\n',
    'utf8',
  );

  return schema;
}

async function generateAsyncApiEvents(outDir) {
  const asyncApiPath = path.join(ROOT, 'contracts', 'asyncapi', 'events.yaml');
  const doc = parseYaml(await fs.readFile(asyncApiPath, 'utf8'));
  const targetDir = path.join(outDir, 'events');
  await ensureDir(targetDir);

  const chunks = [];
  for (const [msgName, msg] of Object.entries(doc.components?.messages ?? {})) {
    const compiled = await compile(
      {
        $schema: 'http://json-schema.org/draft-07/schema#',
        title: msgName,
        ...msg.payload,
      },
      msgName,
      { bannerComment: '' },
    );
    chunks.push(compiled.trim());
  }

  await fs.writeFile(
    path.join(targetDir, 'events.ts'),
    HEADER + chunks.join('\n\n') + '\n',
    'utf8',
  );
}

async function generateValidators(outDir, domainPrimitivesSchema) {
  const schemaLiteral = JSON.stringify(domainPrimitivesSchema, null, 2);
  const content = `${HEADER}import { Ajv, type ErrorObject } from 'ajv';
import addFormatsModule from 'ajv-formats';
import type {
  BlankTemplateDto,
  CreateBlankTemplateRequest,
  PrintArea,
} from './schemas/domain-primitives.js';

const addFormats = addFormatsModule as unknown as (ajv: Ajv) => Ajv;

const DOMAIN_PRIMITIVES_SCHEMA = ${schemaLiteral} as const;

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(DOMAIN_PRIMITIVES_SCHEMA, 'domain-primitives.json');

export interface ValidationOutcome<T> {
  ok: boolean;
  data?: T;
  errors?: ErrorObject[];
}

function makeValidator<T>(defName: string) {
  const validate = ajv.getSchema<T>(\`domain-primitives.json#/definitions/\${defName}\`);
  if (!validate) {
    throw new Error(\`Missing compiled schema definition: \${defName}\`);
  }
  return (input: unknown): ValidationOutcome<T> => {
    if (validate(input)) {
      return { ok: true, data: input as T };
    }
    return { ok: false, errors: validate.errors ?? [] };
  };
}

export const validatePrintArea = makeValidator<PrintArea>('PrintArea');
export const validateBlankTemplateDto = makeValidator<BlankTemplateDto>('BlankTemplateDto');
export const validateCreateBlankTemplateRequest = makeValidator<CreateBlankTemplateRequest>(
  'CreateBlankTemplateRequest',
);
`;
  await fs.writeFile(path.join(outDir, 'validators.ts'), content, 'utf8');
}

function toCamelCase(str) {
  return str.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

async function main() {
  const outDir = parseArgs(process.argv.slice(2));
  await fs.rm(outDir, { recursive: true, force: true });
  await ensureDir(outDir);

  const openapiExports = await generateOpenApi(outDir);
  const domainSchema = await generateJsonSchemas(outDir);
  await generateAsyncApiEvents(outDir);
  await generateValidators(outDir, domainSchema);

  const indexContent = [
    HEADER.trimEnd(),
    '',
    ...openapiExports,
    "export * from './schemas/domain-primitives.js';",
    "export * from './events/events.js';",
    "export * from './validators.js';",
    '',
  ].join('\n');

  await fs.writeFile(path.join(outDir, 'index.ts'), indexContent, 'utf8');
  console.log(`[contracts:codegen] Generated types and validators into ${path.relative(ROOT, outDir)}`);
}

main().catch((err) => {
  console.error('[contracts:codegen] FAILED:', err);
  process.exit(1);
});
