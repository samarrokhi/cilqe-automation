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
  const jsonSchemaDir = path.join(ROOT, 'contracts', 'jsonschema');
  const targetDir = path.join(outDir, 'schemas');
  await ensureDir(targetDir);

  const files = (await fs.readdir(jsonSchemaDir)).filter((f) => f.endsWith('.json')).sort();
  const exports = [];
  const schemasByFile = {};

  for (const file of files) {
    const base = file.replace(/\.json$/, '');
    const schemaPath = path.join(jsonSchemaDir, file);
    const raw = await fs.readFile(schemaPath, 'utf8');
    const schema = JSON.parse(raw);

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

    // Deduplicate repeated exported type/interface definitions pulled via $ref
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
      path.join(targetDir, `${base}.ts`),
      HEADER + deduped.join('\n\n') + '\n',
      'utf8',
    );

    exports.push(`export * from './schemas/${base}.js';`);
    schemasByFile[file] = { base, schema };
  }

  return { exports, schemasByFile };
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

const VALIDATOR_EXPORTS = [
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CatalogSearchRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'HydrateCatalogFamiliesRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CatalogFamilyVariantsRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CatalogFamilyPrintZonesRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'ResolveSupplierProductRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CatalogVariantPricesRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'ResolvePrintProfilesRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateStudioBlankCalibrationRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'PreviewStudioBlankRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'BlankFamilyReadinessRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CreateMockupRenderJobRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'GenerateGuidedMockupPreviewRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'SynthesizePatternedBlankRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CreateProductOfferRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateProductOfferRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'RefreshOfferPricesRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateOfferPricingRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateOfferCreativeRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CreateProductBundleRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateProductBundleRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'AddBundleItemRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateBundleItemRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'RefreshBundlePricesRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateBundlePricingRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateBundleItemCreativeRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'TransitionOfferStatusRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CreateProductTemplateRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateProductTemplateRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CreateOfferFromTemplateRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'AddTemplateToBundleRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'GenerateCalibrationGridRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'VerifyPrintZoneSampleRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'AdminSpecOverrideRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'CreateProductDraftRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'UpdateProductDraftRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'SubmitReviewDecisionRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'EditAndApproveReviewRequest' },
  { file: 'domain-primitives.json', base: 'domain-primitives', def: 'PublishToShopifyRequest' },
  { file: 'auth.json', base: 'auth', def: 'UserProfileDto' },
  { file: 'auth.json', base: 'auth', def: 'CreateUserRequest' },
  { file: 'auth.json', base: 'auth', def: 'UpdateUserRolesRequest' },
  { file: 'auth.json', base: 'auth', def: 'LinkSlackUserRequest' },
  { file: 'auth.json', base: 'auth', def: 'InternalTokenResponse' },
];

async function generateValidators(outDir, schemasByFile) {
  const activeExports = VALIDATOR_EXPORTS.filter(
    (item) => schemasByFile[item.file]?.schema?.definitions?.[item.def],
  );

  const importsByBase = new Map();
  for (const item of activeExports) {
    const list = importsByBase.get(item.base) ?? [];
    list.push(item.def);
    importsByBase.set(item.base, list);
  }

  const typeImportLines = [...importsByBase.entries()]
    .map(
      ([base, defs]) =>
        `import type {\n  ${defs.join(',\n  ')},\n} from './schemas/${base}.js';`,
    )
    .join('\n');

  const schemaEntries = Object.entries(schemasByFile).sort(([a], [b]) => a.localeCompare(b));
  const schemaDecls = schemaEntries
    .map(([file, { base }]) => {
      const constName = `${toUpperSnakeCase(base)}_SCHEMA`;
      return `const ${constName} = ${JSON.stringify(schemasByFile[file].schema, null, 2)} as const;`;
    })
    .join('\n\n');

  const addSchemaLines = schemaEntries
    .map(([file, { base }]) => {
      const constName = `${toUpperSnakeCase(base)}_SCHEMA`;
      return `ajv.addSchema(${constName}, '${file}');`;
    })
    .join('\n');

  const validatorLines = activeExports
    .map(
      (item) =>
        `export const validate${item.def} = makeValidator<${item.def}>('${item.file}', '${item.def}');`,
    )
    .join('\n');

  const content = `${HEADER}import { Ajv, type ErrorObject } from 'ajv';
import addFormatsModule from 'ajv-formats';
${typeImportLines}

const addFormats = addFormatsModule as unknown as (ajv: Ajv) => Ajv;

${schemaDecls}

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
${addSchemaLines}

export interface ValidationOutcome<T> {
  ok: boolean;
  data?: T;
  errors?: ErrorObject[];
}

function makeValidator<T>(schemaFile: string, defName: string) {
  const validate = ajv.getSchema<T>(\`\${schemaFile}#/definitions/\${defName}\`);
  if (!validate) {
    throw new Error(\`Missing compiled schema definition: \${schemaFile}#\${defName}\`);
  }
  return (input: unknown): ValidationOutcome<T> => {
    if (validate(input)) {
      return { ok: true, data: input as T };
    }
    return { ok: false, errors: validate.errors ?? [] };
  };
}

${validatorLines}
`;
  await fs.writeFile(path.join(outDir, 'validators.ts'), content, 'utf8');
}

function toCamelCase(str) {
  return str.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function toUpperSnakeCase(str) {
  return str.replace(/-/g, '_').toUpperCase();
}

async function main() {
  const outDir = parseArgs(process.argv.slice(2));
  await fs.rm(outDir, { recursive: true, force: true });
  await ensureDir(outDir);

  const openapiExports = await generateOpenApi(outDir);
  const { exports: jsonSchemaExports, schemasByFile } = await generateJsonSchemas(outDir);
  await generateAsyncApiEvents(outDir);
  await generateValidators(outDir, schemasByFile);

  const indexContent = [
    HEADER.trimEnd(),
    '',
    ...openapiExports,
    ...jsonSchemaExports,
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
