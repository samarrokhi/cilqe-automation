import { createHash, randomUUID } from 'node:crypto';
import type { ClockPort, HasherPort, IdGeneratorPort } from '../../domain/ports/staging-hitl.repository.js';

export class NodeSha256Hasher implements HasherPort {
  sha256Hex(input: string): string {
    return createHash('sha256').update(input, 'utf8').digest('hex');
  }
}

export class RandomIdGenerator implements IdGeneratorPort {
  nextId(prefix: string): string {
    return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
}

export class SystemClock implements ClockPort {
  nowIso(): string {
    return new Date().toISOString();
  }
}
