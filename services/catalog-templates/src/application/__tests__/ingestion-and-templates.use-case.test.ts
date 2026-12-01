import type {
  IngestionItemResultDto,
  IngestionRunStatus,
  ProviderId,
} from '@cilqe/generated-types';
import { describe, expect, it, vi } from 'vitest';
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
import type { DispatchTemplateIngestionInput } from '../../domain/ports/template-ingestion.dispatcher.js';
import { ListTemplateRevisionsUseCase } from '../use-cases/list-template-revisions.use-case.js';
import { StartTemplateIngestionUseCase } from '../use-cases/start-template-ingestion.use-case.js';
import { UpdateBlankTemplateUseCase } from '../use-cases/update-blank-template.use-case.js';
import { UpsertIngestedTemplateUseCase } from '../use-cases/upsert-ingested-template.use-case.js';

class FakeBlankTemplateRepository implements BlankTemplateRepository {
  private readonly items = new Map<string, BlankTemplate>();
  private readonly revisions = new Map<string, BlankTemplateRevision[]>();
  private readonly locks = new Map<string, Promise<void>>();

  public async findAll(filter?: BlankTemplateFilter): Promise<BlankTemplate[]> {
    return [...this.items.values()].filter(
      (t) =>
        (!filter?.provider || t.provider === filter.provider) &&
        (!filter?.status || t.status === filter.status),
    );
  }

  public async findById(id: string): Promise<BlankTemplate | null> {
    const found = this.items.get(id);
    if (!found) return null;
    const rehydrated = BlankTemplate.rehydrate(found.toDto());
    return rehydrated.ok ? rehydrated.value : null;
  }

  public async findByProviderExternalId(
    provider: ProviderId,
    externalTemplateId: string,
  ): Promise<BlankTemplate | null> {
    for (const item of this.items.values()) {
      if (item.provider === provider && item.externalTemplateId === externalTemplateId) {
        const rehydrated = BlankTemplate.rehydrate(item.toDto());
        return rehydrated.ok ? rehydrated.value : null;
      }
    }
    return null;
  }

  public async saveWithRevision(
    template: BlankTemplate,
    revision: BlankTemplateRevision | null,
  ): Promise<void> {
    const rehydrated = BlankTemplate.rehydrate(template.toDto());
    if (!rehydrated.ok) throw rehydrated.error;
    this.items.set(template.id, rehydrated.value);
    if (revision) {
      const list = this.revisions.get(template.id) ?? [];
      list.push(structuredClone(revision));
      this.revisions.set(template.id, list);
    }
  }

  public async listRevisions(templateId: string): Promise<BlankTemplateRevision[]> {
    return [...(this.revisions.get(templateId) ?? [])].sort((a, b) => b.version - a.version);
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
      if (this.locks.get(key) === tail) this.locks.delete(key);
    }
  }
}

class FakeIngestionRunRepository implements IngestionRunRepository {
  private readonly byId = new Map<string, IngestionRunRecord>();
  private readonly byKey = new Map<string, string>();

  public async findById(runId: string): Promise<IngestionRunRecord | null> {
    return this.byId.get(runId) ?? null;
  }

  public async findByProviderAndIdempotencyKey(
    provider: ProviderId,
    idempotencyKey: string,
  ): Promise<IngestionRunRecord | null> {
    const id = this.byKey.get(`${provider}:${idempotencyKey}`);
    return id ? this.findById(id) : null;
  }

  public async create(run: IngestionRunRecord): Promise<void> {
    this.byId.set(run.runId, structuredClone(run));
    this.byKey.set(`${run.provider}:${run.idempotencyKey}`, run.runId);
  }

  public async updateState(
    runId: string,
    status: IngestionRunStatus,
    items: readonly IngestionItemResultDto[],
  ): Promise<void> {
    const existing = this.byId.get(runId);
    if (!existing) return;
    this.byId.set(runId, { ...existing, status, items: [...items] });
  }
}

