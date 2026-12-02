import type {
  IngestionRunStatus,
  ProviderId,
  RawProductFamilyStatus,
  RawProductIngestionItemResultDto,
  RawProductIngestionRunDto,
  RawProductRunMode,
} from '@cilqe/generated-types';
import type { RawProductFamily } from '../entities/raw-product-family.js';

export interface RawProductFamilyFilter {
  readonly provider?: ProviderId;
  readonly catalogUid?: string;
  readonly status?: RawProductFamilyStatus;
  readonly search?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface RawProductFamilyPage {
  readonly items: RawProductFamily[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  readonly hasMore: boolean;
}

export function matchesRawProductFamilySearch(
  family: RawProductFamily,
  search?: string,
): boolean {
  const searchLower = search?.trim().toLowerCase();
  if (!searchLower) return true;
  const dto = family.toDto();
  const haystack = [
    dto.name,
    dto.catalogUid,
    dto.externalFamilyKey,
    ...Object.values(dto.familyAttributes),
    ...dto.variants.map((v) => v.externalProductUid),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(searchLower);
}

export function paginateRawProductFamilies(
  families: RawProductFamily[],
  limit = 50,
  offset = 0,
): RawProductFamilyPage {
  const normalizedLimit = Math.min(100, Math.max(1, limit));
  const normalizedOffset = Math.max(0, offset);
  const items = families.slice(normalizedOffset, normalizedOffset + normalizedLimit);
  return {
    items,
    total: families.length,
    limit: normalizedLimit,
    offset: normalizedOffset,
    hasMore: normalizedOffset + items.length < families.length,
  };
}

export interface RawProductFamilyRepository {
  findAll(filter?: RawProductFamilyFilter): Promise<RawProductFamily[]>;
  findPage(filter?: RawProductFamilyFilter): Promise<RawProductFamilyPage>;
  findById(id: string): Promise<RawProductFamily | null>;
  findByProviderExternalFamilyKey(
    provider: ProviderId,
    externalFamilyKey: string,
  ): Promise<RawProductFamily | null>;
  save(family: RawProductFamily): Promise<void>;
  withFamilyLock<T>(
    provider: ProviderId,
    externalFamilyKey: string,
    fn: () => Promise<T>,
  ): Promise<T>;
}

export interface RawProductRunRecord extends RawProductIngestionRunDto {
  readonly requestHash: string;
}

export interface RawProductIngestionRunRepository {
  findById(runId: string): Promise<RawProductRunRecord | null>;
  findByProviderAndIdempotencyKey(
    provider: ProviderId,
    idempotencyKey: string,
  ): Promise<RawProductRunRecord | null>;
  create(run: RawProductRunRecord): Promise<void>;
  updateState(
    runId: string,
    status: IngestionRunStatus,
    items: readonly RawProductIngestionItemResultDto[],
  ): Promise<void>;
}

export interface RawProductIngestionDispatchInput {
  readonly runId: string;
  readonly workflowId: string;
  readonly provider: ProviderId;
  readonly mode: Extract<RawProductRunMode, 'catalog_filter' | 'product_uids'>;
  readonly catalogUid?: string;
  readonly attributeFilters?: Record<string, string[]>;
  readonly limit?: number;
  readonly offset?: number;
  readonly productUids?: readonly string[];
  readonly country: string;
  readonly currency: string;
  readonly fetchBasePrice: boolean;
  readonly requestedBy: string;
}

export interface RawProductPriceEnrichmentDispatchInput {
  readonly runId: string;
  readonly workflowId: string;
  readonly provider: ProviderId;
  readonly familyId: string;
  readonly country: string;
  readonly currency: string;
  readonly variantProductUids?: readonly string[];
  readonly requestedBy: string;
}

export interface RawProductIngestionDispatcherPort {
  dispatchIngestion(input: RawProductIngestionDispatchInput): Promise<void>;
  dispatchPriceEnrichment(input: RawProductPriceEnrichmentDispatchInput): Promise<void>;
}
