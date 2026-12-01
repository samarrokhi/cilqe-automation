import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const GENERATED_DIR = path.join(ROOT, 'packages', 'generated-types', 'src');

async function collectFiles(dir, baseDir = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const map = new Map();
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = await collectFiles(full, baseDir);
      for (const [k, v] of sub) map.set(k, v);
    } else {
      map.set(path.relative(baseDir, full), await fs.readFile(full, 'utf8'));
    }
  }
  return map;
}

async function main() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cilqe-codegen-check-'));
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'codegen.mjs'), '--out', tmpDir], {
      cwd: ROOT,
      stdio: 'pipe',
    });

    let actual;
    try {
      actual = await collectFiles(GENERATED_DIR);
    } catch {
      console.error(
        '[contracts:check] FAILED: packages/generated-types/src does not exist. Run `pnpm contracts:codegen`.',
      );
      process.exit(1);
    }

    const expected = await collectFiles(tmpDir);
    const diffs = [];

    for (const [rel, expContent] of expected) {
      if (!actual.has(rel)) {
        diffs.push(`Missing generated file: ${rel}`);
      } else if (actual.get(rel) !== expContent) {
        diffs.push(`Content drift in generated file: ${rel}`);
      }
    }
    for (const rel of actual.keys()) {
      if (!expected.has(rel)) {
        diffs.push(`Unexpected extra file in generated-types/src: ${rel}`);
      }
    }

    if (diffs.length > 0) {
      console.error('[contracts:check] FAILED: Contract codegen drift detected:');
      for (const d of diffs) console.error(`  - ${d}`);
      console.error('Run `pnpm contracts:codegen` to regenerate packages/generated-types/src.');
      process.exit(1);
    }

    console.log('[contracts:check] OK: packages/generated-types/src matches contracts/.');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[contracts:check] FAILED:', err);
  process.exit(1);
});
