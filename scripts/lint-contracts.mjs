import fs from 'node:fs/promises';
import path from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { parse as parseYaml } from 'yaml';

const ROOT = process.cwd();
const CONTRACTS_DIR = path.join(ROOT, 'contracts');

async function listFiles(dir, extList) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(full, extList)));
    } else if (extList.some((ext) => entry.name.endsWith(ext))) {
      files.push(full);
    }
  }
  return files.sort();
}

async function main() {
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);

  const jsonSchemas = await listFiles(path.join(CONTRACTS_DIR, 'jsonschema'), ['.json']);
  for (const file of jsonSchemas) {
    const raw = await fs.readFile(file, 'utf8');
    const schema = JSON.parse(raw);
    ajv.compile(schema);
    if (schema.definitions) {
      for (const [defName, defSchema] of Object.entries(schema.definitions)) {
        ajv.compile({
          $schema: schema.$schema,
          definitions: schema.definitions,
          ...defSchema,
          $id: undefined,
        });
        console.log(`[contracts:lint] OK jsonschema ${path.relative(ROOT, file)}#${defName}`);
      }
    }
  }

  const openApiFiles = await listFiles(path.join(CONTRACTS_DIR, 'openapi'), ['.yaml', '.yml']);
  for (const file of openApiFiles) {
    const doc = parseYaml(await fs.readFile(file, 'utf8'));
    if (!doc?.openapi || !String(doc.openapi).startsWith('3.1')) {
      throw new Error(`OpenAPI spec must declare openapi 3.1.x: ${path.relative(ROOT, file)}`);
    }
    if (!doc?.info?.title || !doc?.info?.version || !doc?.paths) {
      throw new Error(`OpenAPI spec missing info/paths: ${path.relative(ROOT, file)}`);
    }
    console.log(`[contracts:lint] OK openapi ${path.relative(ROOT, file)}`);
  }

  const asyncApiFiles = await listFiles(path.join(CONTRACTS_DIR, 'asyncapi'), ['.yaml', '.yml']);
  for (const file of asyncApiFiles) {
    const doc = parseYaml(await fs.readFile(file, 'utf8'));
    if (!doc?.asyncapi || !String(doc.asyncapi).startsWith('3.')) {
      throw new Error(`AsyncAPI spec must declare asyncapi 3.x: ${path.relative(ROOT, file)}`);
    }
    if (!doc?.info?.title || !doc?.channels || !doc?.components?.messages) {
      throw new Error(`AsyncAPI spec missing info/channels/messages: ${path.relative(ROOT, file)}`);
    }
    for (const [msgName, msg] of Object.entries(doc.components.messages)) {
      if (!msg?.payload) {
        throw new Error(`AsyncAPI message ${msgName} missing payload in ${path.relative(ROOT, file)}`);
      }
      ajv.compile(msg.payload);
      console.log(`[contracts:lint] OK asyncapi ${path.relative(ROOT, file)}#${msgName}`);
    }
  }
}

main().catch((err) => {
  console.error('[contracts:lint] FAILED:', err);
  process.exit(1);
});
