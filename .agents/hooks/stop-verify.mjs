import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function output(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

function hasRelevantChanges(cwd) {
  try {
    const status = execFileSync('git', ['status', '--porcelain'], {
      cwd,
      encoding: 'utf8',
      timeout: 4000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const lines = status
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    return lines.some((line) =>
      /\.(ts|tsx|mts|cts|js|mjs|cjs|json|yaml|yml)$/.test(line),
    );
  } catch {
    return false;
  }
}

function main() {
  const raw = readStdin().trim();
  let payload = {};
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      output({ decision: 'allow' });
      return;
    }
  }

  if (payload.continuationActive === true) {
    output({ decision: 'allow' });
    return;
  }

  if (payload.terminationReason && payload.terminationReason !== 'NO_TOOL_CALL') {
    output({ decision: 'allow' });
    return;
  }

  const cwd = payload.cwd || process.cwd();
  if (!hasRelevantChanges(cwd)) {
    output({ decision: 'allow' });
    return;
  }

  try {
    execFileSync('pnpm', ['arch:check'], {
      cwd,
      encoding: 'utf8',
      timeout: 30000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    execFileSync('pnpm', ['typecheck'], {
      cwd,
      encoding: 'utf8',
      timeout: 60000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    output({ decision: 'allow' });
  } catch (err) {
    const details = [err?.stdout, err?.stderr]
      .filter(Boolean)
      .join('\n')
      .slice(-1200);
    output({
      decision: 'continue',
      reason: `Stop verification failed (pnpm arch:check && pnpm typecheck). Fix before finishing:\n${details}`,
    });
  }
}

main();
