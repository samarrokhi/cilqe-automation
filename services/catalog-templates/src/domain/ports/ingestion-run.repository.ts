import type {
  IngestionItemResultDto,
  IngestionRunDto,
  IngestionRunStatus,
  ProviderId,
} from '@cilqe/generated-types';

export interface IngestionRunRecord extends IngestionRunDto {
  readonly requestHash: string;
  readonly requestedTemplateIds: readonly string[];
  readonly overwritePlacementOverrides: boolean;
}

export interface IngestionRunRepository {
  findById(runId: string): Promise<IngestionRunRecord | null>;
  findByProviderAndIdempotencyKey(
    provider: ProviderId,
    idempotencyKey: string,
  ): Promise<IngestionRunRecord | null>;
  create(run: IngestionRunRecord): Promise<void>;
  updateState(
    runId: string,
    status: IngestionRunStatus,
    items: readonly IngestionItemResultDto[],
  ): Promise<void>;
}
