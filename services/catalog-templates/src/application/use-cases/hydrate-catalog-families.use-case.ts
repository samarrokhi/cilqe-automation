import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  HydrateCatalogFamiliesRequest,
  HydrateCatalogFamiliesResponseDto,
  ProviderId,
} from '@cilqe/generated-types';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';

export class HydrateCatalogFamiliesUseCase {
  public constructor(
    private readonly adapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>,
  ) {}

  public async execute(
    provider: ProviderId,
    catalogUid: string,
    request: HydrateCatalogFamiliesRequest,
  ): Promise<Result<HydrateCatalogFamiliesResponseDto>> {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      return err(
        new DomainError('UNSUPPORTED_PROVIDER', `Unsupported provider: ${provider}`),
      );
    }
    if (!catalogUid.trim()) {
      return err(new DomainError('INVALID_CATALOG_UID', 'catalogUid is required.'));
    }
    try {
      const response = await adapter.hydrateFamilyPreviews(catalogUid, request);
      return ok(response);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : 'PROVIDER_HYDRATION_ERROR';
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to hydrate catalog family previews.';
      return err(new DomainError(code, message));
    }
  }
}
