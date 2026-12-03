import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  CatalogFamilyVariantsRequest,
  CatalogFamilyVariantsResponseDto,
  ProviderId,
} from '@cilqe/generated-types';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';

export class GetCatalogFamilyVariantsUseCase {
  public constructor(
    private readonly adapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>,
  ) {}

  public async execute(
    provider: ProviderId,
    catalogUid: string,
    request: CatalogFamilyVariantsRequest,
  ): Promise<Result<CatalogFamilyVariantsResponseDto>> {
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
      const response = await adapter.getFamilyVariants(catalogUid, request);
      return ok(response);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : 'PROVIDER_FAMILY_VARIANTS_ERROR';
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to load family variants from provider.';
      return err(new DomainError(code, message));
    }
  }
}
