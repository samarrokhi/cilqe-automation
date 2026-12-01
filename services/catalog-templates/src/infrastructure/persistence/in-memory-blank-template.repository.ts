import type {
  IngestionItemResultDto,
  IngestionRunStatus,
  ProviderId,
} from '@cilqe/generated-types';
import {
  BlankTemplate,
  type BlankTemplateRevision,
} from '../../domain/entities/blank-template.js';
import type {
  BlankTemplateFilter,
  BlankTemplateRepository,
} from '../../domain/ports/blank-template.repository.js';
import type {
  IngestionRunRecord,
  IngestionRunRepository,
} from '../../domain/ports/ingestion-run.repository.js';

export class InMemoryBlankTemplateRepository implements BlankTemplateRepository {
  private readonly templatesById = new Map<string, BlankTemplate>();
  private readonly revisionsByTemplateId = new Map<string, BlankTemplateRevision[]>();
  private readonly locks = new Map<string, Promise<void>>();

  public async findAll(filter?: BlankTemplateFilter): Promise<BlankTemplate[]> {
    const results: BlankTemplate[] = [];
    for (const tpl of this.templatesById.values()) {
      if (filter?.provider && tpl.provider !== filter.provider) continue;
      if (filter?.status && tpl.status !== filter.status) continue;
      results.push(this.clone(tpl));
    }
    return results;
  }

  public async findById(id: string): Promise<BlankTemplate | null> {
    const found = this.templatesById.get(id);
    return found ? this.clone(found) : null;
  }

  public async findByProviderExternalId(
    provider: ProviderId,
    externalTemplateId: string,
  ): Promise<BlankTemplate | null> {
    for (const tpl of this.templatesById.values()) {
      if (tpl.provider === provider && tpl.externalTemplateId === externalTemplateId) {
        return this.clone(tpl);
      }
    }
    return null;
  }

  public async saveWithRevision(
    template: BlankTemplate,
    revision: BlankTemplateRevision | null,
  ): Promise<void> {
    this.templatesById.set(template.id, this.clone(template));
    if (revision) {
      const list = this.revisionsByTemplateId.get(template.id) ?? [];
      list.push(structuredClone(revision));
      this.revisionsByTemplateId.set(template.id, list);
    }
  }

  public async listRevisions(templateId: string): Promise<BlankTemplateRevision[]> {
    const list = this.revisionsByTemplateId.get(templateId) ?? [];
    return [...list]
      .sort((a, b) => b.version - a.version)
      .map((rev) => structuredClone(rev));
  }

  public async withTemplateLock<T>(
    provider: ProviderId,
    externalTemplateId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const key = `${provider}:${externalTemplateId}`;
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

  private clone(template: BlankTemplate): BlankTemplate {
    const dto = template.toDto();
    const res = BlankTemplate.rehydrate(dto);
    if (!res.ok) throw res.error;
    return res.value;
  }
}

export class InMemoryIngestionRunRepository implements IngestionRunRepository {
  private readonly runsById = new Map<string, IngestionRunRecord>();
  private readonly runIdByProviderKey = new Map<string, string>();

  public async findById(runId: string): Promise<IngestionRunRecord | null> {
    const found = this.runsById.get(runId);
    return found ? structuredClone(found) : null;
  }

  public async findByProviderAndIdempotencyKey(
    provider: ProviderId,
    idempotencyKey: string,
  ): Promise<IngestionRunRecord | null> {
    const runId = this.runIdByProviderKey.get(`${provider}:${idempotencyKey}`);
    if (!runId) return null;
    return this.findById(runId);
  }

  public async create(run: IngestionRunRecord): Promise<void> {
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
    items: readonly IngestionItemResultDto[],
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
