import {
  DomainError,
  buildProviderIdempotencyKey,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type { IngestionRunDto, ProviderId } from '@cilqe/generated-types';
import type {
  IngestionRunRecord,
  IngestionRunRepository,
} from '../../domain/ports/ingestion-run.repository.js';
import type { TemplateIngestionDispatcherPort } from '../../domain/ports/template-ingestion.dispatcher.js';

export interface StartTemplateIngestionInput {
  readonly provider: ProviderId;
  readonly templateIds: readonly string[];
  readonly country?: string;
  readonly currency?: string;
  readonly overwritePlacementOverrides?: boolean;
  readonly idempotencyKey?: string;
  readonly requestedBy: string;
}

function toDto(record: IngestionRunRecord): IngestionRunDto {
  return {
    runId: record.runId,
    workflowId: record.workflowId,
    provider: record.provider,
    idempotencyKey: record.idempotencyKey,
    requestedBy: record.requestedBy,
    country: record.country,
    currency: record.currency,
    status: record.status,
    items: [...record.items],
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export class StartTemplateIngestionUseCase {
  public constructor(
    private readonly runRepository: IngestionRunRepository,
    private readonly dispatcher: TemplateIngestionDispatcherPort,
  ) {}

  public async execute(input: StartTemplateIngestionInput): Promise<Result<IngestionRunDto>> {
    const deduplicatedIds: string[] = [];
    const seen = new Set<string>();
    for (const rawId of input.templateIds) {
      const trimmed = rawId.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        deduplicatedIds.push(trimmed);
      }
    }

    if (deduplicatedIds.length === 0) {
      return err(
        new DomainError('EMPTY_TEMPLATE_IDS', 'templateIds must include at least one valid ID.'),
      );
    }

    const country = (input.country ?? 'US').trim().toUpperCase();
    const currency = (input.currency ?? 'USD').trim().toUpperCase();
    const overwritePlacementOverrides = input.overwritePlacementOverrides ?? false;

    const requestHash = computeCanonicalSha256({
      provider: input.provider,
      templateIds: deduplicatedIds,
      country,
      currency,
      overwritePlacementOverrides,
    });

    const rawIdemKey = input.idempotencyKey?.trim();
    const idempotencyKey =
      rawIdemKey && rawIdemKey.length > 0
        ? buildProviderIdempotencyKey({
            provider: input.provider,
            operation: 'ingest-run',
            entityId: rawIdemKey,
          })
        : buildProviderIdempotencyKey({
            provider: input.provider,
            operation: 'ingest-run',
            entityId: globalThis.crypto.randomUUID(),
          });

    const existing = await this.runRepository.findByProviderAndIdempotencyKey(
      input.provider,
      idempotencyKey,
    );
    if (existing) {
      if (existing.requestHash !== requestHash) {
        return err(
          new DomainError(
            'IDEMPOTENCY_KEY_CONFLICT',
            'Idempotency-Key was already used with a different ingestion payload.',
          ),
        );
      }
      return ok(toDto(existing));
    }

    const runId = globalThis.crypto.randomUUID();
    const workflowId = `template-ingestion:${input.provider}:${runId}`;
    const now = new Date().toISOString();

    const record: IngestionRunRecord = {
      runId,
      workflowId,
      provider: input.provider,
      idempotencyKey,
      requestHash,
      requestedBy: input.requestedBy,
      country,
      currency,
      status: 'PENDING',
      requestedTemplateIds: deduplicatedIds,
      items: [],
      overwritePlacementOverrides,
      createdAt: now,
      updatedAt: now,
    };

    await this.runRepository.create(record);

    await this.dispatcher.dispatch({
      runId,
      workflowId,
      provider: input.provider,
      templateIds: deduplicatedIds,
      country,
      currency,
      overwritePlacementOverrides,
      requestedBy: input.requestedBy,
    });

    return ok(toDto(record));
  }
}
