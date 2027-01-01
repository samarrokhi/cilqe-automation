import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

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
  });
});
