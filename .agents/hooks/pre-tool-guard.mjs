import fs from 'node:fs';
import path from 'node:path';

function readStdin() {
  return fs.readFileSync(0, 'utf8');
}

function output(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

const DESTRUCTIVE_PATTERNS = [
  /\brm\s+-rf\s+\/(?:\s|$)/i,
  /\bgit\s+push\s+(?:--force|-f)\b/i,
  /\bgit\s+reset\s+--hard\b/i,
  /\bdrop\s+database\b/i,
  /--destroy-token\b/i,
];

function normalizePath(targetPath, cwd) {
  if (!targetPath) return '';
  const resolved = path.isAbsolute(targetPath) ? targetPath : path.resolve(cwd, targetPath);
  return path.relative(cwd, resolved).replace(/\\/g, '/');
}

function main() {
  const raw = readStdin().trim();
  if (!raw) {
    output({ decision: 'allow' });
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    output({ decision: 'allow' });
    return;
  }

  const toolName = payload?.toolCall?.name ?? '';
  const args = payload?.toolCall?.args ?? {};
  const cwd = payload?.cwd || process.cwd();

  if (toolName === 'write_file' || toolName === 'edit_file') {
    const filePath = args.Path ?? args.path ?? '';
    const rel = normalizePath(filePath, cwd);
    if (rel === 'packages/generated-types/src' || rel.startsWith('packages/generated-types/src/')) {
      output({
        decision: 'deny',
        reason:
          'packages/generated-types/src/ is auto-generated and read-only. Edit contracts/ and run `pnpm contracts:codegen` instead.',
      });
      return;
    }
  }

  if (toolName === 'run_command') {
    const cmd = String(args.CommandLine ?? args.commandLine ?? '');
    for (const pattern of DESTRUCTIVE_PATTERNS) {
      if (pattern.test(cmd)) {
        output({
          decision: 'deny',
          reason: `Blocked potentially destructive command matching ${pattern.toString()}.`,
        });
        return;
      }
    }
  }

  output({ decision: 'allow' });
}

main();
