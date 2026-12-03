import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  CatalogVariantPricesRequest,
  CatalogVariantPricesResponseDto,
  ProviderId,
} from '@cilqe/generated-types';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';

export class GetProviderVariantPricesUseCase {
  public constructor(
    private readonly adapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>,
  ) {}

  public async execute(
    provider: ProviderId,
    request: CatalogVariantPricesRequest,
  ): Promise<Result<CatalogVariantPricesResponseDto>> {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      return err(
        new DomainError('UNSUPPORTED_PROVIDER', `Unsupported provider: ${provider}`),
      );
    }

    try {
      const response = await adapter.fetchVariantPrices(request);
      return ok(response);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : 'PROVIDER_PRICING_ERROR';
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to fetch variant prices from provider.';
      return err(new DomainError(code, message));
    }
  }
}
