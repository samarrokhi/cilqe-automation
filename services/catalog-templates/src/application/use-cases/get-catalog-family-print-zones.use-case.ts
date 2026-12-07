import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  CatalogFamilyPrintZonesRequest,
  CatalogFamilyPrintZonesResponseDto,
  ProviderId,
} from '@cilqe/generated-types';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';

export class GetCatalogFamilyPrintZonesUseCase {
  public constructor(
    private readonly adapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>,
  ) {}

  public async execute(
    provider: ProviderId,
    catalogUid: string,
    request: CatalogFamilyPrintZonesRequest,
  ): Promise<Result<CatalogFamilyPrintZonesResponseDto>> {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      return err(
        new DomainError('UNSUPPORTED_PROVIDER', `Unsupported provider: ${provider}`),
      );
    }
    if (!catalogUid.trim()) {
      return err(new DomainError('INVALID_CATALOG_UID', 'catalogUid is required.'));
    }
    if (!request.familyKey.trim()) {
      return err(new DomainError('INVALID_FAMILY_KEY', 'familyKey is required.'));
    }

    try {
      const response = await adapter.getFamilyPrintZones(catalogUid, request);
      return ok(response);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : 'PROVIDER_PRINT_ZONES_ERROR';
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to load supplier print zones from provider.';
      return err(new DomainError(code, message));
    }
  }
}
