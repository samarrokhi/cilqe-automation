import type {
  IngestionRunStatus,
  ProviderId,
  RawProductIngestionItemResultDto,
} from '@cilqe/generated-types';
import { RawProductFamily } from '../../domain/entities/raw-product-family.js';
import {
  matchesRawProductFamilySearch,
  paginateRawProductFamilies,
  type RawProductFamilyFilter,
  type RawProductFamilyPage,
  type RawProductFamilyRepository,
  type RawProductIngestionRunRepository,
  type RawProductRunRecord,
} from '../../domain/ports/raw-product-family.repository.js';

export class InMemoryRawProductFamilyRepository implements RawProductFamilyRepository {
  private readonly familiesById = new Map<string, RawProductFamily>();
  private readonly locks = new Map<string, Promise<void>>();

  public async findAll(filter?: RawProductFamilyFilter): Promise<RawProductFamily[]> {
    const results: RawProductFamily[] = [];
    for (const family of this.familiesById.values()) {
      if (filter?.provider && family.provider !== filter.provider) continue;
      if (filter?.catalogUid && family.catalogUid !== filter.catalogUid) continue;
      if (filter?.status && family.status !== filter.status) continue;
      if (!matchesRawProductFamilySearch(family, filter?.search)) continue;
      results.push(this.clone(family));
    }
    return results.sort((a, b) =>
      b.toDto().updatedAt.localeCompare(a.toDto().updatedAt),
    );
  }

  public async findPage(filter?: RawProductFamilyFilter): Promise<RawProductFamilyPage> {
    const all = await this.findAll(filter);
    return paginateRawProductFamilies(all, filter?.limit, filter?.offset);
  }

  public async findById(id: string): Promise<RawProductFamily | null> {
    const found = this.familiesById.get(id);
    return found ? this.clone(found) : null;
  }

  public async findByProviderExternalFamilyKey(
    provider: ProviderId,
    externalFamilyKey: string,
  ): Promise<RawProductFamily | null> {
    for (const family of this.familiesById.values()) {
      if (
        family.provider === provider &&
        family.externalFamilyKey === externalFamilyKey
      ) {
        return this.clone(family);
      }
    }
    return null;
  }

  public async save(family: RawProductFamily): Promise<void> {
    this.familiesById.set(family.id, this.clone(family));
  }

  public async withFamilyLock<T>(
    provider: ProviderId,
    externalFamilyKey: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const key = `${provider}:${externalFamilyKey}`;
    const prev = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => next);
    this.locks.set(key, tail);

    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(key) === tail) {
        this.locks.delete(key);
      }
    }
  }

  private clone(family: RawProductFamily): RawProductFamily {
    const res = RawProductFamily.rehydrate(family.toDto());
    if (!res.ok) throw res.error;
    return res.value;
  }
}

export class InMemoryRawProductIngestionRunRepository
  implements RawProductIngestionRunRepository
{
  private readonly runsById = new Map<string, RawProductRunRecord>();
  private readonly runIdByProviderKey = new Map<string, string>();

  public async findById(runId: string): Promise<RawProductRunRecord | null> {
    const found = this.runsById.get(runId);
    return found ? structuredClone(found) : null;
  }

  public async findByProviderAndIdempotencyKey(
    provider: ProviderId,
    idempotencyKey: string,
  ): Promise<RawProductRunRecord | null> {
    const runId = this.runIdByProviderKey.get(`${provider}:${idempotencyKey}`);
    if (!runId) return null;
    return this.findById(runId);
  }

  public async create(run: RawProductRunRecord): Promise<void> {
    const key = `${run.provider}:${run.idempotencyKey}`;
    if (this.runIdByProviderKey.has(key)) {
      throw new Error(`Duplicate idempotencyKey for ${key}`);
    }
    this.runsById.set(run.runId, structuredClone(run));
    this.runIdByProviderKey.set(key, run.runId);
  }

  public async updateState(
    runId: string,
    status: IngestionRunStatus,
    items: readonly RawProductIngestionItemResultDto[],
  ): Promise<void> {
    const existing = this.runsById.get(runId);
    if (!existing) return;
    this.runsById.set(runId, {
      ...existing,
      status,
      items: structuredClone([...items]),
      updatedAt: new Date().toISOString(),
    });
  }
}
