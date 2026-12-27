import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const ADL_DIR = path.join(ROOT, 'adl');

const SERVICE_OWNED_SQL_SCHEMAS: Readonly<Record<string, readonly string[]>> = {
  identity: ['auth'],
  'catalog-templates': ['catalog'],
  commerce: ['commerce'],
  'creative-studio': ['creative'],
  'staging-hitl': ['hitl'],
  merchandising: ['merchandising'],
  workflows: [],
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectFiles(dir: string, extensions: readonly string[], acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === '.next' ||
      entry.name === '.turbo'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, extensions, acc);
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      acc.push(full);
    }
  }
  return acc;
}

function listWorkspaceDirs(subdir: string): string[] {
  const dir = path.join(ROOT, subdir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

export function validateAdlContent(fileLabel: string, content: string): string[] {
  const errors: string[] = [];
  const lines = content.split(/\r?\n/);

  let hasDescription = false;
  let hasCategory = false;
  let hasType = false;
  let hasCapabilityHeader = false;
  let hasDefineSystem = false;
  let hasAssert = false;
  let systemIndent: number | null = null;
  let activeScopeIndent: number | null = null;
  let foreachDepth = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const lineNo = i + 1;

    if (line.includes('\t')) {
      errors.push(`${fileLabel}:${lineNo}: Tab character found; ADL requires 4-space indentation.`);
    }

    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#') || trimmed.startsWith('//')) {
      continue;
    }

    const leadingSpaces = line.length - line.trimStart().length;

    if (trimmed.startsWith('DESCRIPTION ')) hasDescription = true;
    if (trimmed.startsWith('CATEGORY ')) hasCategory = true;
    if (trimmed.startsWith('TYPE ')) hasType = true;
    if (trimmed.startsWith('CAPABILITY ')) hasCapabilityHeader = true;
    if (trimmed.startsWith('DEFINE SYSTEM ')) {
      hasDefineSystem = true;
      systemIndent = leadingSpaces;
    }
    if (trimmed.startsWith('ASSERT(')) hasAssert = true;

    if (
      trimmed.startsWith('DEFINE ') ||
      trimmed.startsWith('FOREACH ') ||
      trimmed.startsWith('ASSERT(') ||
      trimmed === 'END'
    ) {
      if (leadingSpaces % 4 !== 0) {
        errors.push(
          `${fileLabel}:${lineNo}: Directive/assertion indentation (${leadingSpaces}) must be a multiple of 4 spaces.`,
        );
      }
    }

    if (/^FOREACH\b.*\bDO$/.test(trimmed)) {
      foreachDepth++;
    } else if (trimmed === 'END') {
      foreachDepth--;
      if (foreachDepth < 0) {
        errors.push(`${fileLabel}:${lineNo}: Stray 'END' without matching 'FOREACH ... DO'.`);
        foreachDepth = 0;
      }
    }

    if (/\bASSERT\s+\(/.test(trimmed)) {
      errors.push(`${fileLabel}:${lineNo}: Space before '(' in ASSERT(...); write ASSERT(...) with no space.`);
    }

    if (/\bIS\s+ONLY\s+DEPENDENT\s+ON\b/.test(trimmed)) {
      errors.push(
        `${fileLabel}:${lineNo}: Avoid 'IS ONLY DEPENDENT ON'; pair 'IS DEPENDENT ON' with explicit 'HAS NO DEPENDENCY ON'.`,
      );
    }

    if (/^DEFINE\s+CONST\s+[A-Z0-9_]+\s+AS\b/.test(trimmed)) {
      errors.push(`${fileLabel}:${lineNo}: DEFINE CONST must use '=' instead of 'AS'.`);
    }

    if (/(?:postgresql|postgres|mysql|mongodb(?:\+srv)?|redis):\/\//i.test(trimmed)) {
      errors.push(`${fileLabel}:${lineNo}: Do not leak database connection strings into ADL.`);
    }

    if (trimmed.startsWith('DEFINE SERVICE ') || trimmed.startsWith('DEFINE DOMAIN ')) {
      activeScopeIndent = leadingSpaces;
    } else if (trimmed.startsWith('DEFINE DATABASE ')) {
      const nestedUnderScope = activeScopeIndent !== null && leadingSpaces > activeScopeIndent;
      const deeperThanSystem = systemIndent !== null && leadingSpaces > systemIndent + 4;
      if (nestedUnderScope || deeperThanSystem) {
        errors.push(
          `${fileLabel}:${lineNo}: DEFINE DATABASE must be declared at system level, not nested under DEFINE SERVICE or DEFINE DOMAIN.`,
        );
      }
    } else if (trimmed.startsWith('DEFINE ') && activeScopeIndent !== null && leadingSpaces <= activeScopeIndent) {
      activeScopeIndent = null;
    }
  }

  if (foreachDepth > 0) {
    errors.push(`${fileLabel}: Unclosed 'FOREACH ... DO' block (missing 'END').`);
  }
  if (!hasDescription) {
    errors.push(`${fileLabel}: Missing DESCRIPTION metadata directive.`);
  }
  if (!hasCategory && !(hasType && hasCapabilityHeader)) {
    errors.push(`${fileLabel}: Missing CATEGORY directive (or TYPE + CAPABILITY header for capability files).`);
  }
  if (!hasDefineSystem) {
    errors.push(`${fileLabel}: Missing DEFINE SYSTEM directive.`);
  }
  if (!hasAssert) {
    errors.push(`${fileLabel}: Missing ASSERT(...) statement.`);
  }

  return errors;
}

export function checkTestFileIntegrity(fileLabel: string, content: string): string[] {
  const errors: string[] = [];
  const exp = 'expect';
  const tautologyPatterns: ReadonlyArray<{ regex: RegExp; label: string }> = [
    { regex: /\bexpect\(\s*true\s*\)\.toBe\(\s*true\s*\)/, label: `${exp}(true).toBe(true)` },
    { regex: /\bexpect\(\s*false\s*\)\.toBe\(\s*false\s*\)/, label: `${exp}(false).toBe(false)` },
    { regex: /\bexpect\(\s*1\s*\)\.toBe\(\s*1\s*\)/, label: `${exp}(1).toBe(1)` },
    { regex: /\bexpect\(\s*0\s*\)\.toBe\(\s*0\s*\)/, label: `${exp}(0).toBe(0)` },
    { regex: /\bexpect\(\s*true\s*\)\.toEqual\(\s*true\s*\)/, label: `${exp}(true).toEqual(true)` },
    { regex: /\bexpect\(\s*true\s*\)\.toBeTruthy\(\s*\)/, label: `${exp}(true).toBeTruthy()` },
  ];

  for (const { regex, label } of tautologyPatterns) {
    if (regex.test(content)) {
      errors.push(`${fileLabel}: Tautology assertion detected (${label}).`);
    }
  }

  const hasTestCases = /\b(?:it|test)\s*\(/.test(content);
  const hasAssertions = /\b(?:expect|assert)\s*(?:\(|\.)/.test(content);
  if (hasTestCases && !hasAssertions) {
    errors.push(`${fileLabel}: Defines test cases without any expect(...) or assert(...) calls.`);
  }

  return errors;
}

describe('Architecture Definition Language (ADL) Fitness Tests', () => {
  it('validates all .adl files under adl/ against Richards & Ford syntax rules', () => {
    expect(fs.existsSync(ADL_DIR)).toBe(true);
    const adlFiles = collectFiles(ADL_DIR, ['.adl']).sort();
    expect(adlFiles.length).toBeGreaterThanOrEqual(9);

    const allErrors: string[] = [];
    for (const file of adlFiles) {
      const rel = path.relative(ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      allErrors.push(...validateAdlContent(rel, content));
    }

    expect(allErrors).toEqual([]);
  });

  it('keeps adl/system.adl and adl/structure/*.adl bidirectionally synced with services, packages, apps, and adapters', () => {
    const systemAdlPath = path.join(ADL_DIR, 'system.adl');
    const systemContent = fs.readFileSync(systemAdlPath, 'utf8');

    const serviceDirs = listWorkspaceDirs('services');
    const packageDirs = listWorkspaceDirs('packages');
    const appDirs = listWorkspaceDirs('apps');

    expect(serviceDirs.length).toBeGreaterThanOrEqual(2);
    expect(packageDirs.length).toBeGreaterThanOrEqual(2);
    expect(appDirs.length).toBeGreaterThanOrEqual(1);

    for (const svc of serviceDirs) {
      expect(systemContent).toMatch(new RegExp(`DEFINE\\s+SERVICE\\s+.+?\\s+AS\\s+services/${escapeRegex(svc)}\\b`));
      const svcAdlPath = path.join(ADL_DIR, 'structure', `${svc}.adl`);
      expect(fs.existsSync(svcAdlPath)).toBe(true);

      const svcAdlContent = fs.readFileSync(svcAdlPath, 'utf8');
      const svcRoot = path.join(ROOT, 'services', svc);

      // Every src/... path declared inside adl/structure/<svc>.adl must exist on disk
      for (const match of svcAdlContent.matchAll(/\bAS\s+(src\/[a-zA-Z0-9_/-]+)\b/g)) {
        const relSrcPath = match[1];
        if (!relSrcPath) continue;
        expect(fs.existsSync(path.join(svcRoot, relSrcPath))).toBe(true);
      }

      // Every adapter directory under src/infrastructure/adapters/ must be declared in adl/structure/<svc>.adl
      const adaptersDir = path.join(svcRoot, 'src', 'infrastructure', 'adapters');
      if (fs.existsSync(adaptersDir)) {
        const adapterDirs = fs
          .readdirSync(adaptersDir, { withFileTypes: true })
          .filter((d) => d.isDirectory() && d.name !== '__tests__')
          .map((d) => d.name);

        for (const adapter of adapterDirs) {
          expect(svcAdlContent).toMatch(
            new RegExp(`DEFINE\\s+COMPONENT\\s+.+?\\s+AS\\s+src/infrastructure/adapters/${escapeRegex(adapter)}\\b`),
          );
        }
      }
    }

    for (const pkg of packageDirs) {
      expect(systemContent).toMatch(new RegExp(`DEFINE\\s+LIBRARY\\s+.+?\\s+AS\\s+packages/${escapeRegex(pkg)}\\b`));
    }

    for (const app of appDirs) {
      expect(systemContent).toMatch(
        new RegExp(`DEFINE\\s+(?:SERVICE|APP)\\s+.+?\\s+AS\\s+apps/${escapeRegex(app)}\\b`),
      );
    }

    // Reverse check: every physical workspace path declared in system.adl exists on disk
    const declaredPathRegex = /\bAS\s+((?:services|packages|apps)\/[a-z0-9-]+)\b/g;
    for (const match of systemContent.matchAll(declaredPathRegex)) {
      const relTarget = match[1];
      if (!relTarget) continue;
      expect(fs.existsSync(path.join(ROOT, relTarget))).toBe(true);
    }
  });

  it('keeps adl/coupling/integration-coupling.adl synced with quantum membership for all services and apps', () => {
    const couplingPath = path.join(ADL_DIR, 'coupling', 'integration-coupling.adl');
    const couplingContent = fs.readFileSync(couplingPath, 'utf8');

    const declaredQuanta = new Set<string>();
    for (const match of couplingContent.matchAll(/^\s*DEFINE\s+QUANTUM\s+([^\r\n]+)$/gm)) {
      const quantum = match[1]?.trim();
      if (quantum) declaredQuanta.add(quantum);
    }
    expect(declaredQuanta.size).toBeGreaterThanOrEqual(2);

    for (const svc of listWorkspaceDirs('services')) {
      const m = couplingContent.match(
        new RegExp(`DEFINE\\s+SERVICE\\s+.+?\\s+AS\\s+services/${escapeRegex(svc)}\\s+WITHIN\\s+([^\\r\\n]+)`),
      );
      expect(m).not.toBeNull();
      const quantum = m?.[1]?.trim();
      expect(quantum && declaredQuanta.has(quantum)).toBe(true);
    }

    for (const app of listWorkspaceDirs('apps')) {
      const m = couplingContent.match(
        new RegExp(`DEFINE\\s+(?:SERVICE|APP)\\s+.+?\\s+AS\\s+apps/${escapeRegex(app)}\\s+WITHIN\\s+([^\\r\\n]+)`),
      );
      expect(m).not.toBeNull();
      const quantum = m?.[1]?.trim();
      expect(quantum && declaredQuanta.has(quantum)).toBe(true);
    }
  });

  it('keeps adl/data/database-topology.adl owner-matched with live pgSchema() and SQL migrations', () => {
    const dbAdlPath = path.join(ADL_DIR, 'data', 'database-topology.adl');
    const dbContent = fs.readFileSync(dbAdlPath, 'utf8');

    const logicalSvcToDir = new Map<string, string>();
    for (const match of dbContent.matchAll(/DEFINE\s+SERVICE\s+(.+?)\s+AS\s+services\/([a-z0-9-]+)\b/g)) {
      const logicalName = match[1]?.trim();
      const dirName = match[2]?.trim();
      if (logicalName && dirName) {
        logicalSvcToDir.set(logicalName, dirName);
      }
    }

    const schemaOwners = new Map<string, Set<string>>();
    for (const svc of listWorkspaceDirs('services')) {
      const svcSrcDir = path.join(ROOT, 'services', svc, 'src');
      for (const tsFile of collectFiles(svcSrcDir, ['.ts'])) {
        const src = fs.readFileSync(tsFile, 'utf8');
        for (const match of src.matchAll(/\bpgSchema\(\s*['"]([a-zA-Z0-9_]+)['"]\s*\)/g)) {
          const schemaName = match[1];
          if (!schemaName) continue;
          const owners = schemaOwners.get(schemaName) ?? new Set<string>();
          owners.add(svc);
          schemaOwners.set(schemaName, owners);
        }
      }

      // Verify Drizzle SQL migrations never reference another bounded context's schema
      const drizzleDir = path.join(ROOT, 'services', svc, 'drizzle');
      const allowedSchemas = new Set(SERVICE_OWNED_SQL_SCHEMAS[svc] ?? []);
      for (const sqlFile of collectFiles(drizzleDir, ['.sql'])) {
        const rawSql = fs.readFileSync(sqlFile, 'utf8');
        const sqlNoComments = rawSql.replace(/--.*$/gm, '');
        for (const match of sqlNoComments.matchAll(
          /\b(auth|catalog|creative|hitl|merchandising|commerce|publisher)\.[a-z_][a-z0-9_]*\b/gi,
        )) {
          const referencedSchema = match[1]?.toLowerCase();
          if (referencedSchema) {
            expect(allowedSchemas.has(referencedSchema)).toBe(true);
          }
        }
      }
    }

    expect(schemaOwners.size).toBeGreaterThanOrEqual(1);

    for (const [schemaName, owners] of schemaOwners.entries()) {
      expect(owners.size).toBe(1);
      const [actualOwnerDir] = [...owners];

      const dbDeclRegex = new RegExp(`DEFINE\\s+DATABASE\\s+(.+?)\\s+AS\\s+${escapeRegex(schemaName)}\\b`);
      const declMatch = dbContent.match(dbDeclRegex);
      expect(declMatch).not.toBeNull();

      const logicalDbName = declMatch?.[1]?.trim();
      expect(logicalDbName).toBeTruthy();
      if (logicalDbName) {
        const ownerAssertRegex = new RegExp(`ASSERT\\(${escapeRegex(logicalDbName)}\\s+is only accessed by\\s+([^)]+)\\)`);
        const ownerAssertMatch = dbContent.match(ownerAssertRegex);
        expect(ownerAssertMatch).not.toBeNull();
        const declaredSvcLogicalName = ownerAssertMatch?.[1]?.trim();
        expect(declaredSvcLogicalName).toBeTruthy();
        if (declaredSvcLogicalName) {
          expect(logicalSvcToDir.get(declaredSvcLogicalName)).toBe(actualOwnerDir);
        }
      }
    }
  });

  it('enforces INV-AUTH-01: only services/identity may reference INTERNAL_JWT_PRIVATE_KEY', () => {
    const violations: string[] = [];

    for (const svc of listWorkspaceDirs('services')) {
      if (svc === 'identity') continue;
      const files = collectFiles(path.join(ROOT, 'services', svc), ['.ts', '.tsx', '.js', '.mjs']);
      for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        if (content.includes('INTERNAL_JWT_PRIVATE_KEY')) {
          violations.push(path.relative(ROOT, file));
        }
      }
    }

    for (const rootDir of ['apps', 'packages']) {
      const files = collectFiles(path.join(ROOT, rootDir), ['.ts', '.tsx', '.js', '.mjs']);
      for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        if (content.includes('INTERNAL_JWT_PRIVATE_KEY')) {
          violations.push(path.relative(ROOT, file));
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces test assertion integrity (no assertionless tests or tautologies)', () => {
    const testFiles = [
      ...collectFiles(path.join(ROOT, 'services'), ['.test.ts']),
      ...collectFiles(path.join(ROOT, 'packages'), ['.test.ts']),
      ...collectFiles(path.join(ROOT, 'apps'), ['.test.ts']),
      ...collectFiles(path.join(ROOT, 'tests'), ['.test.ts']),
    ].filter((f) => !f.includes(`${path.sep}negative-fixtures${path.sep}`));

    expect(testFiles.length).toBeGreaterThanOrEqual(5);

    const allViolations: string[] = [];
    for (const file of testFiles) {
      const rel = path.relative(ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      allViolations.push(...checkTestFileIntegrity(rel, content));
    }

    expect(allViolations).toEqual([]);
  });

  it('rejects intentional ADL syntax, nesting, and test-integrity violations in negative fixtures', () => {
    const validBase = [
      'DESCRIPTION Valid Sample',
      'CATEGORY Structural',
      'DEFINE SYSTEM Sample AS sample',
      '    DEFINE SERVICE Alpha AS services/alpha',
      'ASSERT(Alpha HAS NO DEPENDENCY ON other SERVICES)',
    ].join('\n');

    expect(validateAdlContent('valid.adl', validBase)).toEqual([]);

    const withTab = validBase.replace('    DEFINE SERVICE', '\tDEFINE SERVICE');
    expect(validateAdlContent('tab.adl', withTab).some((e) => e.includes('Tab character'))).toBe(true);

    const withAssertSpace = validBase.replace('ASSERT(', 'ASSERT (');
    expect(validateAdlContent('assert-space.adl', withAssertSpace).some((e) => e.includes("Space before '('"))).toBe(
      true,
    );

    const withOnlyDep = `${validBase}\nASSERT(Alpha IS ONLY DEPENDENT ON Shared)`;
    expect(
      validateAdlContent('only-dep.adl', withOnlyDep).some((e) => e.includes('IS ONLY DEPENDENT ON')),
    ).toBe(true);

    const withConstAs = `${validBase}\n    DEFINE CONST MAX_DAYS AS 3`;
    expect(validateAdlContent('const-as.adl', withConstAs).some((e) => e.includes("use '=' instead of 'AS'"))).toBe(
      true,
    );

    const withServiceNestedDb = [
      'DESCRIPTION Nested DB Fixture',
      'CATEGORY Data',
      'DEFINE SYSTEM Sample AS sample',
      '    DEFINE SERVICE Alpha AS services/alpha',
      '        DEFINE DATABASE Alpha DB AS alpha',
      'ASSERT(Alpha DB is only accessed by Alpha)',
    ].join('\n');
    expect(
      validateAdlContent('nested-db-service.adl', withServiceNestedDb).some((e) =>
        e.includes('not nested under DEFINE SERVICE'),
      ),
    ).toBe(true);

    const withDomainNestedDb = [
      'DESCRIPTION Domain Nested DB Fixture',
      'CATEGORY Data',
      'DEFINE SYSTEM Sample AS sample',
      '    DEFINE DOMAIN Core AS core',
      '        DEFINE DATABASE Core DB AS core',
      'ASSERT(Core DB is only accessed by Alpha)',
    ].join('\n');
    expect(
      validateAdlContent('nested-db-domain.adl', withDomainNestedDb).some((e) =>
        e.includes('not nested under DEFINE SERVICE or DEFINE DOMAIN'),
      ),
    ).toBe(true);

    const withUnclosedForeach = `${validBase}\nFOREACH COMPONENT c IN Sample DO\n    ASSERT(c is valid)`;
    expect(
      validateAdlContent('unclosed-foreach.adl', withUnclosedForeach).some((e) => e.includes("Unclosed 'FOREACH")),
    ).toBe(true);

    const withStrayEnd = `${validBase}\nEND`;
    expect(validateAdlContent('stray-end.adl', withStrayEnd).some((e) => e.includes("Stray 'END'"))).toBe(true);

    for (const scheme of ['postgresql://', 'postgres://', 'redis://']) {
      const withConnStr = `${validBase}\n    DEFINE DATABASE Alpha DB AS ${scheme}user:pass@localhost:5432/db`;
      expect(
        validateAdlContent(`conn-${scheme}.adl`, withConnStr).some((e) => e.includes('connection strings')),
      ).toBe(true);
    }

    // Negative fixtures for checkTestFileIntegrity (constructed dynamically to avoid self-matching)
    const tautologySample = `${'expect'}(true).${'toBe'}(true);`;
    expect(
      checkTestFileIntegrity('tautology.test.ts', tautologySample).some((e) => e.includes('Tautology assertion')),
    ).toBe(true);

    const assertionlessSample = `it('does nothing', () => { const x = 1 + 1; });`;
    expect(
      checkTestFileIntegrity('empty.test.ts', assertionlessSample).some((e) =>
        e.includes('without any expect(...)'),
      ),
    ).toBe(true);
  });
});
