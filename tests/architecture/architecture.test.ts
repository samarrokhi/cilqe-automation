import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const DEP_CRUISE_BIN = path.join(ROOT, 'node_modules', '.bin', 'depcruise');

function runDepcruiseJson(targets: string[]) {
  try {
    const out = execFileSync(
      DEP_CRUISE_BIN,
      ['--config', '.dependency-cruiser.cjs', '--output-type', 'json', ...targets],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { status: 0, report: JSON.parse(out) };
  } catch (err: unknown) {
    const execErr = err as { status?: number; stdout?: string; stderr?: string };
    const stdout = execErr.stdout ?? '';
    return {
      status: execErr.status ?? 1,
      report: stdout ? JSON.parse(stdout) : { summary: { violations: [] } },
    };
  }
}

describe('Architecture & Clean-DDD Fitness Tests', () => {
  it('verifies every service has AGENTS.md, Dockerfile, and required structural layers', () => {
    const servicesDir = path.join(ROOT, 'services');
    const entries = fs.readdirSync(servicesDir, { withFileTypes: true }).filter((d) => d.isDirectory());

    expect(entries.length).toBeGreaterThanOrEqual(2);

    for (const entry of entries) {
      const svcDir = path.join(servicesDir, entry.name);
      expect(fs.existsSync(path.join(svcDir, 'AGENTS.md'))).toBe(true);
      expect(fs.existsSync(path.join(svcDir, 'Dockerfile'))).toBe(true);

      if (entry.name === 'workflows') {
        expect(fs.existsSync(path.join(svcDir, 'src', 'workflows'))).toBe(true);
        expect(fs.existsSync(path.join(svcDir, 'src', 'activities'))).toBe(true);
      } else {
        for (const layer of ['domain', 'application', 'infrastructure', 'interfaces']) {
          expect(fs.existsSync(path.join(svcDir, 'src', layer))).toBe(true);
        }
      }
    }
  });

  it('passes dependency-cruiser on the live monorepo with zero violations', () => {
    const res = runDepcruiseJson(['services', 'packages', 'apps']);
    expect(res.status).toBe(0);
    expect(res.report.summary.violations).toEqual([]);
  });

  it('catches intentional Clean Arch, cross-service, and ACL violations in negative fixtures', () => {
    const res = runDepcruiseJson([
      'tests/architecture/negative-fixtures/services',
      'tests/architecture/negative-fixtures/apps',
    ]);
    expect(res.report.summary.error).toBeGreaterThanOrEqual(4);

    const ruleNames = new Set(
      (res.report.summary.violations as Array<{ rule: { name: string } }>).map((v) => v.rule.name),
    );
    expect(ruleNames.has('domain-no-outer-layers')).toBe(true);
    expect(ruleNames.has('no-cross-service-imports')).toBe(true);
    expect(ruleNames.has('acl-isolation')).toBe(true);
    expect(ruleNames.has('better-auth-acl-only')).toBe(true);
    expect(ruleNames.has('genai-acl-only')).toBe(true);
    expect(ruleNames.has('storage-acl-only')).toBe(true);
    expect(ruleNames.has('sharp-acl-only')).toBe(true);
    expect(ruleNames.has('dashboard-no-db-or-provider-sdks')).toBe(true);
    expect(ruleNames.has('workflows-deterministic-isolation')).toBe(true);

    const violations = res.report.summary.violations as Array<{
      from: string;
      to: string;
      rule: { name: string };
    }>;
    expect(
      violations.some(
        (v) =>
          v.from.includes('bad-genai-leak') &&
          v.to.includes('@google/genai') &&
          v.rule.name === 'acl-isolation',
      ),
    ).toBe(true);
    expect(
      violations.some(
        (v) =>
          v.from.includes('bad-genai-leak') &&
          v.to.includes('sharp') &&
          v.rule.name === 'acl-isolation',
      ),
    ).toBe(true);

    // Also verify default err output exits non-zero on violations
    let errStatus = 0;
    try {
      execFileSync(
        DEP_CRUISE_BIN,
        ['--config', '.dependency-cruiser.cjs', 'tests/architecture/negative-fixtures/services'],
        { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
    } catch (err: unknown) {
      errStatus = (err as { status?: number }).status ?? 1;
    }
    expect(errStatus).not.toBe(0);
  });
});
