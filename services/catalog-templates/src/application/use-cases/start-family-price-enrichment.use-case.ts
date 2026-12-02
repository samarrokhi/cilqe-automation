import {
  DomainError,
  buildProviderIdempotencyKey,
  computeCanonicalSha256,
  err,
  ok,
  type Result,
} from '@cilqe/domain-primitives';
import type { RawProductIngestionRunDto } from '@cilqe/generated-types';
import type {
  RawProductFamilyRepository,
  RawProductIngestionDispatcherPort,
  RawProductIngestionRunRepository,
  RawProductRunRecord,
} from '../../domain/ports/raw-product-family.repository.js';
import { toRawProductRunDto } from './start-raw-product-ingestion.use-case.js';

export interface StartFamilyPriceEnrichmentInput {
  readonly familyId: string;
  readonly country: string;
  readonly currency: string;
  readonly variantProductUids?: readonly string[];
  readonly idempotencyKey?: string;
  readonly requestedBy: string;
}

export class StartFamilyPriceEnrichmentUseCase {
  public constructor(
    private readonly familyRepository: RawProductFamilyRepository,
    private readonly runRepository: RawProductIngestionRunRepository,
    private readonly dispatcher: RawProductIngestionDispatcherPort,
  ) {}

  public async execute(
    input: StartFamilyPriceEnrichmentInput,
  ): Promise<Result<RawProductIngestionRunDto>> {
    const family = await this.familyRepository.findById(input.familyId);
    if (!family) {
      return err(
        new DomainError(
          'FAMILY_NOT_FOUND',
          `Raw product family ${input.familyId} not found.`,
        ),
      );
    }

    const country = input.country.trim().toUpperCase();
    const currency = input.currency.trim().toUpperCase();

    const requestedUids = input.variantProductUids
      ? [...new Set(input.variantProductUids.map((u) => u.trim()).filter(Boolean))]
      : undefined;

    const requestHash = computeCanonicalSha256({
      provider: family.provider,
      mode: 'enrich_prices',
      familyId: family.id,
      country,
      currency,
      variantProductUids: requestedUids ?? [],
    });

    const rawIdemKey = input.idempotencyKey?.trim();
    const idempotencyKey =
      rawIdemKey && rawIdemKey.length > 0
        ? buildProviderIdempotencyKey({
            provider: family.provider,
            operation: 'raw-enrich-prices',
            entityId: rawIdemKey,
          })
        : buildProviderIdempotencyKey({
            provider: family.provider,
            operation: 'raw-enrich-prices',
            entityId: globalThis.crypto.randomUUID(),
          });

    const existing = await this.runRepository.findByProviderAndIdempotencyKey(
      family.provider,
      idempotencyKey,
    );
    if (existing) {
      if (existing.requestHash !== requestHash) {
        return err(
          new DomainError(
            'IDEMPOTENCY_KEY_CONFLICT',
            'Idempotency-Key was already used with a different price enrichment payload.',
          ),
        );
      }
      return ok(toRawProductRunDto(existing));
    }

    const runId = globalThis.crypto.randomUUID();
    const workflowId = `raw-price-enrich:${family.provider}:${runId}`;
    const now = new Date().toISOString();

    const record: RawProductRunRecord = {
      runId,
      workflowId,
      provider: family.provider,
      mode: 'enrich_prices',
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

    await this.dispatcher.dispatchPriceEnrichment({
      runId,
      workflowId,
      provider: family.provider,
      familyId: family.id,
      country,
      currency,
      ...(requestedUids && requestedUids.length > 0
        ? { variantProductUids: requestedUids }
        : {}),
      requestedBy: input.requestedBy,
    });

    return ok(toRawProductRunDto(record));
  }
}
