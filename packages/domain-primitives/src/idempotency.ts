import { createHash } from 'node:crypto';

export interface ProviderIdempotencyKeyInput {
  readonly provider: string;
  readonly operation: string;
  readonly entityId: string;
  readonly version?: number | string;
}

export function buildProviderIdempotencyKey(input: ProviderIdempotencyKeyInput): string {
  const provider = input.provider.trim().toLowerCase();
  const operation = input.operation.trim();
  const entityId = input.entityId.trim();
  const base = `cilqe:${provider}:${operation}:${entityId}`;
  return input.version !== undefined ? `${base}:v${input.version}` : base;
}

function sortKeysRecursively(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortKeysRecursively(item));
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const val = record[key];
      if (val !== undefined) {
        sorted[key] = sortKeysRecursively(val);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(sortKeysRecursively(value));
}

export function computeCanonicalSha256(value: unknown): string {
  return createHash('sha256').update(canonicalJsonStringify(value)).digest('hex');
}
