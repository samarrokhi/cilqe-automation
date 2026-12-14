// Intentional negative fixture: Temporal workflow importing non-deterministic Node I/O
import fs from 'node:fs';

export function badWorkflow() {
  return fs.existsSync('.');
}
