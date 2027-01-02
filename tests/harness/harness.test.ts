import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

const ROOT = process.cwd();
const HOOKS_DIR = path.join(ROOT, '.agents', 'hooks');
const SKILLS_DIR = path.join(ROOT, '.agents', 'skills');

function runNodeHook(scriptName: string, stdinJson: unknown, opts?: { cwd?: string; env?: NodeJS.ProcessEnv }) {
  const stdout = execFileSync(process.execPath, [path.join(HOOKS_DIR, scriptName)], {
    cwd: opts?.cwd ?? ROOT,
    env: opts?.env ?? process.env,
    input: JSON.stringify(stdinJson),
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  return JSON.parse(stdout.trim());
}

function collectAgentsMd(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.beads') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectAgentsMd(full, acc);
    } else if (entry.name === 'AGENTS.md') {
      acc.push(full);
    }
  }
  return acc;
}

describe('Agentic Harness Fitness Tests', () => {
  it('validates .agents/hooks.json and referenced hook scripts', () => {
    const hooksJsonPath = path.join(ROOT, '.agents', 'hooks.json');
    const parsed = JSON.parse(fs.readFileSync(hooksJsonPath, 'utf8'));

    expect(parsed['generated-code-guard']).toBeDefined();
    expect(parsed['beads-session-context']).toBeDefined();
    expect(parsed['stop-arch-typecheck']).toBeDefined();

    for (const script of ['run-node.sh', 'pre-tool-guard.mjs', 'session-start-beads.mjs', 'stop-verify.mjs']) {
      expect(fs.existsSync(path.join(HOOKS_DIR, script))).toBe(true);
    }
  });

  it('enforces PreToolUse guard on generated-types and destructive commands', () => {
    const denyGenerated = runNodeHook('pre-tool-guard.mjs', {
      cwd: ROOT,
      toolCall: {
        name: 'write_file',
        args: { Path: path.join(ROOT, 'packages/generated-types/src/index.ts') },
      },
    });
    expect(denyGenerated.decision).toBe('deny');

    const allowContract = runNodeHook('pre-tool-guard.mjs', {
      cwd: ROOT,
      toolCall: {
        name: 'edit_file',
        args: { Path: path.join(ROOT, 'contracts/openapi/catalog-templates.yaml') },
      },
    });
    expect(allowContract.decision).toBe('allow');

    const denyForcePush = runNodeHook('pre-tool-guard.mjs', {
      cwd: ROOT,
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'git push --force origin main' },
      },
    });
    expect(denyForcePush.decision).toBe('deny');

    const allowTest = runNodeHook('pre-tool-guard.mjs', {
      cwd: ROOT,
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'pnpm test' },
      },
    });
    expect(allowTest.decision).toBe('allow');
  });

  it('keeps SessionStart hook safe when .beads or bd CLI is unavailable', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cilqe-hook-test-'));
    try {
      const res = runNodeHook(
        'session-start-beads.mjs',
        { cwd: tmpDir },
        { cwd: tmpDir, env: { PATH: '' } },
      );
      expect(res).toEqual({});
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('prevents infinite Stop hook loops via continuationActive and terminationReason', () => {
    const onContinuation = runNodeHook('stop-verify.mjs', {
      cwd: ROOT,
      continuationActive: true,
      terminationReason: 'NO_TOOL_CALL',
    });
    expect(onContinuation.decision).toBe('allow');

    const onCanceled = runNodeHook('stop-verify.mjs', {
      cwd: ROOT,
      continuationActive: false,
      terminationReason: 'USER_CANCELED',
    });
    expect(onCanceled.decision).toBe('allow');
  });

  it('validates all 11 skills have valid frontmatter and existing relative links', () => {
    const expectedSkills = [
      'spec-author',
      'contract-sync',
      'scaffold-service',
      'pod-provider-adapter',
      'qa-verify',
      'pod-print-expert',
      'pod-principal-pm',
      'shopify-gelato-expert',
      'temporal-hitl-expert',
      'arch-ddd-review',
      'adl-architecture',
    ];

    const dirs = fs
      .readdirSync(SKILLS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    expect(dirs).toEqual([...expectedSkills].sort());

    for (const skillName of expectedSkills) {
      const skillDir = path.join(SKILLS_DIR, skillName);
      const skillFile = path.join(skillDir, 'SKILL.md');
      const content = fs.readFileSync(skillFile, 'utf8');

      const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
      expect(fmMatch).not.toBeNull();
      const frontmatter = fmMatch?.[1] ?? '';
      expect(frontmatter).toMatch(new RegExp(`^name:\\s*${skillName}\\s*$`, 'm'));
      expect(frontmatter).toMatch(/^description:\s*\S+/m);

      const linkRegex = /\[[^\]]+\]\((\.[^)]+)\)/g;
      for (const match of content.matchAll(linkRegex)) {
        const relTarget = match[1];
        if (!relTarget) continue;
        const resolved = path.resolve(skillDir, relTarget);
        expect(fs.existsSync(resolved)).toBe(true);
      }
    }
  });

  it('keeps every AGENTS.md well under the 12KB context budget', () => {
    const files = collectAgentsMd(ROOT);
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const file of files) {
      const stat = fs.statSync(file);
      expect(stat.size).toBeLessThan(12000);
    }
  });

  it('enforces Beads execution loop product-context, review, QA, and deferred-epic rules in AGENTS.md', () => {
    const agentsContent = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
    expect(agentsContent).toContain('specs/product/');
    expect(agentsContent).toContain('bd update <id> --claim');
    expect(agentsContent).toContain('bd close <id>');
    expect(agentsContent).toContain('arch-ddd-review');
    expect(agentsContent).toContain('pnpm verify');
    expect(agentsContent).toContain('qa-verify');
    expect(agentsContent).toContain('status=deferred');
    expect(agentsContent).toContain('.beads/issues.jsonl');
    expect(agentsContent).toContain('bd bootstrap');
    expect(agentsContent).toContain('bd import');
  });

  it('tracks valid Beads JSONL export/import configuration and ledger data', () => {
    const configPath = path.join(ROOT, '.beads', 'config.yaml');
    const config = parseYaml(fs.readFileSync(configPath, 'utf8')) as {
      export?: { auto?: boolean; path?: string; interval?: string; 'git-add'?: boolean };
      import?: { path?: string };
    };
    expect(config.export?.auto).toBe(true);
    expect(config.export?.path).toBe('issues.jsonl');
    expect(config.import?.path).toBe('issues.jsonl');

    const jsonlPath = path.join(ROOT, '.beads', 'issues.jsonl');
    expect(fs.existsSync(jsonlPath)).toBe(true);
    const lines = fs
      .readFileSync(jsonlPath, 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      const parsed = JSON.parse(line) as { id?: unknown };
      expect(typeof parsed.id).toBe('string');
      expect((parsed.id as string).length).toBeGreaterThan(0);
    }

    const runNodeScript = fs.readFileSync(path.join(HOOKS_DIR, 'run-node.sh'), 'utf8');
    expect(runNodeScript).toContain('$HOME/.local/bin');
  });

  it('auto-bootstraps and incrementally imports .beads/issues.jsonl in SessionStart hook', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cilqe-beads-sync-test-'));
    const binDir = path.join(tmpDir, 'bin');
    const repoDir = path.join(tmpDir, 'repo');
    const beadsDir = path.join(repoDir, '.beads');
    const logPath = path.join(tmpDir, 'bd-calls.log');
    const fakeBd = path.join(binDir, 'bd');

    try {
      fs.mkdirSync(binDir, { recursive: true });
      fs.mkdirSync(beadsDir, { recursive: true });
      fs.writeFileSync(
        path.join(beadsDir, 'issues.jsonl'),
        `${JSON.stringify({ id: 'cilqe-test', title: 'Mock Ready Task' })}\n`,
        'utf8',
      );
      fs.writeFileSync(
        fakeBd,
        [
          '#!/usr/bin/env bash',
          'set -euo pipefail',
          `echo "$*" >> "${logPath}"`,
          'if [ "${1:-}" = "bootstrap" ]; then',
          `  mkdir -p "${path.join(beadsDir, 'embeddeddolt')}"`,
          '  exit 0',
          'fi',
          'if [ "${1:-}" = "import" ]; then',
          '  exit 0',
          'fi',
          'if [ "${1:-}" = "ready" ]; then',
          '  echo \'[{"id":"cilqe-test","title":"Mock Ready Task"}]\'',
          '  exit 0',
          'fi',
          'exit 0',
        ].join('\n') + '\n',
        { mode: 0o755 },
      );

      const env = { ...process.env, PATH: `${binDir}:${process.env.PATH ?? ''}` };
      const readCalls = () =>
        fs.readFileSync(logPath, 'utf8').trim().split('\n').filter(Boolean);

      // Run 1: fresh clone (no embeddeddolt) -> bootstrap then ready
      const res1 = runNodeHook('session-start-beads.mjs', { cwd: repoDir }, { cwd: repoDir, env });
      expect(res1.injectSteps[0].systemMessage.systemMessage).toContain('cilqe-test');
      expect(readCalls()).toEqual([
        'bootstrap --yes --sandbox',
        'ready --json --limit 10 --sandbox',
      ]);
      const hashFile = path.join(beadsDir, 'export-state', 'jsonl-sync-hash');
      expect(fs.existsSync(hashFile)).toBe(true);
      const firstHash = fs.readFileSync(hashFile, 'utf8').trim();

      // Run 2: unchanged JSONL -> only ready (no bootstrap, no import)
      fs.writeFileSync(logPath, '', 'utf8');
      const res2 = runNodeHook('session-start-beads.mjs', { cwd: repoDir }, { cwd: repoDir, env });
      expect(res2.injectSteps[0].systemMessage.systemMessage).toContain('cilqe-test');
      expect(readCalls()).toEqual(['ready --json --limit 10 --sandbox']);

      // Run 3: modified JSONL -> import then ready, hash updated
      fs.writeFileSync(logPath, '', 'utf8');
      fs.appendFileSync(
        path.join(beadsDir, 'issues.jsonl'),
        `${JSON.stringify({ id: 'cilqe-test-2', title: 'Second Task' })}\n`,
        'utf8',
      );
      const res3 = runNodeHook('session-start-beads.mjs', { cwd: repoDir }, { cwd: repoDir, env });
      expect(res3.injectSteps[0].systemMessage.systemMessage).toContain('cilqe-test');
      expect(readCalls()).toEqual([
        'import --sandbox',
        'ready --json --limit 10 --sandbox',
      ]);
      const secondHash = fs.readFileSync(hashFile, 'utf8').trim();
      expect(secondHash).not.toBe(firstHash);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
