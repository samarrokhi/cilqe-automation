import type {
  CatalogFamilyVariantsRequest,
  CatalogFamilyVariantsResponseDto,
  CatalogSearchRequest,
  CatalogSearchResponseDto,
  CatalogVariantPricesRequest,
  CatalogVariantPricesResponseDto,
  HydrateCatalogFamiliesRequest,
  HydrateCatalogFamiliesResponseDto,
  ProviderCatalogDetailDto,
  ProviderCatalogSummaryDto,
  ProviderId,
} from '@cilqe/generated-types';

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
  getFamilyVariants(
    catalogUid: string,
    request: CatalogFamilyVariantsRequest,
  ): Promise<CatalogFamilyVariantsResponseDto>;
  fetchVariantPrices(
    request: CatalogVariantPricesRequest,
  ): Promise<CatalogVariantPricesResponseDto>;
}