describe('Catalog Templates Application Use Cases', () => {
  it('enforces Idempotency-Key replay vs 409 conflict and deduplicates templateIds', async () => {
    const runRepo = new FakeIngestionRunRepository();
    const dispatch = vi.fn(async (_input: DispatchTemplateIngestionInput) => undefined);
    const startIngestion = new StartTemplateIngestionUseCase(runRepo, { dispatch });

    const first = await startIngestion.execute({
      provider: 'gelato',
      templateIds: ['tpl-1', 'tpl-1', 'tpl-2'],
      country: 'us',
      currency: 'usd',
      idempotencyKey: 'batch-abc',
      requestedBy: 'usr-op-1',
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0]?.[0]?.templateIds).toEqual(['tpl-1', 'tpl-2']);

    const replay = await startIngestion.execute({
      provider: 'gelato',
      templateIds: ['tpl-1', 'tpl-2'],
      country: 'US',
      currency: 'USD',
      idempotencyKey: 'batch-abc',
      requestedBy: 'usr-op-1',
    });
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.value.runId).toBe(first.value.runId);
    expect(dispatch).toHaveBeenCalledTimes(1);

    const conflict = await startIngestion.execute({
      provider: 'gelato',
      templateIds: ['tpl-3'],
      idempotencyKey: 'batch-abc',
      requestedBy: 'usr-op-1',
    });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) {
      expect(conflict.error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    }
  });

  it('serializes concurrent upserts on the same template and lists descending revisions', async () => {
    const repo = new FakeBlankTemplateRepository();
    const upsert = new UpsertIngestedTemplateUseCase(repo);
    const update = new UpdateBlankTemplateUseCase(repo);
    const listRevisions = new ListTemplateRevisionsUseCase(repo);

    const makeInput = (cents: number, runId: string) => ({
      runId,
      template: {
        provider: 'gelato' as const,
        externalTemplateId: 'tpl-concurrent-mug',
        name: 'Concurrent Mug',
        inferredCategory: 'mug' as const,
        previewUrl: null,
        variants: [
          {
            externalVariantId: 'var-1',
            externalProductUid: 'mug_uid_1',
            title: 'White 11oz',
            options: { color: 'White' },
            printAreas: [
              {
                placeholderName: 'ImageFront',
                name: 'wraparound',
                widthInches: 8.5,
                heightInches: 3.5,
                minDpi: 300,
                xOffsetPx: 0,
                yOffsetPx: 0,
                bleedMarginPx: 0,
                safeMarginPx: 0,
              },
            ],
          },
        ],
      },
      pricesByProductUid: {
        mug_uid_1: {
          externalProductUid: 'mug_uid_1',
          country: 'US',
          currency: 'USD',
          unitCostCents: cents,
        },
      },
      previewAsset: null,
      overwritePlacementOverrides: false,
      requestedBy: 'usr-op-1',
    });

    const [r1, r2] = await Promise.all([
      upsert.execute(makeInput(495, 'run-1')),
      upsert.execute(makeInput(525, 'run-2')),
    ]);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);

    const saved = await repo.findByProviderExternalId('gelato', 'tpl-concurrent-mug');
    expect(saved?.version).toBe(2);

    const nonAdminArchive = await update.execute({
      id: saved!.id,
      status: 'ARCHIVED',
      actorId: 'usr-op-1',
      isAdmin: false,
    });
    expect(nonAdminArchive.ok).toBe(false);
    if (!nonAdminArchive.ok) {
      expect(nonAdminArchive.error.code).toBe('FORBIDDEN_ARCHIVE');
    }

    const activated = await update.execute({
      id: saved!.id,
      status: 'ACTIVE',
      actorId: 'usr-op-1',
      isAdmin: false,
    });
    expect(activated.ok).toBe(true);

    const revisions = await listRevisions.execute(saved!.id);
    expect(revisions.ok).toBe(true);
    if (!revisions.ok) return;
    expect(revisions.value.map((r) => r.version)).toEqual([3, 2, 1]);
  });
});
