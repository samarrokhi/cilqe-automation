import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function isDirWritable(dirPath) {
  try {
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function hasLocalDoltDb(beadsDir) {
  return (
    fs.existsSync(path.join(beadsDir, 'embeddeddolt')) ||
    fs.existsSync(path.join(beadsDir, 'dolt'))
  );
}

function syncTrackedJsonl(cwd, beadsDir, env) {
  const jsonlPath = path.join(beadsDir, 'issues.jsonl');
  if (!fs.existsSync(jsonlPath)) {
    return;
  }

  const stateDir = path.join(beadsDir, 'export-state');
  const hashFile = path.join(stateDir, 'jsonl-sync-hash');

  if (!hasLocalDoltDb(beadsDir)) {
    execFileSync('bd', ['bootstrap', '--yes', '--sandbox'], {
      cwd,
      env,
      timeout: 20000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(hashFile, sha256File(jsonlPath) + '\n', 'utf8');
    return;
  }

  let prevHash = '';
  try {
    prevHash = fs.readFileSync(hashFile, 'utf8').trim();
  } catch {
    prevHash = '';
  }

  const currentHash = sha256File(jsonlPath);
  if (prevHash !== currentHash) {
    execFileSync('bd', ['import', '--sandbox'], {
      cwd,
      env,
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(hashFile, sha256File(jsonlPath) + '\n', 'utf8');
  }
}

function main() {
  const raw = readStdin().trim();
  let payload = {};
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = {};
    }
  }

  const cwd = payload?.cwd || process.cwd();
  const beadsDir = path.join(cwd, '.beads');
  if (!fs.existsSync(beadsDir)) {
    process.stdout.write('{}\n');
    return;
  }

  const env = { ...process.env };
  if (!env.DOLT_ROOT_PATH) {
    const homeDir = env.HOME || os.homedir();
    if (!isDirWritable(homeDir)) {
      const tmpDolt = '/tmp/cilqe-dolt-home';
      fs.mkdirSync(tmpDolt, { recursive: true });
      env.DOLT_ROOT_PATH = tmpDolt;
    }
  }

  try {
    syncTrackedJsonl(cwd, beadsDir, env);

    const out = execFileSync('bd', ['ready', '--json', '--limit', '10', '--sandbox'], {
      cwd,
      env,
      timeout: 8000,
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    });

    const jsonStart = out.indexOf('[');
    if (jsonStart === -1) {
      process.stdout.write('{}\n');
      return;
    }

    const items = JSON.parse(out.slice(jsonStart));
    if (!Array.isArray(items) || items.length === 0) {
      process.stdout.write('{}\n');
      return;
    }

    const summary = items
      .map((item) => `- ${item.id}: ${item.title}`)
      .join('\n');

    process.stdout.write(
      JSON.stringify({
        injectSteps: [
          {
            systemMessage: {
              systemMessage: `Ready Beads tasks (${items.length}):\n${summary}`,
            },
          },
        ],
      }) + '\n',
    );
  } catch {
    process.stdout.write('{}\n');
  }
}

main();
