import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type {
  ProviderId,
  ResolveSupplierProductRequest,
  ResolveSupplierProductResponseDto,
} from '@cilqe/generated-types';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';

export class ResolveProviderProductUseCase {
  public constructor(
    private readonly adapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>,
  ) {}

  public async execute(
    provider: ProviderId,
    request: ResolveSupplierProductRequest,
  ): Promise<Result<ResolveSupplierProductResponseDto>> {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      return err(
        new DomainError('UNSUPPORTED_PROVIDER', `Unsupported provider: ${provider}`),
      );
    }
    if (!request.productUid.trim()) {
      return err(new DomainError('INVALID_PRODUCT_UID', 'productUid is required.'));
    }

    try {
      const response = await adapter.resolveProductByUid(request);
      return ok(response);
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : 'PROVIDER_PRODUCT_RESOLVE_ERROR';
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to resolve supplier product from provider.';
      return err(new DomainError(code, message));
    }
  }
}
