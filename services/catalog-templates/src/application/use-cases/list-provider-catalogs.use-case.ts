import { DomainError, err, ok, type Result } from '@cilqe/domain-primitives';
import type { ProviderCatalogSummaryDto, ProviderId } from '@cilqe/generated-types';
import type { ProviderCatalogAdapter } from '../../domain/ports/provider-catalog.adapter.js';

export class ListProviderCatalogsUseCase {
  public constructor(
    private readonly adapters: ReadonlyMap<ProviderId, ProviderCatalogAdapter>,
  ) {}

  public async execute(
    provider: ProviderId,
  ): Promise<Result<ProviderCatalogSummaryDto[]>> {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      return err(
        new DomainError('UNSUPPORTED_PROVIDER', `Unsupported provider: ${provider}`),
      );
    }
    const items = await adapter.listCatalogs();
    return ok(items);
  }
}
