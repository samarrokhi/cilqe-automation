import type {
  CatalogSearchRequest,
  CatalogSearchResponseDto,
  HydrateCatalogFamiliesRequest,
  HydrateCatalogFamiliesResponseDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
  ProviderId,
} from '@cilqe/generated-types';
import type {
  NormalizedMarketPrice,
  NormalizedRawProductFamily,
} from '@cilqe/temporal-contracts';

export interface ProviderCatalogAdapter {
  readonly provider: ProviderId;
  listCatalogs(): Promise<ProviderCatalogSummaryDto[]>;
  getCatalog(catalogUid: string): Promise<ProviderCatalogDetailDto>;
  searchCatalogProducts(
    catalogUid: string,
    query: CatalogSearchRequest,
  ): Promise<CatalogSearchResponseDto>;
  hydrateFamilyPreviews(
    catalogUid: string,
    request: HydrateCatalogFamiliesRequest,
  ): Promise<HydrateCatalogFamiliesResponseDto>;
  fetchAndGroupCatalogSearch(input: {
    catalogUid: string;
    attributeFilters?: Record<string, string[]>;
    limit?: number;
    offset?: number;
  }): Promise<NormalizedRawProductFamily[]>;
  fetchAndGroupProductUids(productUids: readonly string[]): Promise<{
    families: NormalizedRawProductFamily[];
    failedItems: Array<{ externalId: string; errorCode: string; errorMessage: string }>;
  }>;
  fetchUnitPricesBestEffort(
    productUids: readonly string[],
    country: string,
    currency: string,
  ): Promise<Record<string, NormalizedMarketPrice>>;
}
