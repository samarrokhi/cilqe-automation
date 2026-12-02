import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { ProviderCatalogDetailDto, ProviderId } from '@cilqe/generated-types';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';

export class GetProviderCatalogUseCase {
  public constructor(
    private readonly adapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>,
  ) {}

  public async execute(
    provider: ProviderId,
    catalogUid: string,
  ): Promise<Result<ProviderCatalogDetailDto>> {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      return err(
        new DomainError('UNSUPPORTED_PROVIDER', `Unsupported provider: ${provider}`),
      );
    }
    try {
      const detail = await adapter.getCatalog(catalogUid);
      return ok(detail);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : 'PROVIDER_CATALOG_ERROR';
      const message =
        error instanceof Error ? error.message : 'Failed to load provider catalog.';
      return err(new DomainError(code, message));
    }
  }
}
