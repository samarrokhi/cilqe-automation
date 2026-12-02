import {
  DomainError,
  buildProviderIdempotencyKey,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type {
  ProviderId,
  RawProductIngestionRunDto,
} from '@cilqe/generated-types';
import type {
  RawProductIngestionDispatcherPort,
  RawProductIngestionRunRepository,
  RawProductRunRecord,
} from '../../domain/ports/raw-product-family.repository.js';

export interface StartRawProductIngestionInput {
  readonly provider: ProviderId;
  readonly mode: 'catalog_filter' | 'product_uids';
  readonly catalogUid?: string;
  readonly attributeFilters?: Record<string, string[]>;
  readonly limit?: number;
  readonly offset?: number;
  readonly productUids?: readonly string[];
  readonly country?: string;
  readonly currency?: string;
  readonly fetchBasePrice?: boolean;
  readonly idempotencyKey?: string;
  readonly requestedBy: string;
}

export function toRawProductRunDto(
  record: RawProductRunRecord,
): RawProductIngestionRunDto {
  return {
    runId: record.runId,
    workflowId: record.workflowId,
    provider: record.provider,
    mode: record.mode,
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

export class StartRawProductIngestionUseCase {
  public constructor(
    private readonly runRepository: RawProductIngestionRunRepository,
    private readonly dispatcher: RawProductIngestionDispatcherPort,
  ) {}

  public async execute(
    input: StartRawProductIngestionInput,
  ): Promise<Result<RawProductIngestionRunDto>> {
    const deduplicatedUids: string[] = [];
    let catalogUid: string | undefined;

    if (input.mode === 'catalog_filter') {
      catalogUid = input.catalogUid?.trim();
      if (!catalogUid) {
        return err(
          new DomainError(
            'MISSING_CATALOG_UID',
            'catalogUid is required when mode is catalog_filter.',
          ),
        );
      }
    } else {
      const seen = new Set<string>();
      for (const rawUid of input.productUids ?? []) {
        const trimmed = rawUid.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          deduplicatedUids.push(trimmed);
        }
      }
      if (deduplicatedUids.length === 0) {
        return err(
          new DomainError(
            'EMPTY_PRODUCT_UIDS',
            'productUids must include at least one valid productUid.',
          ),
        );
      }
    }

    const country = (input.country ?? 'US').trim().toUpperCase();
    const currency = (input.currency ?? 'USD').trim().toUpperCase();
    const fetchBasePrice = input.fetchBasePrice ?? true;
    const limit = input.limit ?? 50;
    const offset = input.offset ?? 0;

    const requestHash = computeCanonicalSha256({
      provider: input.provider,
      mode: input.mode,
      catalogUid: catalogUid ?? null,
      attributeFilters: input.attributeFilters ?? {},
      limit,
      offset,
      productUids: deduplicatedUids,
      country,
      currency,
      fetchBasePrice,
    });

    const rawIdemKey = input.idempotencyKey?.trim();
    const idempotencyKey =
      rawIdemKey && rawIdemKey.length > 0
        ? buildProviderIdempotencyKey({
            provider: input.provider,
            operation: 'raw-ingest-run',
            entityId: rawIdemKey,
          })
        : buildProviderIdempotencyKey({
            provider: input.provider,
            operation: 'raw-ingest-run',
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
            'Idempotency-Key was already used with a different raw ingestion payload.',
          ),
        );
      }
      return ok(toRawProductRunDto(existing));
    }

    const runId = globalThis.crypto.randomUUID();
    const workflowId = `raw-product-ingestion:${input.provider}:${runId}`;
    const now = new Date().toISOString();

    const record: RawProductRunRecord = {
      runId,
      workflowId,
      provider: input.provider,
      mode: input.mode,
      idempotencyKey,
      requestHash,
      requestedBy: input.requestedBy,
      country,
      currency,
      status: 'PENDING',
      items: [],
      createdAt: now,
      updatedAt: now,
    };

    await this.runRepository.create(record);

    await this.dispatcher.dispatchIngestion({
      runId,
      workflowId,
      provider: input.provider,
      mode: input.mode,
      ...(catalogUid !== undefined ? { catalogUid } : {}),
      ...(input.attributeFilters !== undefined
        ? { attributeFilters: input.attributeFilters }
        : {}),
      limit,
      offset,
      ...(deduplicatedUids.length > 0 ? { productUids: deduplicatedUids } : {}),
      country,
      currency,
      fetchBasePrice,
      requestedBy: input.requestedBy,
    });

    return ok(toRawProductRunDto(record));
  }
}
