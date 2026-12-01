import { execFileSync } from 'node:child_process';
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
    const out = execFileSync('bd', ['ready', '--json', '--limit', '10', '--sandbox'], {
      cwd,
      env,
      timeout: 4000,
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
